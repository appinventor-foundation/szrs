// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import type { STUDY_EXPERIENCE, StudyItem } from '#lib/schemas/study.js';
import type { Database } from '#lib/server/db/client.js';
import {
	studyAssignments,
	studyItems,
	studyParticipants,
	studyReviews
} from '#lib/server/db/schema/index.js';

export type Experience = (typeof STUDY_EXPERIENCE)[number];
export type PictureLevel = 'detail' | 'semantic' | 'concept';

export interface Participant {
	studyId: string;
	slot: string;
	consentedAt: Date | null;
	experienceAskedAt: Date | null;
	finishedAt: Date | null;
}

export interface ListEntry {
	position: number;
	itemId: string;
	warmUp: boolean;
	answered: boolean;
	lastOpenedAt: Date | null;
}

export interface Answers {
	semanticFaithful: number;
	semanticComplete: number;
	conceptFaithful: number;
	conceptComplete: number;
	conceptCount: 'too-few' | 'about-right' | 'too-many';
	groupingComment: string | null;
	useful: number;
	comment: string | null;
}

export interface StudyReviewRepository {
	// The slot the account was given; the latest one if it has several studies.
	participantOf(userId: string): Promise<Participant | undefined>;
	consent(studyId: string, slot: string, at: Date): Promise<void>;
	setExperience(
		studyId: string,
		slot: string,
		experience: Experience | null,
		at: Date
	): Promise<void>;
	finish(studyId: string, slot: string, comment: string | null, at: Date): Promise<void>;
	// The slot's list in order, with what has been answered.
	list(studyId: string, slot: string): Promise<ListEntry[]>;
	markOpened(studyId: string, slot: string, itemId: string, at: Date): Promise<void>;
	// Saves an answer; false if the item was already answered (a repeated submit).
	saveReview(
		studyId: string,
		slot: string,
		itemId: string,
		userId: string,
		answers: Answers,
		openedAt: Date
	): Promise<boolean>;
	item(itemId: string): Promise<StudyItem | undefined>;
	// Whether the account's slot (in any study) lists the item.
	isAssignedTo(userId: string, itemId: string): Promise<boolean>;
}

const slotIs = (studyId: string, slot: string) =>
	and(eq(studyParticipants.studyId, studyId), eq(studyParticipants.slot, slot));

export function createStudyReviewRepository(db: Database): StudyReviewRepository {
	return {
		async participantOf(userId) {
			const [row] = await db
				.select({
					studyId: studyParticipants.studyId,
					slot: studyParticipants.slot,
					consentedAt: studyParticipants.consentedAt,
					experienceAskedAt: studyParticipants.experienceAskedAt,
					finishedAt: studyParticipants.finishedAt
				})
				.from(studyParticipants)
				.where(eq(studyParticipants.userId, userId))
				.orderBy(desc(studyParticipants.createdAt))
				.limit(1);
			return row;
		},

		async consent(studyId, slot, at) {
			// The first consent counts; consenting again changes nothing.
			await db
				.update(studyParticipants)
				.set({ consentedAt: at })
				.where(and(slotIs(studyId, slot), isNull(studyParticipants.consentedAt)));
		},

		async setExperience(studyId, slot, experience, at) {
			await db
				.update(studyParticipants)
				.set({ experience, experienceAskedAt: at })
				.where(slotIs(studyId, slot));
		},

		async finish(studyId, slot, comment, at) {
			await db
				.update(studyParticipants)
				.set({ closingComment: comment, finishedAt: at })
				.where(slotIs(studyId, slot));
		},

		async list(studyId, slot) {
			const rows = await db
				.select({
					position: studyAssignments.position,
					itemId: studyAssignments.itemId,
					kind: studyItems.kind,
					lastOpenedAt: studyAssignments.lastOpenedAt,
					reviewed: studyReviews.itemId
				})
				.from(studyAssignments)
				.innerJoin(studyItems, eq(studyItems.id, studyAssignments.itemId))
				.leftJoin(
					studyReviews,
					and(
						eq(studyReviews.studyId, studyAssignments.studyId),
						eq(studyReviews.slot, studyAssignments.slot),
						eq(studyReviews.itemId, studyAssignments.itemId)
					)
				)
				.where(and(eq(studyAssignments.studyId, studyId), eq(studyAssignments.slot, slot)))
				.orderBy(asc(studyAssignments.position));
			return rows.map((row) => ({
				position: row.position,
				itemId: row.itemId,
				warmUp: row.kind === 'warm-up',
				answered: row.reviewed !== null,
				lastOpenedAt: row.lastOpenedAt
			}));
		},

		async markOpened(studyId, slot, itemId, at) {
			await db
				.update(studyAssignments)
				.set({
					// A bare Date has no type for Postgres inside raw SQL, hence the cast.
					firstOpenedAt: sql`coalesce(${studyAssignments.firstOpenedAt}, ${at.toISOString()}::timestamptz)`,
					lastOpenedAt: at
				})
				.where(
					and(
						eq(studyAssignments.studyId, studyId),
						eq(studyAssignments.slot, slot),
						eq(studyAssignments.itemId, itemId)
					)
				);
		},

		async saveReview(studyId, slot, itemId, userId, answers, openedAt) {
			const inserted = await db
				.insert(studyReviews)
				.values({ studyId, slot, itemId, userId, ...answers, openedAt })
				.onConflictDoNothing()
				.returning({ itemId: studyReviews.itemId });
			return inserted.length > 0;
		},

		async item(itemId) {
			const [row] = await db.select().from(studyItems).where(eq(studyItems.id, itemId));
			return row;
		},

		async isAssignedTo(userId, itemId) {
			const [row] = await db
				.select({ itemId: studyAssignments.itemId })
				.from(studyAssignments)
				.innerJoin(
					studyParticipants,
					and(
						eq(studyParticipants.studyId, studyAssignments.studyId),
						eq(studyParticipants.slot, studyAssignments.slot)
					)
				)
				.where(and(eq(studyParticipants.userId, userId), eq(studyAssignments.itemId, itemId)))
				.limit(1);
			return row !== undefined;
		}
	};
}
