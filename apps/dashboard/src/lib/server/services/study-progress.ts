// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { IDLE_DAYS_TO_REASSIGN, TIER_MINUTES, type StudyItem } from '#lib/schemas/study.js';

// Pure rules for the admin's progress view and for reassigning an idle list
// (planning_documents/rating_page_v1.md, section 4; protocol 5.1 and 7).

// One entry of a slot's list, with what the database knows about it.
export interface ListRow {
	slot: string;
	itemId: string;
	programId: string;
	tier: StudyItem['tier'];
	kind: StudyItem['kind'];
	position: number;
	answered: boolean;
	lastOpenedAt: Date | null;
	submittedAt: Date | null;
}

export interface SlotState {
	slot: string;
	consentedAt: Date | null;
	experienceAskedAt: Date | null;
	finishedAt: Date | null;
	// When the slot was imported: the start of its idle time if nothing happened since.
	createdAt: Date;
}

export interface SlotProgress {
	minutesLeft: number;
	unanswered: number;
	lastActivity: Date | null;
	idleDays: number;
	canReassign: boolean;
}

export interface Move {
	itemId: string;
	from: string;
	to: string;
}

const DAY = 24 * 60 * 60 * 1000;

const latest = (dates: (Date | null)[]): Date | null =>
	dates.reduce<Date | null>((a, d) => (d && (!a || d > a) ? d : a), null);

// The unanswered items that count: the warm-up stays with its slot.
const unansweredOf = (rows: ListRow[], slot: string) =>
	rows.filter((row) => row.slot === slot && !row.answered && row.kind !== 'warm-up');

export function slotProgress(rows: ListRow[], state: SlotState, now: Date): SlotProgress {
	const own = rows.filter((row) => row.slot === state.slot);
	const unanswered = unansweredOf(rows, state.slot);
	const lastActivity = latest([
		state.consentedAt,
		state.experienceAskedAt,
		...own.map((row) => row.lastOpenedAt),
		...own.map((row) => row.submittedAt)
	]);
	const idleDays = Math.floor((now.getTime() - (lastActivity ?? state.createdAt).getTime()) / DAY);
	return {
		minutesLeft: unanswered.reduce((sum, row) => sum + TIER_MINUTES[row.tier], 0),
		unanswered: unanswered.length,
		lastActivity,
		idleDays,
		canReassign: idleDays >= IDLE_DAYS_TO_REASSIGN && unanswered.length > 0
	};
}

// Where the unanswered items of an idle slot go: each to another slot that is
// neither idle nor finished (a reviewer who finished has said goodbye) and
// does not already have that program (so no reviewer sees
// a program twice and an item's reviewers stay distinct), the one with the
// fewest estimated minutes left first, then by slot name. Items no slot can
// take stay where they are.
export function planReassignment(
	rows: ListRow[],
	states: SlotState[],
	source: string,
	now: Date
): { moves: Move[]; kept: string[] } {
	const candidates = states.filter(
		(state) =>
			state.slot !== source &&
			state.finishedAt === null &&
			slotProgress(rows, state, now).idleDays < IDLE_DAYS_TO_REASSIGN
	);
	const load = new Map(
		candidates.map((state) => [state.slot, slotProgress(rows, state, now).minutesLeft])
	);
	const programs = new Map(
		candidates.map((state) => [
			state.slot,
			new Set(rows.filter((row) => row.slot === state.slot).map((row) => row.programId))
		])
	);

	const moves: Move[] = [];
	const kept: string[] = [];
	const items = unansweredOf(rows, source).sort((a, b) => a.position - b.position);
	for (const item of items) {
		const target = candidates
			.filter((state) => !programs.get(state.slot)!.has(item.programId))
			.sort((a, b) => load.get(a.slot)! - load.get(b.slot)! || a.slot.localeCompare(b.slot))[0];
		if (!target) {
			kept.push(item.itemId);
			continue;
		}
		moves.push({ itemId: item.itemId, from: source, to: target.slot });
		load.set(target.slot, load.get(target.slot)! + TIER_MINUTES[item.tier]);
		programs.get(target.slot)!.add(item.programId);
	}
	return { moves, kept };
}
