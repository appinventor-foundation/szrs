# Rating page for the human study: plan (v1)

Status: written 2026-12-06, before anything is built; its proposals were accepted by the user the same day (section 9). It implements section 12 of `human_study_v1.md` (the protocol) in `apps/dashboard`, and follows `apps/dashboard/AGENTS.md`. Everything marked **(proposed)** waits for the user; **(to verify)** was not checked against code. Where this document and the code disagree, the code is right.

## 1. What it must do (from the protocol)

- Reviewers are dashboard accounts made by an admin, and see **only** the study: not the demos, not the eval reports at `/evals` (which name models and prompts), not the zoom API.
- A reviewer works through a **fixed list** (protocol 5.1): consent (first visit), one optional experience question, instructions, an unscored warm-up item, then their items, each answered and saved on submit. They can stop at any point and continue later from the next unanswered item. No time cut-off.
- An item shows three pictures (Detail, Semantic, Concept) with a switch between them and zoom and pan for large ones; then the questions of protocol 5.5. Nothing on the page, in its URLs or in its markup names the model, the prompt or whether it is a control.
- Admins import the items and lists, see progress, reassign the unanswered items of a list left for a week, and export the answers (CSV and JSON).
- Time per item is recorded (protocol 5.2, 11).

## 2. Access: a `reviewer` role

- **Role.** `create-auth.ts` gives the admin plugin an explicit role list: `admin`, `user` and `reviewer`, built with better-auth's access-control helpers, `reviewer` with no admin permissions. Checked in the installed better-auth 1.7.14 (`plugins/admin/routes.mjs`): with no `roles` option any role string is accepted unchecked; with one, an unknown role is refused (`YOU_ARE_NOT_ALLOWED_TO_SET_NON_EXISTENT_VALUE`), which is the safer choice. `ROLES` in `schemas/user.ts` gains `reviewer`, so the users UI can create reviewers and change roles. `pnpm auth:generate` was rerun: the role column is text, and the generated schema did not change. The admin plugin gets `roles` only: its `ac` option is read by the browser client, which the dashboard does not have, and its type does not accept better-auth's own default access control.
- **Guard.** One rule added to the pure policy in `server/auth/guard.ts`: a user whose role is `reviewer` (and not `admin`) may reach only `/(protected)/study/...`. Any other protected route gives a 303 to `/study` on GET and a 403 otherwise. Protection stays in `hooks.server.ts`; no per-route checks. Unit tests for the policy; e2e checks that a reviewer cannot open `/demos`, `/evals/index.html` or `/api/szrs/v1/models`.
- **After sign-in** a reviewer lands on `/study`: sign-in goes to `/`, and the guard sends a reviewer from any page but the study (the home page included) to `/study`. The header shows reviewers a Study link and no Demos or Users link, and the account menu calls them Reviewer. (Built in step 1, 2026-12-06; this replaced a planned "Continue the study" link on the home page.)

## 3. Data (Drizzle tables, one migration)

One study today, a second one (App Inventor programs) planned, so every table carries a `study_id` text column (for example `2026-12-zoom-quality`) instead of a `studies` table **(proposed)**.

| Table                | One row per               | Holds                                                                                                                                                                                                                                     |
| -------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `study_items`        | item                      | opaque id (uuid), kind (`main`, `warm-up`, `known-bad`, `reference`, `seeded-colour`), program id, tier, seen or fresh, model id, the three picture paths (relative to `EVALS_DIR`). Admin-only fields are never sent to a reviewer page. |
| `study_participants` | reviewer in a study       | user id, reviewer slot (`R01`…), consented at, experience (nullable), warm-up done at, finished at, closing comment                                                                                                                       |
| `study_assignments`  | item in a reviewer's list | user id, item id, position, assigned at, reassigned from (user id, nullable), first opened at, last opened at                                                                                                                             |
| `study_reviews`      | submitted answer          | user id, item id, the seven answers (ratings as small integers 1 to 5 with a check constraint, concept count as an enum), the two optional comments, submitted at. Unique per (user, item).                                               |

**As built (step 2, 2026-12-06).** `apps/dashboard/src/lib/server/db/schema/study.ts`, migration `drizzle/0005_burly_red_hulk.sql`. Changes from the table above, all from building it:

