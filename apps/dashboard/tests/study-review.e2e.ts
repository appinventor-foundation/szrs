// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { expect, test, type Page } from '@playwright/test';
import { adminCredentials } from './support/auth.js';
import { resetDatabase } from './support/database.js';
import { newSession, signIn, signOut, visit } from './support/page.js';
import { manifestFile, studyId, studyManifest } from './support/study.js';
import { createUser, type TestUser } from './support/users.js';

// A reviewer's way through the study (planning_documents/rating_page_v1.md,
// section 5). R01's list is the warm-up, fizzbuzz and the known-bad calculator;
// R02's is the warm-up, countdown and fizzbuzz.

const MODEL_NAMES = ['claude', 'haiku', 'gemini', 'gemma', 'known-bad', 'seeded', 'reference'];

async function setUpStudy(admin: Page, manifest: unknown = studyManifest()) {
	const reviewers = {
		R01: await createUser(admin, { name: 'Rita Reviewer', role: 'reviewer' }),
		R02: await createUser(admin, { name: 'Sam Reviewer', role: 'reviewer' })
	};
	await visit(admin, '/admin/study');
	await admin.getByLabel('Manifest (JSON)').setInputFiles(manifestFile(manifest));
	await admin.getByRole('button', { name: 'Import' }).click();
	await expect(admin.getByRole('status')).toContainText(`Imported ${studyId}`);
	const table = admin.getByRole('table', { name: `Slots of ${studyId}` });
	for (const [slot, user] of Object.entries(reviewers)) {
		const row = table.getByRole('row', { name: new RegExp(slot) });
		await row
			.getByLabel(`Reviewer for ${slot}`)
			.selectOption({ label: `${user.name} (${user.email})` });
		await row.getByRole('button', { name: `Save ${slot}` }).click();
		await expect(row.getByRole('status')).toHaveText('Saved');
	}
	return reviewers;
}

async function startAs(browser: import('@playwright/test').Browser, user: TestUser) {
	const session = await newSession(browser);
	await signIn(session.page, user);
	return session;
}

// Answers can be sent only once the Semantic and Concept levels have been opened.
async function openLevels(page: Page) {
	const levels = page.getByRole('radiogroup', { name: 'Level' });
	await levels.getByText('Semantic').click();
	await levels.getByText('Concept').click();
}

async function answerAll(page: Page, rating = '4') {
	await openLevels(page);
	for (const name of [
		'semanticFaithful',
		'semanticComplete',
		'conceptFaithful',
		'conceptComplete',
		'useful'
	]) {
		await page.locator(`input[name=${name}][value="${rating}"]`).check();
	}
	await page.getByLabel('About the right number of groups').check();
}

async function getThroughIntro(page: Page) {
	await expect(page).toHaveURL('/study');
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page.getByText('How long have you used block languages?')).toBeVisible();
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL('/study/item/0');
}

async function expectNoModelNames(page: Page) {
	const html = (await page.content()).toLowerCase();
	for (const name of MODEL_NAMES) expect(html, name).not.toContain(name);
}

test.beforeEach(async ({ page }) => {
	await resetDatabase();
	await signIn(page, adminCredentials);
});

