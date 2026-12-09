// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

/**
 * The human study's items and reviewer lists (planning_documents/human_study_v1.md, sections
 * 4.2, 5.1 and 7; the dashboard imports the result, rating_page_v1.md section 4). Pure: the
 * CLI (make-assignment.ts) reads the files and writes the manifest.
 */
import type { CorpusProgram, Tier } from '../baseline/corpus/index.js';

// Minutes per item by tier, from the pilot of 2026-12-09 (protocol 4.1: S 2.1, M 4.3, L 5.5;
// XL kept at 10, as the pilot timed one XL item at 7.3). The dashboard's TIER_MINUTES matches.
export const TIER_MINUTES: Record<Tier, number> = { S: 2, M: 4.5, L: 5.5, XL: 10 };

export type ItemKind = 'main' | 'warm-up' | 'known-bad' | 'reference' | 'seeded-colour';

export interface Pictures {
	detail: string;
	semantic: string;
	concept: string;
}

export interface StudyItem {
	key: string;
	kind: ItemKind;
	programId: string;
	tier: Tier;
	seen: boolean;
	modelId: string;
	pictures: Pictures;
}

export interface Manifest {
	studyId: string;
	items: StudyItem[];
	lists: { slot: string; items: string[] }[];
}

export const itemKey = (programId: string, modelId: string): string => `${programId}/${modelId}`;

