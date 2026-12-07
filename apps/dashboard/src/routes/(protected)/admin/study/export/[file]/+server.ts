// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { error } from '@sveltejs/kit';
import { STUDY_ID_PATTERN } from '#lib/schemas/study.js';
import { getStudyAdminService } from '#lib/server/container.js';
import type { ExportedReview } from '#lib/server/services/study-admin.js';
import { toCsv } from '#lib/server/csv.js';
import type { RequestHandler } from './$types';

// A study's answers, as `<study id>.json` (answers and slots, for the analysis
// in apps/evals) or `<study id>.csv` (answers only, for a spreadsheet). The
// reviewer is the slot, never a name or email. Admins only, like everything
// under /admin.
const COLUMNS: (keyof ExportedReview)[] = [
	'studyId',
	'slot',
	'experience',
	'itemId',
	'kind',
	'programId',
	'tier',
	'seen',
	'modelId',
	'reassignedFrom',
	'semanticFaithful',
	'semanticComplete',
	'conceptFaithful',
	'conceptComplete',
	'conceptCount',
	'groupingComment',
	'useful',
	'comment',
	'openedAt',
	'submittedAt',
	'seconds',
	'interrupted'
];

export const GET: RequestHandler = async ({ params }) => {
	const match = /^(.+)\.(json|csv)$/.exec(params.file);
	if (!match || !STUDY_ID_PATTERN.test(match[1])) error(404, 'Not found');
	const [, studyId, format] = match;

	const data = await getStudyAdminService().exportStudy(studyId);
	const headers = {
		'content-disposition': `attachment; filename="${studyId}.${format}"`,
		'cache-control': 'private, no-store',
		'x-content-type-options': 'nosniff'
	};
	if (format === 'json') {
		return new Response(JSON.stringify(data, null, '\t'), {
			headers: { ...headers, 'content-type': 'application/json; charset=utf-8' }
		});
	}
	return new Response(toCsv(COLUMNS, data.reviews), {
		headers: { ...headers, 'content-type': 'text/csv; charset=utf-8' }
	});
};