test('a reviewer consents, practises, answers, stops, resumes and finishes', async ({
	page,
	browser
}) => {
	const { R01 } = await setUpStudy(page);
	const { context, page: reviewer } = await startAs(browser, R01);

	await expect(reviewer.getByText('By continuing you agree to take part.')).toBeVisible();
	await getThroughIntro(reviewer);

	// The practice program, with the instructions open and three pictures.
	await expect(reviewer.getByRole('heading', { name: 'Practice program' })).toBeVisible();
	await expect(reviewer.getByText('your answers to it are not counted')).toBeVisible();
	for (const level of ['Detail', 'Semantic', 'Concept']) {
		// Hidden levels are not in the accessibility tree, so find them by alt text.
		const picture = reviewer.locator(`img[alt="${level} level"]`);
		await expect(picture).toHaveCount(1);
		expect(await picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
	}
	await expect(reviewer.getByRole('img', { name: 'Detail level' })).toBeVisible();
	await expect(reviewer.getByRole('img', { name: 'Semantic level' })).toBeHidden();
	await reviewer.getByRole('radiogroup', { name: 'Level' }).getByText('Semantic').click();
	await expect(reviewer.getByRole('img', { name: 'Semantic level' })).toBeVisible();
	await expectNoModelNames(reviewer);

	// Answers wait until both the Semantic and the Concept level have been looked at.
	const submit = reviewer.getByRole('button', { name: 'Submit and continue' });
	await expect(submit).toBeDisabled();
	await expect(
		reviewer.getByText('Look at the Semantic and Concept levels before submitting.')
	).toBeVisible();
	await reviewer.getByRole('radiogroup', { name: 'Level' }).getByText('Concept').click();
	await expect(reviewer.getByRole('img', { name: 'Concept level' })).toBeVisible();
	await expect(submit).toBeEnabled();

	// A missing answer keeps what was chosen and says what is missing.
	await reviewer.locator('input[name=semanticFaithful][value="2"]').check();
	await reviewer.getByLabel('What would you group differently? (optional)').fill('keep this');
	await reviewer.getByRole('button', { name: 'Submit and continue' }).click();
	await expect(reviewer.getByText('Some answers are missing.')).toBeVisible();
	await expect(reviewer.getByText('Choose an answer').first()).toBeVisible();
	await expect(reviewer.locator('input[name=semanticFaithful][value="2"]')).toBeChecked();
	await expect(reviewer.getByLabel('What would you group differently? (optional)')).toHaveValue(
		'keep this'
	);

	await answerAll(reviewer);
	await reviewer.getByRole('button', { name: 'Submit and continue' }).click();
	await expect(reviewer).toHaveURL('/study/item/1');
	await expect(reviewer.getByRole('heading', { name: 'Program 1 of 2' })).toBeVisible();
	await expectNoModelNames(reviewer);
	await answerAll(reviewer, '5');
	await reviewer.getByRole('button', { name: 'Submit and continue' }).click();
	await expect(reviewer).toHaveURL('/study/item/2');

	// Stop, come back later: the study continues where it was left.
	await signOut(reviewer);
	await signIn(reviewer, R01);
	await expect(reviewer).toHaveURL('/study/item/2');
	await expect(reviewer.getByRole('heading', { name: 'Program 2 of 2' })).toBeVisible();
	await answerAll(reviewer, '1');
	await reviewer
		.getByLabel('Anything look wrong, odd or confusing? Anything else? (optional)')
		.fill('The colours look odd');
	await reviewer.getByRole('button', { name: 'Submit and continue' }).click();

	await expect(reviewer.getByText('You have answered every program.')).toBeVisible();
	await reviewer.getByLabel(/Anything you would like to tell us/).fill('Nice study');
	await reviewer.getByRole('button', { name: 'Finish' }).click();
	await expect(reviewer.getByText('There is nothing left to do.')).toBeVisible();

	// The admin sees the slot's three answers.
	await visit(page, '/admin/study');
	await expect(
		page.getByRole('table', { name: `Slots of ${studyId}` }).getByRole('row', { name: /R01/ })
	).toContainText('3 of 3');
	await context.close();
});

test('each program starts afresh: nothing chosen, Detail first, instructions in place', async ({
	page,
	browser
}) => {
	const { R01 } = await setUpStudy(page);
	const { context, page: reviewer } = await startAs(browser, R01);
	await getThroughIntro(reviewer);

	// Answer the practice program, leaving the Concept level and a fit choice showing.
	await answerAll(reviewer, '4');
	await reviewer.getByLabel('What would you group differently? (optional)').fill('group less');
	await reviewer.getByRole('button', { name: 'Submit and continue' }).click();
	await expect(reviewer).toHaveURL('/study/item/1');

	await expect(reviewer.getByRole('heading', { name: 'Program 1 of 2' })).toBeVisible();
	await expect(reviewer.locator('input[type=radio][name^=semantic]:checked')).toHaveCount(0);
	await expect(reviewer.locator('input[type=radio][name=useful]:checked')).toHaveCount(0);
	await expect(reviewer.locator('input[name=conceptCount]:checked')).toHaveCount(0);
	await expect(reviewer.getByLabel('What would you group differently? (optional)')).toHaveValue('');
	await expect(reviewer.getByRole('img', { name: 'Detail level' })).toBeVisible();
	await expect(reviewer.getByRole('img', { name: 'Concept level' })).toBeHidden();
	await expect(reviewer.getByRole('button', { name: 'Submit and continue' })).toBeDisabled();

	// The instructions open on the page, so a half-answered program is not lost.
	await reviewer.locator('input[name=semanticFaithful][value="3"]').check();
	await reviewer.getByText('Instructions', { exact: true }).click();
	await expect(reviewer.getByText('There are no right answers')).toBeVisible();
	await expect(reviewer).toHaveURL('/study/item/1');
	await expect(reviewer.locator('input[name=semanticFaithful][value="3"]')).toBeChecked();

	// These pictures are small, so there is nothing to shrink.
	await expect(reviewer.getByText('Shrink wide pictures to fit')).toHaveCount(0);
	await context.close();
});

test('a picture wider than the page can be shrunk to fit', async ({ page, browser }) => {
	const manifest = studyManifest();
	manifest.items[1].pictures.detail = 'study/wide__detail.png';
	const { R01 } = await setUpStudy(page, manifest);
	const { context, page: reviewer } = await startAs(browser, R01);
	await getThroughIntro(reviewer);
	await answerAll(reviewer);
	await reviewer.getByRole('button', { name: 'Submit and continue' }).click();
	await expect(reviewer).toHaveURL('/study/item/1');

	const detail = reviewer.getByRole('img', { name: 'Detail level' });
	await expect(reviewer.getByText('Some pictures are wider than the page')).toBeVisible();
	const frame = await reviewer
		.getByRole('region', { name: 'The program and its zoom' })
		.boundingBox();
	expect((await detail.boundingBox())!.width).toBeGreaterThan(frame!.width);
	await reviewer.getByText('Shrink wide pictures to fit').click();
	await expect
		.poll(async () => (await detail.boundingBox())!.width)
		.toBeLessThanOrEqual(frame!.width);
	await context.close();
});

test('answered and later items cannot be opened', async ({ page, browser }) => {
	const { R01 } = await setUpStudy(page);
	const { context, page: reviewer } = await startAs(browser, R01);
	await getThroughIntro(reviewer);

	await visit(reviewer, '/study/item/2');
	await expect(reviewer).toHaveURL('/study/item/0');
	await answerAll(reviewer);
	await reviewer.getByRole('button', { name: 'Submit and continue' }).click();
	await expect(reviewer).toHaveURL('/study/item/1');

	await visit(reviewer, '/study/item/0');
	await expect(reviewer).toHaveURL('/study/item/1');
	await visit(reviewer, '/study/item/not-a-number');
	await expect(reviewer.getByText('Not found')).toBeVisible();
	await context.close();
});

test('pictures go only to reviewers whose list has the item, and name no model', async ({
	page,
	browser
}) => {
	const { R01, R02 } = await setUpStudy(page);
	const rita = await startAs(browser, R01);
	await getThroughIntro(rita.page);
	await answerAll(rita.page);
	await rita.page.getByRole('button', { name: 'Submit and continue' }).click();
	await expect(rita.page).toHaveURL('/study/item/1');
	await answerAll(rita.page);
	await rita.page.getByRole('button', { name: 'Submit and continue' }).click();
	await expect(rita.page).toHaveURL('/study/item/2');

	// R01's third item, the calculator, is not on R02's list.
	const src = await rita.page.locator('img[alt="Semantic level"]').getAttribute('src');
	expect(src).toMatch(/^\/study\/pictures\/[0-9a-f-]{36}\/semantic$/);
	for (const name of MODEL_NAMES) expect(src).not.toContain(name);
	const own = await rita.page.request.get(src!);
	expect(own.status()).toBe(200);
	expect(own.headers()['content-type']).toBe('image/png');

	const sam = await startAs(browser, R02);
	expect((await sam.page.request.get(src!)).status()).toBe(404);
	expect((await page.request.get(src!)).status()).toBe(200);
	const unknown = '/study/pictures/00000000-0000-4000-8000-000000000000/semantic';
	expect((await page.request.get(unknown)).status()).toBe(404);
	expect((await page.request.get(src!.replace('semantic', 'secret'))).status()).toBe(404);

	await rita.context.close();
	await sam.context.close();
});

test('a reviewer with no slot is told there is nothing to review yet', async ({
	page,
	browser
}) => {
	const loner = await createUser(page, { role: 'reviewer' });
	const { context, page: reviewer } = await startAs(browser, loner);

	await expect(reviewer).toHaveURL('/study');
	await expect(reviewer.getByText('There is nothing to review yet.')).toBeVisible();
	await context.close();
});
