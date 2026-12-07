// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { error } from '@sveltejs/kit';
import { z } from 'zod';
import { getStudyAdminService } from '#lib/server/container.js';
import { mapDomainErrors } from '#lib/server/forms.js';
import type { PageServerLoad } from './$types';

// An item as a reviewer sees it, for an admin checking an import. Nothing is
// recorded: no opening time, no answer.
export const load: PageServerLoad = async ({ params }) => {
	const itemId = z.uuid().safeParse(params.itemId);
	if (!itemId.success) error(404, 'Not found');
	return { item: await mapDomainErrors(() => getStudyAdminService().item(itemId.data)) };
};
