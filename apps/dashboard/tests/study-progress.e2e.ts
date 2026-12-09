// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { expect, test, type Browser, type Page } from '@playwright/test';
import postgres from 'postgres';
import { adminCredentials } from './support/auth.js';
import { resetDatabase, testDatabaseUrl } from './support/database.js';
import { newSession, signIn, visit } from './support/page.js';
import { manifestFile, studyId, studyManifest } from './support/study.js';
import { createUser, type TestUser } from './support/users.js';

// The admin's progress view, reassignment, export and item preview
// (planning_documents/rating_page_v1.md, section 6). R01's list is the
// warm-up, fizzbuzz and calculator; R02's is the warm-up, countdown and fizzbuzz.

async function setUpStudy(admin: Page) {
	const reviewers = {
		R01: await createUser(admin, { name: 'Rita Reviewer', role: 'reviewer' }),
		R02: await createUser(admin, { name: 'Sam Reviewer', role: 'reviewer' })
	};
	await visit(admin, '/admin/study');
	await admin.getByLabel('Manifest (JSON)').setInputFiles(manifestFile(studyManifest()));
	await admin.getByRole('button', { name: 'Import' }).click();
	await expect(admin.getByRole('status')).toContainText(`Imported ${studyId}`);
	for (const [slot, user] of Object.entries(reviewers)) {
		const row = slotRow(admin, slot);
		await row
			.getByLabel(`Reviewer for ${slot}`)
			.selectOption({ label: `${user.name} (${user.email})` });
		await row.getByRole('button', { name: `Save ${slot}` }).click();
		await expect(row.getByRole('status')).toHaveText('Saved');
	}
	return reviewers;
}

const slotRow = (page: Page, slot: string) =>
	page
		.getByRole('table', { name: `Slots of ${studyId}` })
		.getByRole('row', { name: new RegExp(slot) });

// Signs a reviewer in, consents, skips the experience question and answers
// `count` items, the last one with `comment`.
async function answer(browser: Browser, user: TestUser, count: number, comment = '') {
	const { context, page } = await newSession(browser);
	await signIn(page, user);
	// Wait for each step's page, or the second click can land on the first page's button.
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page.getByText('How long have you used block languages?')).toBeVisible();
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL('/study/item/0');
	for (let i = 0; i < count; i++) {
		const levels = page.getByRole('radiogroup', { name: 'Level' });
		await levels.getByText('Semantic').click();
		await levels.getByText('Concept').click();
		for (const name of [
			'semanticFaithful',
			'semanticComplete',
			'conceptFaithful',
			'conceptComplete',
			'useful'
		]) {
			await page.locator(`input[name=${name}][value="${i + 2}"]`).check();
		}
		await page.getByLabel('Too many groups').check();
		if (i === count - 1 && comment) {
			await page.getByLabel(/Anything look wrong/).fill(comment);
		}
		await page.getByRole('button', { name: 'Submit and continue' }).click();
		await expect(page).toHaveURL(i + 1 < 3 ? `/study/item/${i + 1}` : '/study');
	}
	await context.close();
}

test.beforeEach(async ({ page }) => {
	await resetDatabase();
	await signIn(page, adminCredentials);
});

