// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { describe, expect, it } from 'vitest';
import { planReassignment, slotProgress, type ListRow, type SlotState } from './study-progress.js';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date('2026-12-20T12:00:00Z');
const daysAgo = (n: number) => new Date(now.getTime() - n * DAY);

const row = (slot: string, itemId: string, overrides: Partial<ListRow> = {}): ListRow => ({
	slot,
	itemId,
	programId: itemId,
	tier: 'S',
	kind: 'main',
	position: 1,
	answered: false,
	lastOpenedAt: null,
	submittedAt: null,
	...overrides
});

const state = (slot: string, overrides: Partial<SlotState> = {}): SlotState => ({
	slot,
	consentedAt: null,
	experienceAskedAt: null,
	finishedAt: null,
	createdAt: daysAgo(30),
	...overrides
});

describe('slotProgress', () => {
	it('counts minutes left by tier, leaving out the warm-up and answered items', () => {
		const rows = [
			row('R01', 'warm', { kind: 'warm-up', position: 0 }),
			row('R01', 'a', { tier: 'XL', position: 1 }),
			row('R01', 'b', { tier: 'M', position: 2 }),
			row('R01', 'c', { tier: 'L', position: 3, answered: true, submittedAt: daysAgo(1) })
		];

		const progress = slotProgress(rows, state('R01'), now);

		expect(progress.minutesLeft).toBe(10 + 4.5);
		expect(progress.unanswered).toBe(2);
		expect(progress.lastActivity).toEqual(daysAgo(1));
		expect(progress.idleDays).toBe(1);
		expect(progress.canReassign).toBe(false);
	});

	it('measures idle time from the last activity, or from the import when nothing happened', () => {
		const rows = [row('R01', 'a', { lastOpenedAt: daysAgo(8) }), row('R02', 'b')];

		expect(slotProgress(rows, state('R01', { consentedAt: daysAgo(9) }), now)).toMatchObject({
			idleDays: 8,
			canReassign: true
		});
		expect(slotProgress(rows, state('R02', { createdAt: daysAgo(3) }), now)).toMatchObject({
			lastActivity: null,
			idleDays: 3,
			canReassign: false
		});
	});

	it('has nothing to reassign once every item is answered', () => {
		const rows = [row('R01', 'a', { answered: true, submittedAt: daysAgo(20) })];

		expect(slotProgress(rows, state('R01'), now).canReassign).toBe(false);
	});
});

describe('planReassignment', () => {
	const active = (slot: string) => state(slot, { consentedAt: daysAgo(1) });

	it('sends each item to the active slot with the fewest minutes left', () => {
		const rows = [
			row('R01', 'warm', { kind: 'warm-up', position: 0 }),
			row('R01', 'x', { tier: 'M', position: 1 }),
			row('R01', 'y', { tier: 'S', position: 2 }),
			row('R02', 'p', { tier: 'L' }),
			row('R03', 'q', { tier: 'S' })
		];

		const plan = planReassignment(rows, [state('R01'), active('R02'), active('R03')], 'R01', now);

		// R03 has 2 minutes left, R02 has 5.5: x goes to R03 (now 6.5), then y to R02 (5.5 < 6.5).
		expect(plan.moves).toEqual([
			{ itemId: 'x', from: 'R01', to: 'R03' },
			{ itemId: 'y', from: 'R01', to: 'R02' }
		]);
		expect(plan.kept).toEqual([]);
	});

	it('never gives a slot a program it already has, and keeps what no slot can take', () => {
		const rows = [
			row('R01', 'x', { programId: 'fizzbuzz' }),
			row('R02', 'other-fizzbuzz', { programId: 'fizzbuzz' })
		];

		const plan = planReassignment(rows, [state('R01'), active('R02')], 'R01', now);

		expect(plan.moves).toEqual([]);
		expect(plan.kept).toEqual(['x']);
	});

	it('does not send items to slots that are idle themselves, or to unmapped untouched ones', () => {
		const rows = [row('R01', 'x'), row('R02', 'p', { lastOpenedAt: daysAgo(10) }), row('R03', 'q')];

		const plan = planReassignment(rows, [state('R01'), state('R02'), state('R03')], 'R01', now);

		expect(plan.moves).toEqual([]);
		expect(plan.kept).toEqual(['x']);
	});

	it('does not give more items to a reviewer who has finished', () => {
		const rows = [row('R01', 'x'), row('R02', 'p', { answered: true, submittedAt: daysAgo(1) })];
		const finished = state('R02', { consentedAt: daysAgo(2), finishedAt: daysAgo(1) });

		expect(planReassignment(rows, [state('R01'), finished], 'R01', now).kept).toEqual(['x']);
	});

	it('breaks ties by slot name', () => {
		const rows = [row('R01', 'x'), row('R03', 'p'), row('R02', 'q')];

		const plan = planReassignment(rows, [state('R01'), active('R03'), active('R02')], 'R01', now);

		expect(plan.moves[0].to).toBe('R02');
	});
});
