// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { error } from '@sveltejs/kit';
import { z } from 'zod';
import { pictureLevelSchema } from '#lib/schemas/study.js';
import { isAdmin } from '#lib/server/auth/roles.js';
import { getEvalsFiles, getStudyReviewService } from '#lib/server/container.js';
import { NotFoundError } from '#lib/server/errors.js';
import type { RequestHandler } from './$types';

// A study item's picture, by item id and level. The files are named after the
// model, so they are never linked by name: this looks the file up and serves
// it only to a reviewer whose list has the item, or to an admin. Anything else,
// an unknown item included, is a plain 404 that says nothing.
export const GET: RequestHandler = async ({ params, locals }) => {
	const user = locals.user;
	if (!user) error(401, 'Sign in required');
	const itemId = z.uuid().safeParse(params.itemId);
	const level = pictureLevelSchema.safeParse(params.level);
	if (!itemId.success || !level.success) error(404, 'Not found');

	try {
		const path = await getStudyReviewService().picturePath(
			{ id: user.id, isAdmin: isAdmin(user) },
			itemId.data,
			level.data
		);
		const file = await getEvalsFiles().read(path);
		return new Response(new Uint8Array(file.body), {
			headers: {
				'content-type': file.contentType,
				'x-content-type-options': 'nosniff',
				'cache-control': 'private, no-store'
			}
		});
	} catch (cause) {
		if (cause instanceof NotFoundError) error(404, 'Not found');
		throw cause;
	}
};