- `study_participants` is keyed by (study, slot), with the account nullable: the imported lists name slots before an admin maps accounts to them. Assignments and reviews belong to the slot, so reassignment is a move between slots and the export needs no join to names.
- The warm-up is position 0 of every list, an item of kind `warm-up`, so the next-item logic needs no special case; `warm_up_done_at` was dropped. `experience_asked_at` records that the experience question was answered even when left blank.
- A review has a foreign key to its assignment (`ON DELETE RESTRICT`): only an item on the slot's list can be answered, and an answered item cannot be taken off it.
- Checked in Postgres (`dashboard_test`, in a rolled-back transaction): a zoom twice in a study, two items at one position, a negative position, a review of an item not on the list, a rating of 6 and removing an answered assignment are all refused; two unmapped slots are allowed.

Zod schemas for the forms and the import in `schemas/study.ts`, checked against the tables by a sibling of `demos.test.ts`. `resetDatabase()` in the e2e support truncates the four tables.

## 4. Where items and lists come from

The balancing rules (protocol 7: tiers, models, seen and fresh, at most one XL each, control and XL in the first half, no program twice, few shared pairs) are logic with tests, and they belong next to the corpus and the runs, so **lists are made in `apps/evals`** by a new script and the dashboard imports them **(proposed)**:

1. After the zoom run (protocol step 5) and the pilot, `pnpm study:assign --reviewers N` in `apps/evals` picks one model per program (swapping invalid outputs, protocol 4.2), draws the pictures with `--pairs --colour --full-size`, and writes a **study manifest** (JSON): the items with their picture paths and kinds, and N reviewer lists by slot.
2. An admin uploads the manifest on `/admin/study` (a form action, validated with Zod; every picture path must exist under `EVALS_DIR`). Importing again with the same study id is refused once any review exists.
3. The admin maps each slot to a reviewer account (a select per slot).

**Reassignment** (protocol 5.1: a list left for a week) is a dashboard action, as it happens during the study: on `/admin/study`, a list idle for 7 days or more shows **Reassign unanswered**, which moves its unanswered items to the other reviewers with the fewest estimated minutes left who have not seen that program, keeping each item's two reviewers distinct. A service with unit tests; the moves are recorded in `reassigned_from`.

**Pictures, served blind.** The picture files are named after the model (`fizzbuzz__deepseek-v4.1-flash-1017__v3__semantic.png`), so they are never linked directly. A new route, `/(protected)/study/pictures/[itemId]/[level]`, looks up the item and serves its file from `EVALS_DIR` through the existing `createEvalsFiles` reader (which already refuses paths outside the folder), only to a reviewer assigned that item or to an admin. The Dockerfile already copies every PNG of `apps/evals/results` into the image, so committed study pictures are deployed without change.

## 5. The reviewer's pages (`/(protected)/study`)

All forms post to actions and work without JavaScript, as the rest of the dashboard does; no business logic in `.svelte` files.

