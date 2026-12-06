// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { and, asc, count, eq, isNotNull } from 'drizzle-orm';
import type { Manifest, ManifestItem } from '#lib/schemas/study.js';
import { isReviewer } from '#lib/server/auth/roles.js';
import type { Database } from '#lib/server/db/client.js';
import {
	studyAssignments,
	studyItems,
	studyParticipants,
	studyReviews,
	user
} from '#lib/server/db/schema/index.js';

export interface StudySummary {
	studyId: string;
	items: number;
	controls: number;
	slots: number;
	mapped: number;
	reviews: number;
}

export interface SlotView {
	slot: string;
	userId: string | null;
	userName: string | null;
	userEmail: string | null;
	items: number;
	reviews: number;
}

export interface ReviewerAccount {
	id: string;
	name: string;
	email: string;
}

export interface StudyAdminRepository {
	hasReviews(studyId: string): Promise<boolean>;
	// Replaces the study's items, slots and lists with the manifest's, keeping
	// the account mapped to each slot that is still there. Callers check first
	// that the study has no reviews.
	replaceStudy(manifest: Manifest): Promise<void>;
	summaries(): Promise<StudySummary[]>;
	slots(studyId: string): Promise<SlotView[]>;
	slotExists(studyId: string, slot: string): Promise<boolean>;
	slotHasReviews(studyId: string, slot: string): Promise<boolean>;
	slotOfUser(studyId: string, userId: string): Promise<string | undefined>;
	// Accounts with the reviewer role (and not admin) that are not banned.
	reviewerAccounts(): Promise<ReviewerAccount[]>;
	mapSlot(studyId: string, slot: string, userId: string | null): Promise<void>;
}

const itemRow = (studyId: string, item: ManifestItem) => ({
	studyId,
	kind: item.kind,
	programId: item.programId,
	tier: item.tier,
	seen: item.seen,
	modelId: item.modelId,
	detailPicture: item.pictures.detail,
	semanticPicture: item.pictures.semantic,
	conceptPicture: item.pictures.concept
});

