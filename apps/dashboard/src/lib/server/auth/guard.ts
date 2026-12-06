// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { isAdmin, isReviewer } from './roles.js';

export type AccessDecision = 'allow' | 'login' | 'forbidden' | 'study';

// Route ids of the `(protected)` group. Everything under it needs a signed-in
// user and everything under `admin` needs the admin role. Anything else
// (home, /login, /healthz, /api/auth/*) is public.
const PROTECTED = '/(protected)';
const ADMIN = '/(protected)/admin';

// A reviewer of the human study sees only the study, so nothing names the
// models or prompts they rate (the eval reports, the demos, the zoom API):
// every other page, the home page included, sends them to the study. Signing
// in and out and routes with no id (better-auth's /api/auth/*, static files,
// unknown paths) stay open to them.
const STUDY = '/(protected)/study';
const OPEN_TO_REVIEWERS = ['/login', '/logout', '/healthz'];

function isUnder(routeId: string, prefix: string): boolean {
	return routeId === prefix || routeId.startsWith(`${prefix}/`);
}

export function decideAccess(
	routeId: string | null,
	user: { role?: string | null } | null | undefined
): AccessDecision {
	if (
		routeId &&
		isReviewer(user) &&
		!isUnder(routeId, STUDY) &&
		!OPEN_TO_REVIEWERS.includes(routeId)
	) {
		return 'study';
	}
	if (!routeId || !isUnder(routeId, PROTECTED)) return 'allow';
	if (!user) return 'login';
	if (isUnder(routeId, ADMIN) && !isAdmin(user)) return 'forbidden';
	return 'allow';
}
