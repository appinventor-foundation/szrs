// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { z } from 'zod';

// Plain Zod, safe for the browser: nothing here imports the database layer.
// server/db/schema/study.test.ts checks these stay in step with the tables.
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

const rating = z.number().int().min(1).max(5);

export const studyItemSchema = z.object({
	id: z.uuid(),
	studyId: z.string(),
	kind: z.enum(STUDY_ITEM_KINDS),
	programId: z.string(),
	tier: z.enum(STUDY_TIERS),
	seen: z.boolean(),
	modelId: z.string(),
	detailPicture: z.string(),
	semanticPicture: z.string(),
	conceptPicture: z.string(),
	createdAt: z.date()
});

export const studyParticipantSchema = z.object({
	studyId: z.string(),
	slot: z.string(),
	userId: z.string().nullable(),
	consentedAt: z.date().nullable(),
	experience: z.enum(STUDY_EXPERIENCE).nullable(),
	experienceAskedAt: z.date().nullable(),
	finishedAt: z.date().nullable(),
	closingComment: z.string().nullable(),
	createdAt: z.date()
});

export const studyAssignmentSchema = z.object({
	studyId: z.string(),
	slot: z.string(),
	itemId: z.uuid(),
	position: z.number().int().min(0),
	assignedAt: z.date(),
	reassignedFrom: z.string().nullable(),
	firstOpenedAt: z.date().nullable(),
	lastOpenedAt: z.date().nullable()
});

export const studyReviewSchema = z.object({
	studyId: z.string(),
	slot: z.string(),
	itemId: z.uuid(),
	userId: z.string().nullable(),
	semanticFaithful: rating,
	semanticComplete: rating,
	conceptFaithful: rating,
	conceptComplete: rating,
	conceptCount: z.enum(CONCEPT_COUNT_ANSWERS),
	groupingComment: z.string().nullable(),
	useful: rating,
	comment: z.string().nullable(),
	openedAt: z.date(),
	submittedAt: z.date()
});

export type StudyItem = z.infer<typeof studyItemSchema>;
export type StudyParticipant = z.infer<typeof studyParticipantSchema>;
export type StudyAssignment = z.infer<typeof studyAssignmentSchema>;
export type StudyReview = z.infer<typeof studyReviewSchema>;

// ---- The study manifest (made by `pnpm study:assign` in apps/evals) ----

export const STUDY_ID_PATTERN = /^[a-z0-9][a-z0-9-]{2,63}$/;
export const SLOT_PATTERN = /^R\d{2,3}$/;
export const MANIFEST_MAX_BYTES = 2_000_000;

export const studyIdSchema = z
	.string()
	.regex(STUDY_ID_PATTERN, 'A study id is 3 to 64 lowercase letters, digits and hyphens');
export const slotSchema = z.string().regex(SLOT_PATTERN, 'A slot is R followed by 2 or 3 digits');

// A picture inside EVALS_DIR: a relative path to a PNG, with no way out of the folder.
const picturePathSchema = z
	.string()
	.min(5)
	.max(300)
	.refine(
		(path) =>
			path.endsWith('.png') &&
			!path.startsWith('/') &&
			path.split('/').every((part) => part !== '' && !part.startsWith('.') && !/[\\\0]/.test(part)),
		'A picture is a relative path to a .png file inside the results folder'
	);

export const manifestItemSchema = z.object({
	// The manifest's own name for the item, used by its lists (for example "fizzbuzz/claude-haiku-5.5").
	key: z.string().min(1).max(200),
	kind: z.enum(STUDY_ITEM_KINDS),
	programId: z.string().min(1).max(100),
	tier: z.enum(STUDY_TIERS),
	seen: z.boolean(),
	modelId: z.string().min(1).max(100),
	pictures: z.object({
		detail: picturePathSchema,
		semantic: picturePathSchema,
		concept: picturePathSchema
	})
});

export const manifestSchema = z.object({
	studyId: studyIdSchema,
	items: z.array(manifestItemSchema).min(1).max(500),
	lists: z
		.array(z.object({ slot: slotSchema, items: z.array(z.string().min(1)).min(1).max(100) }))
		.min(1)
		.max(100)
});

export type Manifest = z.infer<typeof manifestSchema>;
export type ManifestItem = z.infer<typeof manifestItemSchema>;

// The admin's slot mapping form: an empty account unmaps the slot.
export const mapSlotFormSchema = z.object({
	studyId: studyIdSchema,
	slot: slotSchema,
	userId: z
		.string()
		.trim()
		.transform((value) => (value === '' ? null : value))
});