- **`/study`** decides where the reviewer is and redirects: consent, then the experience question, then instructions with the warm-up, then the next unanswered item, then the closing page.
- **Consent and experience:** the one paragraph of protocol 10 with a **Continue** button; the optional three-choice question with **Continue** (a blank answer is allowed).
- **Item page** (`/study/item/[position]`, the position in the reviewer's own list, which reveals nothing):
  - "Item 4 of 9", and a link to the instructions.
  - The three pictures, switched with CSS-only tabs (radio inputs), as `DemoForm` already does for its fields. Each picture sits in a scrolling box at its real size, so a large one is panned by scrolling; a **Fit to width** toggle (also CSS) shrinks it. Alt text is "Detail level", "Semantic level", "Concept level".
  - The questions of protocol 5.5 in that order, as radio groups (1 to 5 with labelled ends) and two optional text boxes; all ratings and the concept count are required. **Submit** saves and goes to the next item; a missing answer redisplays the form with what was chosen.
  - Opening the page records first-opened and last-opened times; submit records the time. Time per item is reported as submitted minus last opened, with very long gaps (over 30 minutes) counted as interrupted **(proposed)**.
- **No going back (proposed):** a submitted item cannot be reopened or changed. It keeps first impressions, as ratings should be, and keeps the page simple. The alternative is a list of done items with an edit link.
- **Closing page:** "Thank you", the optional comment on the study, and nothing else to do.
- An item another reviewer took over (reassignment) disappears from the old list; a reviewer opening its old position is sent to `/study`.

**As built (step 4, 2026-12-07).** As above, with these details: `/study` itself shows the consent, experience and closing steps and redirects to the item page when an item is next; the instructions are open on the practice item and on `/study/instructions`; only the next unanswered item opens (answered and later positions go back to `/study`), which also keeps the list's order; an unknown or unassigned item's picture is a 404, never a 403, so it reveals nothing. Looked at in a real browser with the controls' pictures (warm-up page, level switch, fit to width, missing-answer errors, admin page).

**Changed after the first pilot try (2026-12-09).** The user found that answers, the shown level and text carried over from one program to the next (the page component is reused across items; fixed by keying the page on the item), that fit-to-width seemed to do nothing on small pictures (it now appears only when a picture is wider than the page, with a note), that opening the instructions lost a half-answered program (they are now collapsible on every item page), and asked that answers wait until the Semantic and Concept levels have been seen (the submit button is disabled until then; this needs script, and without it the button stays usable).

## 6. The admin's page (`/(protected)/admin/study`)

- **Import** the manifest (section 4).
- **Reviewers:** slot, account (select), consented, items done of total, estimated minutes left, last activity, and **Reassign unanswered** when idle 7 days or more.
- **Export:** the reviews joined with the item's program, tier, seen or fresh, model and kind, and the reviewer slot (never a name or email), as CSV and JSON. The analysis in `apps/evals` reads the JSON.
- Admins can open any item page to see what reviewers see, without it counting as a review.

**As built (step 5, 2026-12-07).** As above, plus: a finished reviewer's slot never receives reassigned items; the preview is linked from an items table on `/admin/study` and records nothing; the CSV neutralises cells that would start a spreadsheet formula. The export file is `/admin/study/export/<study id>.csv` or `.json`.

## 7. Tests

- **Unit:** the guard policy with the reviewer role; the services against fake repositories: where `/study` sends a reviewer, saving a review (validation, duplicate submit, an item not in the list), the manifest import (unknown kinds, missing pictures, a list naming an item twice, re-import after reviews), reassignment (idle threshold, distinct reviewers, no program twice, fewest minutes first), and the export's columns; the Zod schemas against the tables.
- **E2E** (`tests/study.e2e.ts`, with a small manifest and pictures fixture): an admin imports a manifest and maps a slot; a reviewer signs in, lands on `/study`, consents, skips the experience question, does the warm-up, answers an item, gets an error for a missing rating, signs out, signs back in and resumes at the next item, finishes and sees the closing page; the reviewer cannot open `/demos`, `/evals/index.html`, `/api/szrs/v1/models` or a picture of an item not in their list; the picture URL and page contain no model name; the admin exports and finds the answers; reassignment moves an idle list.

## 8. Order of work and commits

Each step is its own commit (or two), checked on its own, with its tests:

1. Reviewer role, guard rule, sign-in landing and header (small; unit and e2e).
2. Tables, migration, Zod schemas and the schema test.
3. Manifest import and slot mapping on `/admin/study` (unit and e2e), with a fixture manifest made from the controls, which exist now.
4. The reviewer's pages and the blind picture route (unit and e2e).
5. Progress, reassignment and export (unit and e2e).
6. `pnpm study:assign` in `apps/evals` (with tests), made after the zoom run, since it needs the stored zooms.

Steps 1 to 5 need no model calls and can be built and tested now with the controls as items. Step 6 waits for the zoom run (protocol step 5), which needs the user's go on its cost. The pilot needs all six.

## 9. Decisions (the user's, 2026-12-06)

All four proposals were accepted: lists are made in `apps/evals` and imported; a submitted item cannot be reopened or changed; every table carries `study_id`; time per item is submitted minus last opened, with gaps over 30 minutes counted as interrupted. The other points marked **(proposed)** above stand as written.