/** A small seeded random generator (mulberry32), so the same seed gives the same lists. */
export function seededRandom(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function shuffle<T>(items: T[], random: () => number): T[] {
	const out = [...items];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

const TIERS: Tier[] = ['S', 'M', 'L', 'XL'];

/**
 * One model per program (protocol 4.2): within each tier, seen programs then fresh ones, the
 * models in turn, carrying the turn across tiers so every model gets about a third of every
 * tier. If the chosen model's zoom cannot be shown (invalid, or a level that did not draw), the
 * next model in the fixed order takes it, and the swap is reported; a program no model can show
 * is dropped and reported.
 */
export function chooseZooms(
	programs: CorpusProgram[],
	models: string[],
	usable: (programId: string, modelId: string) => boolean,
	seen: (programId: string) => boolean
): {
	chosen: { program: CorpusProgram; modelId: string }[];
	swaps: { programId: string; from: string; to: string }[];
	dropped: string[];
} {
	const chosen: { program: CorpusProgram; modelId: string }[] = [];
	const swaps: { programId: string; from: string; to: string }[] = [];
	const dropped: string[] = [];
	let turn = 0;
	for (const tier of TIERS) {
		const ofTier = programs
			.filter((program) => program.tier === tier)
			.sort((a, b) => Number(seen(b.id)) - Number(seen(a.id)) || a.id.localeCompare(b.id));
		for (const program of ofTier) {
			const first = turn % models.length;
			turn++;
			const order = models.map((_, i) => models[(first + i) % models.length]);
			const modelId = order.find((model) => usable(program.id, model));
			if (modelId === undefined) {
				dropped.push(program.id);
				continue;
			}
			if (modelId !== order[0]) swaps.push({ programId: program.id, from: order[0], to: modelId });
			chosen.push({ program, modelId });
		}
	}
	return { chosen, swaps, dropped };
}

interface Reviewer {
	slot: string;
	items: string[];
	programs: Set<string>;
	minutes: number;
	xl: number;
	control?: string;
}

/**
 * The reviewer lists (protocol 5.1, 6 and 7). Every list starts with the warm-up. Each reviewer
 * gets one control, in the turn seeded, known-bad, seeded, reference, so about half the controls
 * are seeded wrong colours and a quarter each are the known-bad and the reference. Each main item
 * gets `reviewsPerItem` reviewers: the XL items first, each to the reviewer with the fewest minutes
 * who has no XL item yet, then the rest the same way, never giving a reviewer a program twice
 * (their control's included) and, among equals, preferring reviewers who share few items with the
 * item's other reviewers. Within a list, the control and the XL item sit at random places in the
 * first half; the other items are in random order.
 */
export function buildLists(options: {
	main: StudyItem[];
	controls: StudyItem[];
	warmUp: StudyItem;
	reviewers: number;
	reviewsPerItem: number;
	seed: number;
}): { slot: string; items: string[]; minutes: number }[] {
	const { main, controls, warmUp, reviewers: count, reviewsPerItem, seed } = options;
	const random = seededRandom(seed);
	const width = String(count).length < 2 ? 2 : String(count).length;
	const reviewers: Reviewer[] = Array.from({ length: count }, (_, i) => ({
		slot: `R${String(i + 1).padStart(width, '0')}`,
		items: [],
		programs: new Set([warmUp.programId]),
		minutes: 0,
		xl: 0
	}));

	// One control each, in turn.
	const seeded = controls.filter((item) => item.kind === 'seeded-colour');
	const bad = controls.filter((item) => item.kind === 'known-bad');
	const reference = controls.filter((item) => item.kind === 'reference');
	const turns = [seeded, bad, seeded, reference];
	const used = new Map<StudyItem[], number>();
	reviewers.forEach((reviewer, i) => {
		const pool = turns[i % turns.length];
		if (pool.length === 0) return;
		const n = used.get(pool) ?? 0;
		used.set(pool, n + 1);
		const control = pool[n % pool.length];
		reviewer.control = control.key;
		reviewer.programs.add(control.programId);
		reviewer.minutes += TIER_MINUTES[control.tier];
	});

	const pairs = new Map<string, number>();
	const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
	const holders = new Map<string, Reviewer[]>();

	const byTier = (tier: Tier) =>
		shuffle(
			main.filter((item) => item.tier === tier),
			random
		);
	const order = [...byTier('XL'), ...byTier('L'), ...byTier('M'), ...byTier('S')];
	for (let copy = 0; copy < reviewsPerItem; copy++) {
		for (const item of order) {
			const others = holders.get(item.key) ?? [];
			const candidates = reviewers.filter(
				(reviewer) =>
					!reviewer.programs.has(item.programId) && (item.tier !== 'XL' || reviewer.xl === 0)
			);
			if (candidates.length === 0) {
				throw new Error(
					`No reviewer can take ${item.key}: every one already has the program or an XL item. More reviewers are needed.`
				);
			}
			const shared = (reviewer: Reviewer) =>
				others.reduce(
					(sum, other) => sum + (pairs.get(pairKey(reviewer.slot, other.slot)) ?? 0),
					0
				);
			const tiebreak = new Map(candidates.map((reviewer) => [reviewer, random()]));
			const pick = [...candidates].sort(
				(a, b) =>
					a.minutes - b.minutes || shared(a) - shared(b) || tiebreak.get(a)! - tiebreak.get(b)!
			)[0];
			for (const other of others) {
				const key = pairKey(pick.slot, other.slot);
				pairs.set(key, (pairs.get(key) ?? 0) + 1);
			}
			holders.set(item.key, [...others, pick]);
			pick.items.push(item.key);
			pick.programs.add(item.programId);
			pick.minutes += TIER_MINUTES[item.tier];
			if (item.tier === 'XL') pick.xl++;
		}
	}

	const tierOf = new Map(main.map((item) => [item.key, item.tier]));
	return reviewers.map((reviewer) => {
		const special = shuffle(
			[
				...(reviewer.control ? [reviewer.control] : []),
				...reviewer.items.filter((key) => tierOf.get(key) === 'XL')
			],
			random
		);
		const rest = shuffle(
			reviewer.items.filter((key) => !special.includes(key)),
			random
		);
		const length = special.length + rest.length;
		const firstHalf = Math.max(Math.ceil(length / 2), special.length);
		const places = shuffle(
			Array.from({ length: firstHalf }, (_, i) => i),
			random
		)
			.slice(0, special.length)
			.sort((a, b) => a - b);
		const list: string[] = [];
		let s = 0;
		for (let i = 0; i < length; i++) {
			list.push(places[s] === i ? special[s++] : rest.shift()!);
		}
		return { slot: reviewer.slot, items: [warmUp.key, ...list], minutes: reviewer.minutes };
	});
}
