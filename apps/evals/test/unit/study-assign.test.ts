// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { describe, expect, it } from 'vitest';

import type { CorpusProgram, Tier } from '../../baseline/corpus/index.js';
import {
	buildLists,
	chooseZooms,
	itemKey,
	seededRandom,
	TIER_MINUTES,
	type ItemKind,
	type StudyItem
} from '../../study/assign.js';

const MODELS = ['m1', 'm2', 'm3'];

const program = (id: string, tier: Tier): CorpusProgram => ({ id, tier }) as CorpusProgram;

const item = (
	programId: string,
	tier: Tier,
	kind: ItemKind = 'main',
	modelId = 'm1'
): StudyItem => ({
	key: itemKey(programId, modelId),
	kind,
	programId,
	tier,
	seen: true,
	modelId,
	pictures: {
		detail: `${programId}.png`,
		semantic: `${programId}-s.png`,
		concept: `${programId}-c.png`
	}
});

describe('chooseZooms', () => {
	const programs = [
		...['s1', 's2', 's3', 's4', 's5', 's6'].map((id) => program(id, 'S')),
		...['x1', 'x2', 'x3'].map((id) => program(id, 'XL'))
	];
	const seen = (id: string) => ['s1', 's2', 's3', 'x1'].includes(id);

	it('gives every model about a third of every tier, one XL each', () => {
		const { chosen, swaps, dropped } = chooseZooms(programs, MODELS, () => true, seen);

		const count = (model: string, tier: Tier) =>
			chosen.filter((c) => c.modelId === model && c.program.tier === tier).length;
		for (const model of MODELS) {
			expect(count(model, 'S')).toBe(2);
			expect(count(model, 'XL')).toBe(1);
		}
		expect(swaps).toEqual([]);
		expect(dropped).toEqual([]);
	});

	it('takes the next model in the fixed order when the chosen zoom cannot be shown', () => {
		const usable = (programId: string, model: string) => !(programId === 's1' && model === 'm1');

		const { chosen, swaps } = chooseZooms(programs, MODELS, usable, seen);

		expect(chosen.find((c) => c.program.id === 's1')?.modelId).toBe('m2');
		expect(swaps).toEqual([{ programId: 's1', from: 'm1', to: 'm2' }]);
	});

	it('drops a program no model can show, and says so', () => {
		const { chosen, dropped } = chooseZooms(programs, MODELS, (id) => id !== 'x2', seen);

		expect(dropped).toEqual(['x2']);
		expect(chosen.map((c) => c.program.id)).not.toContain('x2');
	});
});

describe('buildLists', () => {
	// 14 S, 14 M, 9 L and 3 XL main items, as in the protocol; five controls and a warm-up.
	const main = [
		...Array.from({ length: 14 }, (_, i) => item(`s${i}`, 'S')),
		...Array.from({ length: 14 }, (_, i) => item(`m${i}`, 'M')),
		...Array.from({ length: 9 }, (_, i) => item(`l${i}`, 'L')),
		...Array.from({ length: 3 }, (_, i) => item(`x${i}`, 'XL'))
	];
	const controls = [
		item('m0', 'M', 'known-bad', 'weak'),
		item('s0', 'S', 'seeded-colour', 'odd'),
		item('m1', 'M', 'seeded-colour', 'odd'),
		item('m2', 'M', 'seeded-colour', 'weak'),
		item('fee', 'M', 'reference', 'reference')
	];
	const warmUp = item('bus-fare', 'S', 'warm-up');
	const build = (reviewers: number, seed = 1) =>
		buildLists({ main, controls, warmUp, reviewers, reviewsPerItem: 2, seed });
	const kindOf = new Map([...main, ...controls, warmUp].map((i) => [i.key, i]));

	for (const reviewers of [8, 12, 15]) {
		it(`follows every rule with ${reviewers} reviewers`, () => {
			const lists = build(reviewers);

			expect(lists).toHaveLength(reviewers);
			// Every main item twice, by two different reviewers.
			for (const one of main) {
				const holders = lists.filter((list) => list.items.includes(one.key));
				expect(holders, one.key).toHaveLength(2);
			}
			for (const list of lists) {
				const items = list.items.map((key) => kindOf.get(key)!);
				expect(items[0].kind).toBe('warm-up');
				expect(items.filter((i) => i.kind === 'warm-up')).toHaveLength(1);
				// Never a program twice, controls and warm-up included.
				expect(new Set(items.map((i) => i.programId)).size, list.slot).toBe(items.length);
				expect(
					items.filter((i) => i.tier === 'XL' && i.kind === 'main').length
				).toBeLessThanOrEqual(1);
				// One control, and it and the XL item in the first half (after the warm-up).
				const rest = items.slice(1);
				const half = Math.ceil(rest.length / 2);
				const special = rest.flatMap((i, at) => (i.kind !== 'main' || i.tier === 'XL' ? [at] : []));
				expect(rest.filter((i) => i.kind !== 'main')).toHaveLength(1);
				for (const at of special)
					expect(at, list.slot).toBeLessThan(Math.max(half, special.length));
			}
		});
	}

	it('balances the minutes across reviewers, within one XL item', () => {
		const minutes = build(12).map((list) => list.minutes);

		expect(Math.max(...minutes) - Math.min(...minutes)).toBeLessThanOrEqual(TIER_MINUTES.XL);
	});

	it('hands out the controls about half seeded, a quarter known-bad, a quarter reference', () => {
		const lists = build(12);
		const kinds = lists.map(
			(list) =>
				list.items
					.map((key) => kindOf.get(key)!)
					.find((i) => !['main', 'warm-up'].includes(i.kind))!.kind
		);

		expect(kinds.filter((k) => k === 'seeded-colour')).toHaveLength(6);
		expect(kinds.filter((k) => k === 'known-bad')).toHaveLength(3);
		expect(kinds.filter((k) => k === 'reference')).toHaveLength(3);
	});

	it('gives the same lists for the same seed, and other lists for another seed', () => {
		expect(build(12, 7)).toEqual(build(12, 7));
		expect(build(12, 7)).not.toEqual(build(12, 8));
	});

	it('says when there are too few reviewers to keep the rules', () => {
		expect(() => build(2)).toThrow('More reviewers are needed');
	});
});

describe('seededRandom', () => {
	it('repeats for a seed and stays in [0, 1)', () => {
		const a = seededRandom(42);
		const b = seededRandom(42);
		const values = Array.from({ length: 100 }, () => a());
		expect(values).toEqual(Array.from({ length: 100 }, () => b()));
		expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
	});
});
