# Dashboard (`apps/dashboard`)

SvelteKit 3 app (adapter-node) with Tailwind 4 + Skeleton 5 theming, backed by its own Postgres through Drizzle. Sign-in is email and password through better-auth with closed registration: admins create the accounts. It is part of the pnpm/Turborepo monorepo at the repo root.

## Commands

Run from `apps/dashboard` unless noted. Root equivalents go through Turborepo.

| Task                   | Command                                                                                                                                                                 |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dev server             | `pnpm dev` (http://localhost:5174)                                                                                                                                      |
| Everything             | `pnpm test` at the repo root: lint, types, unit, then e2e                                                                                                               |
| Lint / types           | `pnpm lint`, `pnpm check-types`                                                                                                                                         |
| Unit tests             | `pnpm test:unit` (Vitest: `server` project in node, `client` in a browser)                                                                                              |
| E2E                    | `pnpm test:e2e` (Playwright; builds and starts its own server)                                                                                                          |
| Generate a migration   | `pnpm db:generate`, then commit `drizzle/` including `drizzle/meta`                                                                                                     |
| Apply migrations       | `pnpm db:migrate`                                                                                                                                                       |
| Create the dev admin   | `pnpm auth:seed` (from `INITIAL_ADMIN_*` in `.env.local`; skips if one exists)                                                                                          |
| Regenerate auth schema | `pnpm auth:generate`, then `pnpm db:generate`                                                                                                                           |
| Zoom smoke check       | `pnpm smoke:zoom --models <alias>,<alias> --proxy-log <file>` (real models; needs a running proxy and a dashboard on the **test** database, see `apps/evals/README.md`) |

The database comes from the repo's compose stack: `docker compose -f infra/llm-proxy/docker-compose.yml up -d dashboard-db`. Copy `.env.example` to `.env.local` first, then `pnpm db:migrate` and `pnpm auth:seed`. Dev uses database `dashboard` on `localhost:5433`; e2e uses `dashboard_test` in the same container and truncates it.

## Rules

- **Drizzle + Zod, migrations only through drizzle-kit.** Never `push`, never hand-write or edit generated SQL. Change the table, run `db:generate`, commit the result.
- **Every new feature gets Playwright e2e tests** in `tests/*.e2e.ts`.
- **No business logic in `.svelte` files.** Script blocks are TypeScript and hold UI wiring only: props, local view state, handlers that call imported functions. Database access, business rules and API calls live in their own layer and are imported.
- **Never use `$effect` to derive state.** Use `$derived`. `$effect` is only for syncing with an external system, with an eslint-disable and a reason. Lint bans it in `.svelte`, `.svelte.ts` and `.svelte.js` files.
- Components cannot import `drizzle-orm`, `postgres` or `#lib/server/*` (lint rule, and Kit's build guard fails too).
- **Never experiment against the dev database.** Spikes, throwaway scripts and manual tests go against `dashboard_test` (`TEST_DATABASE_URL`), or clean up everything you created. A stray admin left in the dev database makes `pnpm auth:seed` skip, so the documented dev admin never gets created.
- **Auth is server-side only.** Routes call services, services call `auth.api.*` through repositories. There is no browser auth client; forms post to actions and work without JS.

## Layers (`src/lib`)

```
route (+page.server.ts, +server.ts)   parse input with Zod, call a service, map errors
  -> services/    business rules; take a repository; throw domain errors (errors.ts)
  -> repositories/  data access: Drizzle queries, or better-auth's API for users and sessions
  -> db/          client.ts (lazy pool), schema/ (Drizzle tables)
```

All of the above sits under `src/lib/server/`, which Kit treats as server-only. Outside it:

- `src/lib/schemas/`: plain, browser-safe Zod schemas and the inferred types. They must not import anything from `server/`. Components may `import type` from here.
- `src/lib/forms.ts`: the shape of failed form actions (`FormErrors`, `FormValues`).
- `src/lib/components/`: shared components, markup only.
- `src/lib/state/`: `*.svelte.ts` view-models for cross-component UI state.

Wiring: `server/container.ts` is the only place repositories are built into services. Routes call `getDemoService()`, `getAuthService()` and `getUserService(event)` and never touch the database. `server/forms.ts` has `parseForm(schema, formData, omitValues)`, `mapDomainErrors(fn)` (turns `NotFoundError` into a 404), `attempt(fn)` (turns a `RuleViolationError` or `InvalidCredentialsError` into a message) and `formError(message)`. Form actions return `fail(400, { errors, values })`, so the form can redisplay what was typed; passwords are never sent back. A page with several forms tags each result with `action: '<name>'`.

Imports use the `#lib/...` alias **with a `.js` extension** (`#lib/server/errors.js`), as in `apps/docs`. Links use `resolve()` from `$app/paths`, and route ids include the group, for example `resolve('/(protected)/demos')`. Every source file starts with the Apache license header (`//` block in TS, an HTML comment in Svelte).

**Files that run outside Vite use relative imports and no `$app/*`.** `scripts/ensure-admin.ts` (run by `tsx`), the e2e support files, drizzle-kit and the better-auth CLI cannot resolve `#lib` or SvelteKit modules. Everything they reach is therefore relative: `server/auth/create-auth.ts`, `server/auth/roles.ts`, `server/db/create-database.ts` and `schema/`, `server/repositories/users.ts`, `server/services/bootstrap.ts` and `server/errors.ts`. SvelteKit-specific code lives next to them (`server/auth/index.ts`, `server/db/client.ts`).

## Authentication

- **Config:** `server/auth/create-auth.ts` builds better-auth: Drizzle adapter, `emailAndPassword` with `disableSignUp: true`, and the `admin()` plugin with an explicit role list, `authRoles`: `admin`, `user` and `reviewer` (better-auth refuses any other role name; without the list it would store any string). `ROLES` in `schemas/user.ts` must match it. `server/auth/index.ts` adds `sveltekitCookies(getRequestEvent)` as the **last** plugin, which lets form actions set the session cookie.
- **Tables:** `server/db/schema/auth.ts` is **generated** by `pnpm auth:generate`; never edit it. When `create-auth.ts` changes (a plugin, a field), run `pnpm auth:generate`, then `pnpm db:generate`, and commit both. `server/db/schema/auth.test.ts` fails when the generated schema is stale.
- **Protection happens in one place: `hooks.server.ts`**, via `server/auth/hooks.ts` and the pure policy in `server/auth/guard.ts`. Anything under `src/routes/(protected)/` needs a signed-in user, and anything under `(protected)/admin/` needs the `admin` role. Everything else is public (`/`, `/login`, `/healthz`, `/api/auth/*`). A visitor gets a 303 to `/login?redirectTo=...` on GET and a 401 otherwise; a non-admin gets 403. **A `reviewer` (a reviewer of the human study who is not also an admin) may reach only `(protected)/study/...`**, plus `/login`, `/logout`, `/healthz` and routes with no id (`/api/auth/*`): any other page, the home page included, gives a 303 to `/study` on GET and a 403 otherwise, so a reviewer never sees the demos, the eval reports or the zoom API, which name the models and prompts they rate (`planning_documents/rating_page_v1.md`). Sign-in sends everyone to `/`, so this also lands reviewers on the study. **Put new protected pages under `(protected)`; do not add per-route checks.** A layout `load` is not a guard: layout loads do not run before form actions or `+server.ts` endpoints.
- `redirectTo` goes through `safeRedirectPath` (same-site paths only). The layout's `+layout.server.ts` only supplies the user for the header.
- **Users and sessions:** `repositories/users.ts` reads with Drizzle and writes through better-auth's admin API (it owns password hashing and validation); `repositories/sessions.ts` does sign-in and sign-out. Admin calls need the signed-in admin's request headers, so `getUserService(event)` is built per request. `services/users.ts` holds the rules: nobody can change the role of, ban or delete themselves, and the last active admin can never be removed, demoted or banned.
- **First admin:** registration is closed, so `scripts/ensure-admin.ts` creates one from `INITIAL_ADMIN_EMAIL` / `INITIAL_ADMIN_PASSWORD`, only when no active admin exists. It runs after migrations in the Docker `migrate` target, and as `pnpm auth:seed` locally. It exits 1 if there is no admin and no credentials. Any active admin, even a leftover test one, makes it do nothing (it prints "An admin already exists"), so if you cannot sign in as the seeded admin, list the users first.
- Rate limiting is better-auth's default: off outside production, on (in memory) in production.

## Demos UI

`/demos` is a table (title link, description, created) with a **New demo** button to `/demos/new`; `/demos/[id]` is the read-only detail page (delete sits behind a `<details>` confirm there); `/demos/[id]/edit` is the form. Create and edit redirect to the detail page. Pages use `Breadcrumbs.svelte`. The header's `UserMenu.svelte` holds the profile, `ThemeControls` and Sign out; visitors see only Sign in (no theme controls).

## Demo runner

`/demos/[id]/run` (under `(protected)`) opens a Blockly workspace with the semantic-zoom plugin (`@szrs/blockly-szrs`, built before the dashboard by Turborepo). The detail page has the **Start demo** button, shown only when the entry has a demo.

- **Which demo an entry runs:** `demos.demo_kind` is `none` (the default, no Start demo, `/run` is a 404), `plugin` (the plugin's playground) or `iframe` (an external page, `demos.iframe_url`, http or https only, shown in a sandboxed `<iframe>` by `EmbeddedPage.svelte`; it has no workspace, so saving and resetting are 404s, and the site must allow being framed). The form shows each kind's fields in CSS alone (`group-has-[...]`), so it works without script, and `demo-form.ts` reads only the chosen kind's fields; the others stay stored. The list of bundled demos is `DEMO_KINDS`/`DEMO_LABELS` in `schemas/demo.ts` (mirrored in `db/schema/demos.ts`, checked by `demos.test.ts`); a new demo is a new value there plus whatever it runs. Several entries can share a demo, and each person's saved copy is still per entry. Only admins set it (the **Demo** field of the demo form, `lib/server/demo-form.ts`).

- **Mounting:** `lib/client/blockly-editor.svelte.ts` (`BlocklyEditor`) is mounted with a Svelte attachment (`{@attach editor.attach}` in `BlocklyWorkspace.svelte`), not `onMount` or `$effect`. Blockly and the plugin are imported dynamically inside it (never on the server); the cleanup is synchronous and guarded by a `disposed` flag. `DemoRunner.svelte` builds the editor with `$derived`, so a new workspace (after Reset, or another demo) mounts a new editor. Saving uses `invalidateAll: false` so the workspace keeps its position.
- **The proxy never reaches the browser:** the plugin's `proxyUrl` is `/api/szrs`, and the two routes under `src/routes/(protected)/api/szrs/v1/` call `services/zoom-proxy.ts` (fixed allowlist, streams the SSE body through, aborts upstream when the browser leaves, sets `x-forwarded-for` to the person's address for the proxy's per-IP rate limit). In production `ADDRESS_HEADER`/`XFF_DEPTH` make `getClientAddress()` the real client behind Traefik. Env: `PROXY_URL`, optional `PROXY_API_KEY`, optional `ZOOM_DEFAULT_MODEL`.
- **Storage:** `demo_workspaces` holds one row per (demo, user), overwritten on save (no history). Opening loads the person's copy, else the demo's starting program, else empty (`services/workspaces.ts`). An entry's starting program (what the plugin demo opens with) is `starter_kind` (`empty`, `sample`, `custom`) plus `sample_id` or `starter_workspace`, kept consistent by a check constraint. Samples are code in `lib/samples/` and appear as **examples** in the UI: they are examples within the one plugin demo, not separate demos, and the runner's **Load an example** picker loads any of them into the workspace; only admins change a starter (form fields on the demo form, or **Save as starting program** on the runner). Workspaces are opaque JSON with a size cap (`schemas/workspace.ts`), never validated against Blockly's shape.
- **Pages get `demoView(demo)`**, which drops `starterWorkspace`; only the runner needs it.
- **e2e:** `tests/support/fake-proxy.ts` (started by `playwright.config.ts` as a second `webServer`) stands in for the proxy, so no test calls a model. A real zoom is the smoke check (`scripts/smoke-zoom.ts`, `pnpm smoke:zoom`): it seeds `dashboard_test` with small programs, drives the real runner on real models, screenshots every level and writes its results to `apps/evals/results/`. It is not part of `pnpm test`, and it never touches the dev database. `addBlock` in `tests/demo-run.e2e.ts` drags a block out of the toolbox.

## Study (human study rating page)

Built step by step from `planning_documents/rating_page_v1.md` (the protocol is `human_study_v1.md`). Reviewers are accounts with the `reviewer` role, limited to `/study` by the guard (see Authentication).

- **Tables** (`server/db/schema/study.ts`, every one keyed by `study_id`): `study_items` (a program and one stored zoom: kind, tier, seen, model, three picture paths relative to `EVALS_DIR`), `study_participants` (a reviewer slot such as `R01` and the account mapped to it, nullable until mapped), `study_assignments` (a slot's list; the warm-up is position 0) and `study_reviews` (one answer per slot and item, with a foreign key to its assignment, so only listed items can be answered and an answered item stays listed). The model, kind and picture paths are for admins: no reviewer page may show them, and picture file names contain the model.
- **Import** (`/admin/study`, `services/study-admin.ts`): an admin uploads the manifest that `pnpm study:assign` in apps/evals makes; `schemas/study.ts` checks its shape and `manifestProblems` its rules (unique keys and zooms, known and unrepeated list items, the warm-up first, no unlisted item), and every picture must exist under `EVALS_DIR` (`EvalsFiles.exists`). A study can be imported again, keeping each remaining slot's account, until it has answers. Slots are mapped to active reviewer accounts only, one slot per reviewer, and never once the slot has answers.
- **Reviewer pages** (`/study`, `services/study-review.ts`, `repositories/study-review.ts`): `/study` shows the reviewer's step (consent, the optional experience question, the closing comment, done) or redirects to `/study/item/[position]`, the next unanswered item of their list (position 0 is the practice item, with the instructions open). Only that item opens: an answered or later position goes back to `/study`, so the list's order holds and nothing can be changed after submit. Opening an item records first and last opened times; the review stores the last one as `opened_at`. All forms work without script; the level switch and fit-to-width in `ZoomPictures.svelte` are CSS (`group-has-[...]`, classes written out in full so Tailwind finds them).
- **Progress, reassignment, export, preview** (`/admin/study`): per slot, consented, answered of total, minutes left (`TIER_MINUTES`, the protocol's estimates until the pilot replaces them), last activity and days idle (from the last activity, or the import when there is none). A list idle for `IDLE_DAYS_TO_REASSIGN` (7) days with unanswered items gets **Reassign**: `planReassignment` (pure, `services/study-progress.ts`) sends each unanswered item, warm-up aside, to the slot with the fewest minutes left that is neither idle nor finished and lacks that program; moves go to the end of the list in one transaction, with `reassigned_from`. `/admin/study/export/<study id>.csv|.json` gives the answers by slot (never a name or email) with seconds and an interrupted flag (over 30 minutes); the JSON adds the slots. `server/csv.ts` quotes cells and prefixes `= + - @` with an apostrophe, so a comment cannot run as a formula. `/admin/study/items/[itemId]` previews an item as reviewers see it, questions disabled, recording nothing.
- **Pictures, blind:** `/study/pictures/[itemId]/[level]` looks up the item's file and serves it from `EVALS_DIR` only to a reviewer whose list has the item, or to an admin; anything else is a plain 404. Never link a picture by its file name, which contains the model. Raw SQL cannot take a bare `Date` parameter (Postgres cannot type it): cast it (`${date.toISOString()}::timestamptz`) or avoid raw SQL.
- **e2e:** `tests/support/study.ts` builds a small manifest whose pictures are in `tests/support/evals-fixture/study/`, named like the real ones (model included); `tests/study-review.e2e.ts` checks that no reviewer page or picture URL contains a model name. Hidden levels are not in the accessibility tree: find their pictures by `img[alt=...]`, not `getByRole('img')`. When a test clicks through consent and the experience question, wait for each step's page between the clicks, or the second click can hit the first page's button.

## Users UI

`/admin/users` follows the demos design: a table (name link, email, role and status badges) with a **New user** button to `/admin/users/new`; `/admin/users/[id]` is the management page (role, password, ban, sessions, delete) with breadcrumbs. Creating a user redirects to their page; deleting one returns to the list with `?deleted=1` and a status message.

## Adding a feature (the demos feature is the template)

1. Table in `server/db/schema/<name>.ts`, exported from `schema/index.ts`. Keep those files free of `#lib` imports: drizzle-kit loads them without alias support.
2. `pnpm db:generate`, review the SQL, commit `drizzle/`.
3. Shared Zod schemas in `src/lib/schemas/<name>.ts`, written by hand.
4. **Extend `server/db/schema/demos.test.ts` (or add a sibling test) so the Zod schemas are checked against the new table.** This test is the only thing keeping the hand-written schemas in step with the database.
5. Repository, then service (with a unit test against a fake repository, see `services/demos.test.ts`), then a getter in `container.ts`.
6. Routes and components. **Anything that needs a signed-in user goes under `src/routes/(protected)/`.**
7. E2E tests. **Add the new table to `resetDatabase()` in `tests/support/database.ts`.** It truncates `demos`, clears sessions and verification rows, and deletes every user except the seeded test admin.

## Environment

Kit 3 has no `$env/*` modules. Variables are declared in `src/env.ts` with `defineEnvVars` (Zod as the schema) and imported from `$app/env/private`. The required ones are `DATABASE_URL`, `BETTER_AUTH_SECRET` (32+ characters) and `DASHBOARD_URL` (the public URL; better-auth's base URL and trusted origin) and `PROXY_URL` (the LLM proxy's internal address; optional `PROXY_API_KEY` and `ZOOM_DEFAULT_MODEL`). Kit validates them when the server starts and also during `vite build`, so a build without them fails with `env_invalid`. Locally `.env.local` covers it. CI (`check` and `test-unit` jobs) and the Dockerfile builder stage use placeholder values that nothing connects to or signs with. `INITIAL_ADMIN_*` are read only by `scripts/ensure-admin.ts`, not by the app. A new variable needs: an entry in `src/env.ts`, `.env.example`, both compose files in `infra/`, the CI placeholders and Dockerfile `ARG`s if the build needs it, and `turbo.json` (`globalPassThroughEnv`) if lint's turbo rule complains.

## Testing notes

- E2E runs one worker against a shared database. **Global setup migrates the test database and seeds one admin** (`adminCredentials` in `tests/support/auth.ts`) through the same `ensure-admin` script the deploy uses; `resetDatabase()` keeps that admin between tests but clears its sessions. So every test signs in itself: `await signIn(page, adminCredentials)` (see the `beforeEach` in `tests/demos.e2e.ts`). Do not demote, ban or delete the seeded admin in a test.
- Other users: `createUser(page)` in `tests/support/users.ts` calls better-auth's admin API with the page's session. For a second logged-in browser at the same time use `newSession(browser)` from `tests/support/page.ts` (contexts made by hand do not inherit the config's `use` options).
- **Open pages with `visit(page, path)` from `tests/support/page.ts`, not `page.goto`, whenever the test types or clicks.** It waits for the `data-hydrated` marker that the root layout sets. Hydration resets form fields to their initial values, so typing before it finishes silently loses the text; this only shows up on slow machines like CI.
- **After clicking a client-side link, wait for something unique to the new page** (a heading, a field value, the breadcrumb) before interacting. Until then locators such as `getByLabel('Title')` still match the old page's form. See `openEditor` in `tests/demos.e2e.ts` and `manage` in `tests/admin-users.e2e.ts`.
- Assert redirects with an exact URL (`toHaveURL('/login?redirectTo=%2Fdemos')`), not a loose regex. Kit emits relative `Location` headers (`../login`), which are right but easy to get wrong unnoticed.
- Form POSTs return 403 ("Cross-site POST form submissions are forbidden") unless the server derives the right origin. adapter-node assumes `https` unless `PROTOCOL_HEADER` names a header. The e2e config sets `PROTOCOL_HEADER=x-forwarded-proto` on the server and sends that header from the browser, which is what Traefik does in production. Dev (`pnpm dev`) does not have this problem. better-auth additionally checks the `Origin` header of cookie-authenticated requests against `DASHBOARD_URL`, so raw API calls from tests pass `Origin: baseURL`.
- The `client` Vitest project runs in a browser on its own pinned port (`browser.api.port` in `vitest.config.ts`, 63315 here; docs and ui use 63316 and 63317). Do not remove it: without distinct ports, parallel `test:unit` runs from Turborepo collide and the browser tests do not run.
- Kit's server-only import check is disabled under Vitest, so a leaked server import will not show up in unit tests. Lint and the build catch it.
- Locators: demo rows are links named by the demo's title (the row itself is a stretched link, so click cells with `{ force: true }`), user rows are found with a `rowFor(page, email)` helper (see `tests/admin-users.e2e.ts`) and opened by the name link in the row. Sign out and the theme controls live in the header's account menu (a `<details>` labelled `Account menu`): use `openAccountMenu(page)` / `signOut(page)` from `tests/support/page.ts`, which open it only when closed. Use `{ exact: true }` when a name is also a substring of another control (`Sign out` vs `Sign out everywhere`, `Ban` vs `Unban`) or of other text.

## Deploy

- `Dockerfile` (build context is the repo root): `builder` runs the build with placeholder `ARG`s for the required env; `migrate` is a one-shot target that runs `drizzle-kit migrate` and then `scripts/ensure-admin.ts`; `runner` copies production `node_modules` because adapter-node does not bundle runtime dependencies. pnpm uses its symlinked store here, so the runner keeps the `/app/apps/dashboard` plus `/app/node_modules/.pnpm` layout. Do not flatten it.
- `infra/dokploy/docker-compose.yml`: `dashboard-db` (postgres:18-alpine), a one-shot `dashboard-migrate`, then `dashboard`, which waits on `service_completed_successfully`. `DASHBOARD_DB_PASSWORD`, `BETTER_AUTH_SECRET` and `DASHBOARD_URL` must be set in Dokploy. **The first deploy also needs `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD`**: without them (and with no admin yet) the migrate step fails on purpose and the dashboard does not start. Later deploys do not need them. Behind Traefik the app learns its origin from `PROTOCOL_HEADER` / `HOST_HEADER` (no `ORIGIN` variable in Kit 3), while better-auth uses `DASHBOARD_URL`; the two must describe the same address.
- The local stack in `infra/llm-proxy/docker-compose.yml` has the same `dashboard-db`, with a published port and an init script that creates `dashboard_test`. Keep the two compose files in step.

## Version pins and gotchas

- `postgres` is pinned to 3.4.9: 4.0.0 was too new for the release-age gate and drizzle-orm 0.45 targets 3.x. `drizzle-zod` is a devDependency (used only by tests). `better-auth`, `@better-auth/drizzle-adapter` and the `auth` CLI are pinned together at 1.7.14; upgrade them as one, then rerun `pnpm auth:generate` and look for a schema diff. `tsx` runs the bootstrap script.
- The generated auth tables use `timestamp` without time zone, unlike `demos`. Keep database and app on UTC (the containers are).
- TypeScript is pinned to 6.0.3 (see the repo notes on the Kit 3 migration). `pnpm-workspace.yaml` has a release-age gate: a brand-new package version may need `minimumReleaseAgeExclude`.
- ESLint `no-restricted-imports` patterns need `\\#` for `#lib/...` (a leading `#` is a comment in those patterns).
- In `hooks.ts` the hook's `resolve` argument shadows `$app/paths`' `resolve`; the latter is imported as `resolvePath`.
- **The dev port is pinned:** `vite.config.ts` sets `server: { port: 5174, strictPort: true }`. `DASHBOARD_URL` has to match the address you open (better-auth trusts only that origin), and `turbo dev` starts the docs app at the same time, which defaults to 5173. `strictPort` makes a clash fail with "Port 5174 is already in use" instead of silently moving. If you change the port, change `DASHBOARD_URL` in `.env.local` and `.env.example` too.
