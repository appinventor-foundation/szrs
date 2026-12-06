// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { sql } from 'drizzle-orm';
import {
	boolean,
	check,
	foreignKey,
	integer,
	pgTable,
	primaryKey,
	smallint,
	text,
	timestamp,
	unique,
	uuid
} from 'drizzle-orm/pg-core';
import { user } from './auth';

// The human study's rating page (planning_documents/rating_page_v1.md, from
// the protocol in human_study_v1.md). Every table carries `study_id`, so a
// second study can use the same tables. schemas/study.ts mirrors these lists
// (this file cannot import it: drizzle-kit reads the schema without alias
// support); study.test.ts checks.

// What an item is. Only `main` items count in the study's main estimate; the
// warm-up is not scored and the other three are the controls.
export const STUDY_ITEM_KINDS = [
	'main',
	'warm-up',
	'known-bad',
	'reference',
	'seeded-colour'
] as const;
export const STUDY_TIERS = ['S', 'M', 'L', 'XL'] as const;
export const STUDY_EXPERIENCE = ['under-1-year', '1-to-3-years', 'over-3-years'] as const;
export const CONCEPT_COUNT_ANSWERS = ['too-few', 'about-right', 'too-many'] as const;

// One program with one stored zoom of it. The model and kind are for admins
// and the export only: no reviewer page ever shows them, and the pictures are
// served by item id, never by these paths (relative to EVALS_DIR), whose file
// names contain the model.
export const studyItems = pgTable(
	'study_items',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		studyId: text('study_id').notNull(),
		kind: text('kind', { enum: STUDY_ITEM_KINDS }).notNull(),
		programId: text('program_id').notNull(),
		tier: text('tier', { enum: STUDY_TIERS }).notNull(),
		// The program was in the corpus the prompts were tuned on (protocol 4.1).
		seen: boolean('seen').notNull(),
		modelId: text('model_id').notNull(),
		detailPicture: text('detail_picture').notNull(),
		semanticPicture: text('semantic_picture').notNull(),
		conceptPicture: text('concept_picture').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [unique('study_items_one_per_zoom').on(table.studyId, table.programId, table.modelId)]
);

// A reviewer slot (R01, R02, ...) of a study, as the imported lists name them,
// and the account an admin mapped to it. The slot is what the export shows,
// never a name or email.
export const studyParticipants = pgTable(
	'study_participants',
	{
		studyId: text('study_id').notNull(),
		slot: text('slot').notNull(),
		userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
		consentedAt: timestamp('consented_at', { withTimezone: true }),
		experience: text('experience', { enum: STUDY_EXPERIENCE }),
		// Set when the reviewer has answered the experience question, even with no answer.
		experienceAskedAt: timestamp('experience_asked_at', { withTimezone: true }),
		finishedAt: timestamp('finished_at', { withTimezone: true }),
		closingComment: text('closing_comment'),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		primaryKey({ columns: [table.studyId, table.slot] }),
		unique('study_participants_one_slot_per_user').on(table.studyId, table.userId)
	]
);

// One item in a slot's list, at its position (the warm-up is position 0).
// Reassignment moves an unanswered item to another slot and records where it
// came from.
export const studyAssignments = pgTable(
	'study_assignments',
	{
		studyId: text('study_id').notNull(),
		slot: text('slot').notNull(),
		itemId: uuid('item_id')
			.notNull()
			.references(() => studyItems.id, { onDelete: 'cascade' }),
		position: integer('position').notNull(),
		assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
		reassignedFrom: text('reassigned_from'),
		firstOpenedAt: timestamp('first_opened_at', { withTimezone: true }),
		lastOpenedAt: timestamp('last_opened_at', { withTimezone: true })
	},
	(table) => [
		primaryKey({ columns: [table.studyId, table.slot, table.itemId] }),
		unique('study_assignments_one_item_per_position').on(table.studyId, table.slot, table.position),
		foreignKey({
			name: 'study_assignments_participant_fk',
			columns: [table.studyId, table.slot],
			foreignColumns: [studyParticipants.studyId, studyParticipants.slot]
		}).onDelete('cascade'),
		check('study_assignments_position_not_negative', sql`${table.position} >= 0`)
	]
);

// A submitted answer (protocol 5.5). One per slot and item, never changed
// after submit. `openedAt` is the item's last opening before submit, so the
// time spent is submittedAt - openedAt.
export const studyReviews = pgTable(
	'study_reviews',
	{
		studyId: text('study_id').notNull(),
		slot: text('slot').notNull(),
		itemId: uuid('item_id')
			.notNull()
			.references(() => studyItems.id, { onDelete: 'cascade' }),
		// Who answered, kept for the record; the export uses the slot.
		userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
		semanticFaithful: smallint('semantic_faithful').notNull(),
		semanticComplete: smallint('semantic_complete').notNull(),
		conceptFaithful: smallint('concept_faithful').notNull(),
		conceptComplete: smallint('concept_complete').notNull(),
		conceptCount: text('concept_count', { enum: CONCEPT_COUNT_ANSWERS }).notNull(),
		groupingComment: text('grouping_comment'),
		useful: smallint('useful').notNull(),
		comment: text('comment'),
		openedAt: timestamp('opened_at', { withTimezone: true }).notNull(),
		submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		primaryKey({ columns: [table.studyId, table.slot, table.itemId] }),
		foreignKey({
			name: 'study_reviews_participant_fk',
			columns: [table.studyId, table.slot],
			foreignColumns: [studyParticipants.studyId, studyParticipants.slot]
		}).onDelete('cascade'),
		// Only an item in the slot's list can be answered, and an answered item
		// cannot be taken off the list (reassignment moves unanswered items only).
		foreignKey({
			name: 'study_reviews_assignment_fk',
			columns: [table.studyId, table.slot, table.itemId],
			foreignColumns: [studyAssignments.studyId, studyAssignments.slot, studyAssignments.itemId]
		}).onDelete('restrict'),
		check(
			'study_reviews_ratings_1_to_5',
			sql`${table.semanticFaithful} BETWEEN 1 AND 5 AND ${table.semanticComplete} BETWEEN 1 AND 5 AND ${table.conceptFaithful} BETWEEN 1 AND 5 AND ${table.conceptComplete} BETWEEN 1 AND 5 AND ${table.useful} BETWEEN 1 AND 5`
		)
	]
);
