// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { getTableColumns, type Table } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import * as shared from '#lib/schemas/study.js';
import * as tables from './study.js';

// The shared Zod schemas are written by hand so the browser never loads the
// database layer. These tests are what stops them drifting from the tables.
const itemId = '3f1c2b6e-9a4d-4c52-8f0e-2a7b1d5e6c90';
const now = new Date();

const cases: [string, Table, z.ZodObject, Record<string, unknown>][] = [
	[
		'study_items',
		tables.studyItems,
		shared.studyItemSchema,
		{
			id: itemId,
			studyId: '2026-12-zoom-quality',
			kind: 'main',
			programId: 'fizzbuzz',
			tier: 'M',
			seen: true,
			modelId: 'claude-haiku-5.5',
			detailPicture: 'study/fizzbuzz__detail.png',
			semanticPicture: 'study/fizzbuzz__claude-haiku-5.5__v3__semantic.png',
			conceptPicture: 'study/fizzbuzz__claude-haiku-5.5__v3__concept.png',
			createdAt: now
		}
	],
	[
		'study_participants',
		tables.studyParticipants,
		shared.studyParticipantSchema,
		{
			studyId: '2026-12-zoom-quality',
			slot: 'R01',
			userId: null,
			consentedAt: null,
			experience: null,
			experienceAskedAt: null,
			finishedAt: null,
			closingComment: null,
			createdAt: now
		}
	],
	[
		'study_assignments',
		tables.studyAssignments,
		shared.studyAssignmentSchema,
		{
			studyId: '2026-12-zoom-quality',
			slot: 'R01',
			itemId,
			position: 0,
			assignedAt: now,
			reassignedFrom: null,
			firstOpenedAt: null,
			lastOpenedAt: null
		}
	],
	[
		'study_reviews',
		tables.studyReviews,
		shared.studyReviewSchema,
		{
			studyId: '2026-12-zoom-quality',
			slot: 'R01',
			itemId,
			userId: 'user-1',
			semanticFaithful: 4,
			semanticComplete: 3,
			conceptFaithful: 5,
			conceptComplete: 4,
			conceptCount: 'about-right',
			groupingComment: null,
			useful: 4,
			comment: null,
			openedAt: now,
			submittedAt: now
		}
	]
];

describe.each(cases)('the %s schema matches its table', (_name, table, schema, row) => {
	it('describes exactly the table columns', () => {
		expect(Object.keys(schema.shape).sort()).toEqual(Object.keys(getTableColumns(table)).sort());
	});

	it('agrees on which columns are nullable', () => {
		for (const [name, column] of Object.entries(getTableColumns(table))) {
			expect(schema.shape[name].safeParse(null).success, name).toBe(!column.notNull);
		}
	});

	it('accepts the same rows as the table', () => {
		expect(schema.safeParse(row).success).toBe(true);
		expect(createSelectSchema(table).safeParse(row).success).toBe(true);
	});
});

describe('study lists', () => {
	it('names the same values in the tables and the shared schemas', () => {
		expect([...shared.STUDY_ITEM_KINDS]).toEqual([...tables.STUDY_ITEM_KINDS]);
		expect([...shared.STUDY_TIERS]).toEqual([...tables.STUDY_TIERS]);
		expect([...shared.STUDY_EXPERIENCE]).toEqual([...tables.STUDY_EXPERIENCE]);
		expect([...shared.CONCEPT_COUNT_ANSWERS]).toEqual([...tables.CONCEPT_COUNT_ANSWERS]);
	});

	it('refuses ratings outside 1 to 5 in the shared review schema, as the table check does', () => {
		const review = cases[3][3];
		for (const bad of [0, 6, 2.5]) {
			expect(shared.studyReviewSchema.safeParse({ ...review, useful: bad }).success).toBe(false);
		}
	});
});
