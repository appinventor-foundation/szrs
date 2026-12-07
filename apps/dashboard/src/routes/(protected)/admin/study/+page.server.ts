// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { fail } from '@sveltejs/kit';
import { MANIFEST_MAX_BYTES, mapSlotFormSchema, reassignFormSchema } from '#lib/schemas/study.js';
import { getStudyAdminService } from '#lib/server/container.js';
import { attempt, formError, parseForm } from '#lib/server/forms.js';
import type { Actions, PageServerLoad } from './$types';

// The human study's admin page: import the manifest that `pnpm study:assign`
// makes in apps/evals, give each reviewer slot an account, follow progress and
// reassign the unanswered items of a list idle for a week
// (planning_documents/rating_page_v1.md, sections 4 and 6).
export const load: PageServerLoad = async () => getStudyAdminService().overview();

export const actions: Actions = {
	import: async ({ request }) => {
		const file = (await request.formData()).get('manifest');
		if (!(file instanceof File) || file.size === 0) {
			return fail(400, { action: 'import', errors: formError('Choose a manifest file') });
		}
		if (file.size > MANIFEST_MAX_BYTES) {
			return fail(400, { action: 'import', errors: formError('The manifest is too large') });
		}
		const text = await file.text();
		const result = await attempt(() => getStudyAdminService().importManifest(text));
		if (!result.ok) return fail(400, { action: 'import', errors: formError(result.message) });
		return { action: 'import', success: true, imported: result.data };
	},

	map: async ({ request }) => {
		const form = parseForm(mapSlotFormSchema, await request.formData());
		if (!form.ok) return fail(400, { action: 'map', errors: form.errors, values: form.values });

		const { studyId, slot, userId } = form.data;
		const result = await attempt(() => getStudyAdminService().mapSlot(studyId, slot, userId));
		if (!result.ok) {
			return fail(400, { action: 'map', slot, errors: formError(result.message) });
		}
		return { action: 'map', slot, success: true };
	},

	reassign: async ({ request }) => {
		const form = parseForm(reassignFormSchema, await request.formData());
		if (!form.ok) return fail(400, { action: 'reassign', errors: form.errors });

		const { studyId, slot } = form.data;
		const result = await attempt(() => getStudyAdminService().reassign(studyId, slot));
		if (!result.ok) {
			return fail(400, { action: 'reassign', slot, errors: formError(result.message) });
		}
		return { action: 'reassign', slot, success: true, moved: result.data };
	}
};
