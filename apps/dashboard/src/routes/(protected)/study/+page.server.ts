// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { experienceFormSchema, finishFormSchema } from '#lib/schemas/study.js';
import { getStudyReviewService } from '#lib/server/container.js';
import { mapDomainErrors, parseForm } from '#lib/server/forms.js';
import type { Actions, PageServerLoad } from './$types';

// The study's front door: it shows the reviewer's current step, or sends them
// to their next item (planning_documents/rating_page_v1.md, section 5).
function userId(event: Pick<RequestEvent, 'locals'>): string {
	const id = event.locals.user?.id;
	if (!id) error(401, 'Sign in required');
	return id;
}

export const load: PageServerLoad = async (event) => {
	const step = await getStudyReviewService().step(userId(event));
	if (step.kind === 'item') {
		redirect(
			303,
			resolve('/(protected)/study/item/[position]', { position: String(step.position) })
		);
	}
	return { step: step.kind };
};

const backToStudy = () => redirect(303, resolve('/(protected)/study'));

export const actions: Actions = {
	consent: async (event) => {
		await mapDomainErrors(() => getStudyReviewService().consent(userId(event)));
		backToStudy();
	},

	experience: async (event) => {
		const form = parseForm(experienceFormSchema, await event.request.formData());
		if (!form.ok) return fail(400, { action: 'experience', errors: form.errors });
		await mapDomainErrors(() =>
			getStudyReviewService().setExperience(userId(event), form.data.experience)
		);
		backToStudy();
	},

	finish: async (event) => {
		const form = parseForm(finishFormSchema, await event.request.formData());
		if (!form.ok) {
			return fail(400, { action: 'finish', errors: form.errors, values: form.values });
		}
		await mapDomainErrors(() => getStudyReviewService().finish(userId(event), form.data.comment));
		backToStudy();
	}
};
