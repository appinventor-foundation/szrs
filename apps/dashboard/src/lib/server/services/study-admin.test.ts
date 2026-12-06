// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { describe, expect, it } from 'vitest';
import type { Manifest } from '#lib/schemas/study.js';
import { RuleViolationError } from '#lib/server/errors.js';
import { fakeStudyAdminRepository } from '#lib/server/test-support/fake-study-repository.js';
import { createStudyAdminService, manifestProblems } from './study-admin.js';

const pictures = (name: string) => ({
	detail: `study/${name}__detail.png`,
	semantic: `study/${name}__semantic.png`,
	concept: `study/${name}__concept.png`
});

function manifest(overrides: Partial<Manifest> = {}): Manifest {
	return {
		studyId: 'test-study',
		items: [
			{
				key: 'warm',
				kind: 'warm-up',
				programId: 'greeting',
				tier: 'S',
				seen: true,
				modelId: 'm1',
				pictures: pictures('warm')
			},
			{
				key: 'a',
				kind: 'main',
				programId: 'fizzbuzz',
				tier: 'M',
				seen: true,
				modelId: 'm1',
				pictures: pictures('a')
			},
			{
				key: 'b',
				kind: 'main',
				programId: 'countdown',
				tier: 'S',
				seen: true,
				modelId: 'm2',
				pictures: pictures('b')
			},
			{
				key: 'bad',
				kind: 'known-bad',
				programId: 'calculator',
				tier: 'M',
				seen: true,
				modelId: 'm3',
				pictures: pictures('bad')
			}
		],
		lists: [
			{ slot: 'R01', items: ['warm', 'a', 'bad'] },
			{ slot: 'R02', items: ['warm', 'b', 'a'] }
		],
		...overrides
	};
}

const reviewers = [
	{ id: 'rita', name: 'Rita', email: 'rita@example.com' },
	{ id: 'sam', name: 'Sam', email: 'sam@example.com' }
];

function setup(missing: string[] = []) {
	const fake = fakeStudyAdminRepository(reviewers);
	const service = createStudyAdminService(fake.repository, async (path) => !missing.includes(path));
	return { ...fake, service };
}

const refused = (message: string) =>
	expect.objectContaining({
		name: 'RuleViolationError',
		message: expect.stringContaining(message)
	});

describe('manifestProblems', () => {
	it('accepts a well-formed manifest', () => {
		expect(manifestProblems(manifest())).toEqual([]);
	});

	it('names every broken rule', () => {
		const base = manifest();
		const problems = manifestProblems({
			...base,
			items: [
				...base.items,
				{ ...base.items[1] },
				{ ...base.items[2], key: 'c' },
				{ ...base.items[2], key: 'lonely', programId: 'other' }
			],
			lists: [
				{ slot: 'R01', items: ['a', 'warm', 'nope', 'b', 'b'] },
				{ slot: 'R01', items: ['warm', 'c', 'bad'] }
			]
		});

		expect(problems).toEqual(
			expect.arrayContaining([
				'item a appears twice',
				'the zoom countdown/m2 appears twice',
				'slot R01 has two lists',
				'slot R01 does not start with the warm-up',
				'slot R01 has a warm-up after the start',
				'slot R01 lists an unknown item nope',
				'slot R01 lists b twice',
				'item lonely is in no list'
			])
		);
	});
});

describe('importManifest', () => {
	it('imports a valid manifest and reports what it holds', async () => {
		const { service, studies } = setup();

		const summary = await service.importManifest(JSON.stringify(manifest()));

		expect(summary).toMatchObject({
			studyId: 'test-study',
			items: 2,
			controls: 1,
			slots: 2,
			mapped: 0
		});
		expect(studies.get('test-study')?.lists[0].items).toEqual(['warm', 'a', 'bad']);
	});

	it('refuses text that is not JSON or not a manifest, saying where', async () => {
		const { service } = setup();

		await expect(service.importManifest('{oops')).rejects.toEqual(refused('not valid JSON'));
		await expect(
			service.importManifest(JSON.stringify({ ...manifest(), studyId: 'Bad Id' }))
		).rejects.toEqual(refused('studyId'));
		const outside = manifest();
		outside.items[1].pictures.semantic = '../secret.png';
		await expect(service.importManifest(JSON.stringify(outside))).rejects.toEqual(
			refused('items.1.pictures.semantic')
		);
	});

	it('refuses a manifest whose pictures are missing, naming them', async () => {
		const { service, studies } = setup(['study/b__concept.png']);

		await expect(service.importManifest(JSON.stringify(manifest()))).rejects.toEqual(
			refused('the picture study/b__concept.png is missing')
		);
		expect(studies.size).toBe(0);
	});

	it('replaces a study with no answers yet, keeping each remaining slot’s account', async () => {
		const { service, accounts } = setup();
		await service.importManifest(JSON.stringify(manifest()));
		await service.mapSlot('test-study', 'R01', 'rita');

		const again = manifest({ lists: [{ slot: 'R01', items: ['warm', 'a', 'b', 'bad'] }] });
		await service.importManifest(JSON.stringify(again));

		expect(accounts.get('test-study/R01')).toBe('rita');
		expect(accounts.has('test-study/R02')).toBe(false);
	});

	it('refuses to import a study again once it has answers', async () => {
		const { service, answer } = setup();
		await service.importManifest(JSON.stringify(manifest()));
		answer('test-study', 'R02');

		await expect(service.importManifest(JSON.stringify(manifest()))).rejects.toEqual(
			refused('already has answers')
		);
	});
});

describe('mapSlot', () => {
	async function imported() {
		const context = setup();
		await context.service.importManifest(JSON.stringify(manifest()));
		return context;
	}

	it('gives a slot to a reviewer and takes it back', async () => {
		const { service, accounts } = await imported();

		await service.mapSlot('test-study', 'R01', 'rita');
		expect(accounts.get('test-study/R01')).toBe('rita');
		await service.mapSlot('test-study', 'R01', null);
		expect(accounts.get('test-study/R01')).toBeNull();
	});

	it('refuses an unknown slot, an account that is not a reviewer and a reviewer with another slot', async () => {
		const { service } = await imported();
		await service.mapSlot('test-study', 'R01', 'rita');

		await expect(service.mapSlot('test-study', 'R09', 'sam')).rejects.toEqual(
			refused('no slot R09')
		);
		await expect(service.mapSlot('test-study', 'R02', 'admin')).rejects.toEqual(
			refused('Only an active reviewer')
		);
		await expect(service.mapSlot('test-study', 'R02', 'rita')).rejects.toEqual(
			refused('already has slot R01')
		);
	});

	it('refuses to change the account of a slot that has answers', async () => {
		const { service, answer } = await imported();
		await service.mapSlot('test-study', 'R01', 'rita');
		answer('test-study', 'R01');

		await expect(service.mapSlot('test-study', 'R01', 'sam')).rejects.toBeInstanceOf(
			RuleViolationError
		);
	});
});
