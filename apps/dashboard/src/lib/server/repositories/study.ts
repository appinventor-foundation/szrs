// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { and, asc, count, eq, isNotNull, max } from 'drizzle-orm';
import type { Manifest, ManifestItem, StudyItem } from '#lib/schemas/study.js';
import { isReviewer } from '#lib/server/auth/roles.js';
import type { Database } from '#lib/server/db/client.js';
import type { ListRow, Move, SlotState } from '#lib/server/services/study-progress.js';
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

// One answer with what the analysis needs about its item and slot. The
// reviewer is the slot, never a name or email.
export interface ExportRow {
	studyId: string;
	slot: string;
	experience: string | null;
	itemId: string;
	kind: string;
	programId: string;
	tier: string;
	seen: boolean;
	modelId: string;
	reassignedFrom: string | null;
	semanticFaithful: number;
	semanticComplete: number;
	conceptFaithful: number;
	conceptComplete: number;
	conceptCount: string;
	groupingComment: string | null;
	useful: number;
	comment: string | null;
	openedAt: Date;
	submittedAt: Date;
}

export interface ParticipantExport {
	slot: string;
	experience: string | null;
	consentedAt: Date | null;
	finishedAt: Date | null;
	closingComment: string | null;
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
	slotStates(studyId: string): Promise<SlotState[]>;
	listRows(studyId: string): Promise<ListRow[]>;
	// Moves unanswered items between slots, each to the end of its new list,
	// in one transaction. The database refuses to move an answered item.
	moveAssignments(studyId: string, moves: Move[]): Promise<void>;
	items(studyId: string): Promise<StudyItem[]>;
	item(itemId: string): Promise<StudyItem | undefined>;
	exportRows(studyId: string): Promise<ExportRow[]>;
	participantsExport(studyId: string): Promise<ParticipantExport[]>;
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
		},

		async slotStates(studyId) {
			return db
				.select({
					slot: studyParticipants.slot,
					consentedAt: studyParticipants.consentedAt,
					experienceAskedAt: studyParticipants.experienceAskedAt,
					finishedAt: studyParticipants.finishedAt,
					createdAt: studyParticipants.createdAt
				})
				.from(studyParticipants)
				.where(eq(studyParticipants.studyId, studyId))
				.orderBy(asc(studyParticipants.slot));
		},

		async listRows(studyId) {
			const rows = await db
				.select({
					slot: studyAssignments.slot,
					itemId: studyAssignments.itemId,
					programId: studyItems.programId,
					tier: studyItems.tier,
					kind: studyItems.kind,
					position: studyAssignments.position,
					lastOpenedAt: studyAssignments.lastOpenedAt,
					submittedAt: studyReviews.submittedAt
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
				.where(eq(studyAssignments.studyId, studyId))
				.orderBy(asc(studyAssignments.slot), asc(studyAssignments.position));
			return rows.map((row) => ({ ...row, answered: row.submittedAt !== null }));
		},

		async moveAssignments(studyId, moves) {
			await db.transaction(async (tx) => {
				for (const move of moves) {
					const [last] = await tx
						.select({ position: max(studyAssignments.position) })
						.from(studyAssignments)
						.where(and(eq(studyAssignments.studyId, studyId), eq(studyAssignments.slot, move.to)));
					await tx
						.delete(studyAssignments)
						.where(
							and(
								eq(studyAssignments.studyId, studyId),
								eq(studyAssignments.slot, move.from),
								eq(studyAssignments.itemId, move.itemId)
							)
						);
					await tx.insert(studyAssignments).values({
						studyId,
						slot: move.to,
						itemId: move.itemId,
						position: (last?.position ?? 0) + 1,
						reassignedFrom: move.from
					});
				}
			});
		},

		async items(studyId) {
			return db
				.select()
				.from(studyItems)
				.where(eq(studyItems.studyId, studyId))
				.orderBy(asc(studyItems.kind), asc(studyItems.programId));
		},

		async item(itemId) {
			const [row] = await db.select().from(studyItems).where(eq(studyItems.id, itemId));
			return row;
		},

		async exportRows(studyId) {
			return db
				.select({
					studyId: studyReviews.studyId,
					slot: studyReviews.slot,
					experience: studyParticipants.experience,
					itemId: studyReviews.itemId,
					kind: studyItems.kind,
					programId: studyItems.programId,
					tier: studyItems.tier,
					seen: studyItems.seen,
					modelId: studyItems.modelId,
					reassignedFrom: studyAssignments.reassignedFrom,
					semanticFaithful: studyReviews.semanticFaithful,
					semanticComplete: studyReviews.semanticComplete,
					conceptFaithful: studyReviews.conceptFaithful,
					conceptComplete: studyReviews.conceptComplete,
					conceptCount: studyReviews.conceptCount,
					groupingComment: studyReviews.groupingComment,
					useful: studyReviews.useful,
					comment: studyReviews.comment,
					openedAt: studyReviews.openedAt,
					submittedAt: studyReviews.submittedAt
				})
				.from(studyReviews)
				.innerJoin(studyItems, eq(studyItems.id, studyReviews.itemId))
				.innerJoin(
					studyAssignments,
					and(
						eq(studyAssignments.studyId, studyReviews.studyId),
						eq(studyAssignments.slot, studyReviews.slot),
						eq(studyAssignments.itemId, studyReviews.itemId)
					)
				)
				.innerJoin(
					studyParticipants,
					and(
						eq(studyParticipants.studyId, studyReviews.studyId),
						eq(studyParticipants.slot, studyReviews.slot)
					)
				)
				.where(eq(studyReviews.studyId, studyId))
				.orderBy(asc(studyReviews.slot), asc(studyAssignments.position));
		},

		async participantsExport(studyId) {
			return db
				.select({
					slot: studyParticipants.slot,
					experience: studyParticipants.experience,
					consentedAt: studyParticipants.consentedAt,
					finishedAt: studyParticipants.finishedAt,
					closingComment: studyParticipants.closingComment
				})
				.from(studyParticipants)
				.where(eq(studyParticipants.studyId, studyId))
				.orderBy(asc(studyParticipants.slot));
		}
	};
}