export function createStudyAdminRepository(db: Database): StudyAdminRepository {
	return {
		async hasReviews(studyId) {
			const [row] = await db
				.select({ n: count() })
				.from(studyReviews)
				.where(eq(studyReviews.studyId, studyId));
			return (row?.n ?? 0) > 0;
		},

		async replaceStudy(manifest) {
			const { studyId } = manifest;
			await db.transaction(async (tx) => {
				const mapped = await tx
					.select({ slot: studyParticipants.slot, userId: studyParticipants.userId })
					.from(studyParticipants)
					.where(eq(studyParticipants.studyId, studyId));
				const accountOf = new Map(mapped.map((row) => [row.slot, row.userId]));

				// Deleting the slots removes their lists; then the items.
				await tx.delete(studyParticipants).where(eq(studyParticipants.studyId, studyId));
				await tx.delete(studyItems).where(eq(studyItems.studyId, studyId));

				const inserted = await tx
					.insert(studyItems)
					.values(manifest.items.map((item) => itemRow(studyId, item)))
					.returning({
						id: studyItems.id,
						programId: studyItems.programId,
						modelId: studyItems.modelId
					});
				const idOf = new Map(
					manifest.items.map((item) => [
						item.key,
						inserted.find(
							(row) => row.programId === item.programId && row.modelId === item.modelId
						)!.id
					])
				);

				await tx.insert(studyParticipants).values(
					manifest.lists.map((list) => ({
						studyId,
						slot: list.slot,
						userId: accountOf.get(list.slot) ?? null
					}))
				);
				await tx.insert(studyAssignments).values(
					manifest.lists.flatMap((list) =>
						list.items.map((key, position) => ({
							studyId,
							slot: list.slot,
							itemId: idOf.get(key)!,
							position
						}))
					)
				);
			});
		},

		async summaries() {
			const items = await db
				.select({ studyId: studyItems.studyId, kind: studyItems.kind, n: count() })
				.from(studyItems)
				.groupBy(studyItems.studyId, studyItems.kind);
			const slots = await db
				.select({
					studyId: studyParticipants.studyId,
					slots: count(),
					mapped: count(studyParticipants.userId)
				})
				.from(studyParticipants)
				.groupBy(studyParticipants.studyId);
			const reviews = await db
				.select({ studyId: studyReviews.studyId, n: count() })
				.from(studyReviews)
				.groupBy(studyReviews.studyId);

			const ids = [...new Set(items.map((row) => row.studyId))].sort();
			return ids.map((studyId) => {
				const ofStudy = items.filter((row) => row.studyId === studyId);
				const slotRow = slots.find((row) => row.studyId === studyId);
				return {
					studyId,
					items: ofStudy.filter((row) => row.kind === 'main').reduce((a, row) => a + row.n, 0),
					controls: ofStudy
						.filter((row) => row.kind !== 'main' && row.kind !== 'warm-up')
						.reduce((a, row) => a + row.n, 0),
					slots: slotRow?.slots ?? 0,
					mapped: slotRow?.mapped ?? 0,
					reviews: reviews.find((row) => row.studyId === studyId)?.n ?? 0
				};
			});
		},

		async slots(studyId) {
			const rows = await db
				.select({
					slot: studyParticipants.slot,
					userId: studyParticipants.userId,
					userName: user.name,
					userEmail: user.email
				})
				.from(studyParticipants)
				.leftJoin(user, eq(user.id, studyParticipants.userId))
				.where(eq(studyParticipants.studyId, studyId))
				.orderBy(asc(studyParticipants.slot));
			const assigned = await db
				.select({ slot: studyAssignments.slot, n: count() })
				.from(studyAssignments)
				.where(eq(studyAssignments.studyId, studyId))
				.groupBy(studyAssignments.slot);
			const answered = await db
				.select({ slot: studyReviews.slot, n: count() })
				.from(studyReviews)
				.where(eq(studyReviews.studyId, studyId))
				.groupBy(studyReviews.slot);
			return rows.map((row) => ({
				...row,
				items: assigned.find((a) => a.slot === row.slot)?.n ?? 0,
				reviews: answered.find((a) => a.slot === row.slot)?.n ?? 0
			}));
		},

		async slotExists(studyId, slot) {
			const [row] = await db
				.select({ slot: studyParticipants.slot })
				.from(studyParticipants)
				.where(and(eq(studyParticipants.studyId, studyId), eq(studyParticipants.slot, slot)));
			return row !== undefined;
		},

		async slotHasReviews(studyId, slot) {
			const [row] = await db
				.select({ n: count() })
				.from(studyReviews)
				.where(and(eq(studyReviews.studyId, studyId), eq(studyReviews.slot, slot)));
			return (row?.n ?? 0) > 0;
		},

		async slotOfUser(studyId, userId) {
			const [row] = await db
				.select({ slot: studyParticipants.slot })
				.from(studyParticipants)
				.where(
					and(
						eq(studyParticipants.studyId, studyId),
						isNotNull(studyParticipants.userId),
						eq(studyParticipants.userId, userId)
					)
				);
			return row?.slot;
		},

		async reviewerAccounts() {
			const rows = await db
				.select({
					id: user.id,
					name: user.name,
					email: user.email,
					role: user.role,
					banned: user.banned
				})
				.from(user)
				.orderBy(asc(user.email));
			return rows
				.filter((row) => isReviewer(row) && !row.banned)
				.map(({ id, name, email }) => ({ id, name, email }));
		},

		async mapSlot(studyId, slot, userId) {
			await db
				.update(studyParticipants)
				.set({ userId })
				.where(and(eq(studyParticipants.studyId, studyId), eq(studyParticipants.slot, slot)));
		}
	};
}