test('the admin follows progress and exports the answers by slot, never by name', async ({
	page,
	browser
}) => {
	const { R01 } = await setUpStudy(page);
	await answer(browser, R01, 2, '=HYPERLINK("http://example.com")');

	await visit(page, '/admin/study');
	const r01 = slotRow(page, 'R01');
	await expect(r01).toContainText('Yes');
	await expect(r01).toContainText('2 of 3');
	await expect(r01).toContainText('3.5');
	await expect(r01).toContainText('0 days');
	await expect(slotRow(page, 'R02')).toContainText('No');
	await expect(slotRow(page, 'R02')).toContainText('None');

	const csv = await page.request.get(`/admin/study/export/${studyId}.csv`);
	expect(csv.status()).toBe(200);
	expect(csv.headers()['content-type']).toContain('text/csv');
	expect(csv.headers()['content-disposition']).toBe(`attachment; filename="${studyId}.csv"`);
	const text = await csv.text();
	const lines = text.trim().split('\r\n');
	expect(lines).toHaveLength(3);
	expect(lines[0]).toMatch(/^studyId,slot,experience,itemId,kind,programId,tier,seen,modelId,/);
	expect(lines[2]).toContain('R01');
	expect(lines[2]).toContain('fizzbuzz');
	expect(lines[2]).toContain('claude-haiku-5.5');
	expect(lines[2]).toContain(`"'=HYPERLINK(""http://example.com"")"`);
	expect(text).not.toContain(R01.email);
	expect(text).not.toContain('Rita');

	const json = await (await page.request.get(`/admin/study/export/${studyId}.json`)).json();
	expect(json.studyId).toBe(studyId);
	expect(json.reviews).toHaveLength(2);
	expect(json.reviews[1]).toMatchObject({
		slot: 'R01',
		kind: 'main',
		programId: 'fizzbuzz',
		useful: 3,
		conceptCount: 'too-many',
		interrupted: false
	});
	expect(typeof json.reviews[1].seconds).toBe('number');
	expect(json.participants.map((p: { slot: string }) => p.slot)).toEqual(['R01', 'R02']);
	expect(JSON.stringify(json)).not.toContain(R01.email);

	expect((await page.request.get('/admin/study/export/Bad%20Id.csv')).status()).toBe(404);
	expect((await page.request.get(`/admin/study/export/${studyId}.xml`)).status()).toBe(404);
});

test('reviewers cannot export', async ({ page, browser }) => {
	const { R01 } = await setUpStudy(page);
	const { context, page: reviewer } = await newSession(browser);
	await signIn(reviewer, R01);

	const response = await reviewer.request.get(`/admin/study/export/${studyId}.json`, {
		maxRedirects: 0
	});
	expect(response.status()).toBe(303);
	await context.close();
});

test('a list idle for a week has its unanswered items reassigned', async ({ page, browser }) => {
	const { R02 } = await setUpStudy(page);
	await answer(browser, R02, 1);

	await visit(page, '/admin/study');
	await expect(slotRow(page, 'R01').getByRole('button', { name: 'Reassign R01' })).toHaveCount(0);

	// R01 never started; make its import ten days old.
	const sql = postgres(testDatabaseUrl);
	try {
		await sql`UPDATE study_participants SET created_at = now() - interval '10 days' WHERE study_id = ${studyId} AND slot = 'R01'`;
	} finally {
		await sql.end();
	}

	await visit(page, '/admin/study');
	await expect(slotRow(page, 'R01')).toContainText('10 days');
	await slotRow(page, 'R01').getByRole('button', { name: 'Reassign R01' }).click();
	// fizzbuzz stays (R02 already has it); calculator moves to R02.
	await expect(slotRow(page, 'R01').getByRole('status')).toHaveText('Moved 1, kept 1');
	await expect(slotRow(page, 'R01')).toContainText('0 of 2');
	await expect(slotRow(page, 'R02')).toContainText('1 of 4');

	// The answer R02 gave before stays theirs.
	const json = await (await page.request.get(`/admin/study/export/${studyId}.json`)).json();
	expect(json.reviews.map((r: { slot: string }) => r.slot)).toEqual(['R02']);
});

test('an admin previews an item as reviewers see it, and nothing is recorded', async ({ page }) => {
	await setUpStudy(page);

	await page.getByText('Items (4)').click();
	await page
		.getByRole('table', { name: `Items of ${studyId}` })
		.getByRole('link', { name: 'calculator' })
		.click();
	await expect(page.getByRole('heading', { name: 'Preview: calculator' })).toBeVisible();
	await expect(page.getByText('known-bad · M · seen · gemma-4-26b-a4b-it')).toBeVisible();
	const detail = page.locator('img[alt="Detail level"]');
	await expect(detail).toBeVisible();
	expect(await detail.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
	await expect(page.locator('input[name=useful][value="3"]')).toBeDisabled();

	await visit(page, '/admin/study');
	await expect(slotRow(page, 'R01')).toContainText('None');
});
