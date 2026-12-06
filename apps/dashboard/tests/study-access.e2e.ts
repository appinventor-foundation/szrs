// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { expect, test } from '@playwright/test';
import { adminCredentials, baseURL } from './support/auth.js';
import { resetDatabase } from './support/database.js';
import { newSession, openAccountMenu, signIn, signOut, visit } from './support/page.js';
import { createUser } from './support/users.js';

// Reviewers of the human study see only the study, so nothing they can open
// names the models or prompts they rate (planning_documents/rating_page_v1.md).

test.beforeEach(async ({ page }) => {
	await resetDatabase();
	await signIn(page, adminCredentials);
});

test('an admin creates a reviewer, who lands on the study after signing in', async ({
	page,
	browser
}) => {
	await visit(page, '/admin/users/new');
	await page.getByLabel('Name').fill('Rita Reviewer');
	await page.getByLabel('Email').fill('rita@example.com');
	await page.getByLabel('Password').fill('reviewer-password-1');
	await page.getByLabel('Role').selectOption('reviewer');
	await page.getByRole('button', { name: 'Create user' }).click();
	await expect(page.getByText('rita@example.com · reviewer · Active')).toBeVisible();

	const { context, page: reviewer } = await newSession(browser);
	await signIn(reviewer, { email: 'rita@example.com', password: 'reviewer-password-1' });

	await expect(reviewer).toHaveURL('/study');
	await expect(reviewer.getByRole('heading', { name: 'Study' })).toBeVisible();
	const nav = reviewer.getByRole('navigation');
	await expect(nav.getByRole('link', { name: 'Study' })).toBeVisible();
	await expect(nav.getByRole('link', { name: 'Demos' })).toHaveCount(0);
	await expect(nav.getByRole('link', { name: 'Users' })).toHaveCount(0);
	await openAccountMenu(reviewer);
	await expect(reviewer.getByText('Reviewer', { exact: true })).toBeVisible();

	await signOut(reviewer);
	await context.close();
});

test('a reviewer is sent to the study from every other page and refused elsewhere', async ({
	page,
	browser
}) => {
	const credentials = await createUser(page, { role: 'reviewer' });
	const { context, page: reviewer } = await newSession(browser);
	await signIn(reviewer, credentials);

	for (const path of [
		'/',
		'/demos',
		'/admin/users',
		'/evals/index.html',
		'/evals/2026-01-01-sample.html',
		'/api/szrs/v1/models'
	]) {
		const response = await reviewer.request.get(path, { maxRedirects: 0 });
		expect(response.status(), path).toBe(303);
		// Kit's Location headers are relative (`./study`, `../study`): compare where they lead.
		expect(new URL(response.headers().location, `${baseURL}${path}`).pathname, path).toBe('/study');
	}

	const zoom = await reviewer.request.post('/api/szrs/v1/zoom/stream', {
		data: {},
		headers: { Origin: baseURL }
	});
	expect(zoom.status()).toBe(403);

	await visit(reviewer, '/demos');
	await expect(reviewer).toHaveURL('/study');
	await context.close();
});

test('only the known roles can be given', async ({ page }) => {
	const response = await page.request.post('/api/auth/admin/create-user', {
		data: {
			name: 'Nobody',
			email: 'nobody@example.com',
			password: 'nobody-password-1',
			role: 'superuser'
		},
		headers: { Origin: baseURL }
	});
	expect(response.status()).toBe(400);
});
