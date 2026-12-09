// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { positionSchema, reviewFormSchema } from '#lib/schemas/study.js';
import { getStudyReviewService } from '#lib/server/container.js';
import { mapDomainErrors, parseForm } from '#lib/server/forms.js';
import type { Actions, PageServerLoad } from './$types';

// One item of the reviewer's list, by its position in that list (which says
// nothing about the item). Only the next unanswered item opens; anything else
// goes back to /study, which knows where the reviewer is.
function context(event: Pick<RequestEvent, 'locals' | 'params'>) {
	const userId = event.locals.user?.id;
	if (!userId) error(401, 'Sign in required');
	const position = positionSchema.safeParse(event.params.position);
	if (!position.success) error(404, 'Not found');
	return { userId, position: position.data };
}

const backToStudy = () => redirect(303, resolve('/(protected)/study'));

export const load: PageServerLoad = async (event) => {
	const { userId, position } = context(event);
	const item = await mapDomainErrors(() => getStudyReviewService().openItem(userId, position));
	if (!item) backToStudy();
	return { item: item! };
};

export const actions: Actions = {
	default: async (event) => {
		const { userId, position } = context(event);
		const form = parseForm(reviewFormSchema, await event.request.formData());
		if (!form.ok) return fail(400, { position, errors: form.errors, values: form.values });
		await mapDomainErrors(() => getStudyReviewService().submit(userId, position, form.data));
		backToStudy();
	}
};
