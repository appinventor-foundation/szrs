// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { betterAuth, type BetterAuthPlugin } from 'better-auth';
import { admin } from 'better-auth/plugins';
import { adminAc, defaultAc, userAc } from 'better-auth/plugins/admin/access';
import type { Database } from '../db/create-database.js';
import * as schema from '../db/schema/index.js';

// The roles an admin can give. Listing them makes better-auth refuse any other
// role name; without the list it would store any string unchecked. A reviewer
// has no admin permissions, like a user, and the guard limits them to the
// study (guard.ts).
export const authRoles = {
	admin: adminAc,
	user: userAc,
	reviewer: defaultAc.newRole({ user: [], session: [] })
};

export type AuthOptions = {
	db: Database;
	secret: string;
	baseURL: string;
	/** Plugins that must come after the built-in ones (SvelteKit's cookie plugin). */
	trailingPlugins?: BetterAuthPlugin[];
};

// Relative imports only, no `$app/*`: `auth generate` and the seed script load
// this file outside Vite. The SvelteKit-specific wiring is in ./index.ts.
export function createAuth({ db, secret, baseURL, trailingPlugins = [] }: AuthOptions) {
	return betterAuth({
		secret,
		baseURL,
		trustedOrigins: [baseURL],
		database: drizzleAdapter(db, { provider: 'pg', schema }),
		// Closed registration: only an admin creates accounts.
		emailAndPassword: { enabled: true, disableSignUp: true },
		plugins: [admin({ roles: authRoles }), ...trailingPlugins]
	});
}

export type Auth = ReturnType<typeof createAuth>;
