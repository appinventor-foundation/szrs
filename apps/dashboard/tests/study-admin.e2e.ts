// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { expect, test, type Page } from '@playwright/test';
import { adminCredentials } from './support/auth.js';
import { resetDatabase } from './support/database.js';
import { newSession, signIn, visit } from './support/page.js';
import { manifestFile, studyId, studyManifest } from './support/study.js';
import { createUser } from './support/users.js';

// The human study's admin page: importing the manifest and giving slots to
// reviewer accounts (planning_documents/rating_page_v1.md, sections 4 and 6).

async function importManifest(page: Page, manifest: unknown) {
	await visit(page, '/admin/study');
	await page.getByLabel('Manifest (JSON)').setInputFiles(manifestFile(manifest));
	await page.getByRole('button', { name: 'Import' }).click();
}

const slots = (page: Page) => page.getByRole('table', { name: `Slots of ${studyId}` });

test.beforeEach(async ({ page }) => {
	await resetDatabase();
	await signIn(page, adminCredentials);
});

test('an admin imports a manifest and sees its slots', async ({ page }) => {
	await visit(page, '/');
	await page.getByRole('navigation').getByRole('link', { name: 'Study' }).click();
	await expect(page.getByRole('heading', { name: 'Study', level: 1 })).toBeVisible();
	await expect(page.getByText('No study has been imported yet.')).toBeVisible();

	await importManifest(page, studyManifest());

	await expect(page.getByRole('status')).toHaveText(
		`Imported ${studyId}: 2 items, 1 controls, 2 slots.`
	);
	await expect(
		page.getByText('2 items, 1 controls, 2 slots (0 with an account), 0 answers.')
	).toBeVisible();
	await expect(slots(page).getByRole('row')).toHaveCount(3);
	await expect(slots(page).getByRole('cell', { name: 'R01', exact: true })).toBeVisible();
	await expect(slots(page).getByRole('row', { name: /R02/ }).getByText('0 of 3')).toBeVisible();
});

test('a broken manifest is refused with the reason and nothing is imported', async ({ page }) => {
	const missing = studyManifest();
	missing.items[1].pictures.semantic = 'study/no-such-picture.png';

	await importManifest(page, missing);
	await expect(page.getByText('the picture study/no-such-picture.png is missing')).toBeVisible();

	await importManifest(page, { ...studyManifest(), lists: [{ slot: 'R01', items: ['fizzbuzz'] }] });
	await expect(page.getByText('slot R01 does not start with the warm-up')).toBeVisible();

	await visit(page, '/admin/study');
	await expect(page.getByText('No study has been imported yet.')).toBeVisible();
});

test('an admin gives a slot to a reviewer account, and only to one', async ({ page }) => {
	const rita = await createUser(page, { name: 'Rita Reviewer', role: 'reviewer' });
	await createUser(page, { name: 'Mo Member', role: 'user' });
	await importManifest(page, studyManifest());

	const r01 = slots(page).getByRole('row', { name: /R01/ });
	const choices = r01.getByLabel('Reviewer for R01').getByRole('option');
	await expect(choices).toHaveText(['No account', `Rita Reviewer (${rita.email})`]);

	await r01.getByLabel('Reviewer for R01').selectOption({ label: `Rita Reviewer (${rita.email})` });
	await r01.getByRole('button', { name: 'Save R01' }).click();
	await expect(r01.getByRole('status')).toHaveText('Saved');
	await expect(page.getByText('(1 with an account)', { exact: false })).toBeVisible();

	const r02 = slots(page).getByRole('row', { name: /R02/ });
	await r02.getByLabel('Reviewer for R02').selectOption({ label: `Rita Reviewer (${rita.email})` });
	await r02.getByRole('button', { name: 'Save R02' }).click();
	await expect(r02.getByText('That reviewer already has slot R01.')).toBeVisible();
});

test('the page is for admins only', async ({ page, browser }) => {
	const member = await createUser(page, { role: 'user' });
	const reviewer = await createUser(page, { role: 'reviewer' });

	const one = await newSession(browser);
	await signIn(one.page, member);
	expect((await one.page.request.get('/admin/study', { maxRedirects: 0 })).status()).toBe(403);
	await one.context.close();

	const two = await newSession(browser);
	await signIn(two.page, reviewer);
	await visit(two.page, '/admin/study');
	await expect(two.page).toHaveURL('/study');
	await two.context.close();
});
