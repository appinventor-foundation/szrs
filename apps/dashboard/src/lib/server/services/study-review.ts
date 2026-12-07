// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { NotFoundError } from '#lib/server/errors.js';
import type {
	Answers,
	Experience,
	ListEntry,
	Participant,
	PictureLevel,
	StudyReviewRepository
} from '#lib/server/repositories/study-review.js';

// Where a reviewer is in the study (planning_documents/rating_page_v1.md,
// section 5): consent, the experience question, the next unanswered item (the
// warm-up is the first), the closing comment, then done.
export type StudyStep =
	| { kind: 'none' }
	| { kind: 'consent' }
	| { kind: 'experience' }
	| { kind: 'item'; position: number }
	| { kind: 'closing' }
	| { kind: 'done' };

// What an item page shows. Nothing here names the model, the prompt or the
// kind of item beyond "practice": the pictures are fetched by item id.
export interface ItemView {
	position: number;
	itemId: string;
	warmUp: boolean;
	// "Item 3 of 9" counts the scored items only, not the warm-up.
	number: number;
	total: number;
}

export type SubmitResult = 'saved' | 'not-next';

export interface StudyReviewService {
	step(userId: string): Promise<StudyStep>;
	consent(userId: string): Promise<void>;
	setExperience(userId: string, experience: Experience | null): Promise<void>;
	finish(userId: string, comment: string | null): Promise<void>;
	// The item page, if `position` is the reviewer's next unanswered item; it
	// records the opening (time per item). Undefined otherwise: answered items
	// cannot be reopened and later ones wait their turn.
	openItem(userId: string, position: number): Promise<ItemView | undefined>;
	submit(userId: string, position: number, answers: Answers): Promise<SubmitResult>;
	// The picture file (relative to EVALS_DIR) of one level of an item, for a
	// reviewer whose list has it or for an admin.
	picturePath(
		viewer: { id: string; isAdmin: boolean },
		itemId: string,
		level: PictureLevel
	): Promise<string>;
}

const nextOf = (list: ListEntry[]) => list.find((entry) => !entry.answered);

export function createStudyReviewService(
	repository: StudyReviewRepository,
	now: () => Date = () => new Date()
): StudyReviewService {
	async function participant(userId: string): Promise<Participant> {
		const found = await repository.participantOf(userId);
		if (!found) throw new NotFoundError('Study place for', userId);
		return found;
	}

	async function next(userId: string) {
		const who = await participant(userId);
		const list = await repository.list(who.studyId, who.slot);
		return { who, list, entry: nextOf(list) };
	}

	return {
		async step(userId) {
			const who = await repository.participantOf(userId);
			if (!who) return { kind: 'none' };
			if (!who.consentedAt) return { kind: 'consent' };
			if (!who.experienceAskedAt) return { kind: 'experience' };
			const entry = nextOf(await repository.list(who.studyId, who.slot));
			if (entry) return { kind: 'item', position: entry.position };
			return who.finishedAt ? { kind: 'done' } : { kind: 'closing' };
		},

		async consent(userId) {
			const who = await participant(userId);
			await repository.consent(who.studyId, who.slot, now());
		},

		async setExperience(userId, experience) {
			const who = await participant(userId);
			await repository.setExperience(who.studyId, who.slot, experience, now());
		},

		async finish(userId, comment) {
			const { who, entry } = await next(userId);
			if (entry || who.finishedAt) return;
			await repository.finish(who.studyId, who.slot, comment, now());
		},

		async openItem(userId, position) {
			const who = await repository.participantOf(userId);
			if (!who?.consentedAt || !who.experienceAskedAt) return undefined;
			const list = await repository.list(who.studyId, who.slot);
			const entry = nextOf(list);
			if (!entry || entry.position !== position) return undefined;

			await repository.markOpened(who.studyId, who.slot, entry.itemId, now());
			const scored = list.filter((item) => !item.warmUp);
			return {
				position,
				itemId: entry.itemId,
				warmUp: entry.warmUp,
				number: entry.warmUp ? 0 : scored.findIndex((item) => item.itemId === entry.itemId) + 1,
				total: scored.length
			};
		},

		async submit(userId, position, answers) {
			const { who, entry } = await next(userId);
			if (!entry || entry.position !== position) return 'not-next';
			// Opened before submit, normally; a submit without an opening counts from now.
			const openedAt = entry.lastOpenedAt ?? now();
			const saved = await repository.saveReview(
				who.studyId,
				who.slot,
				entry.itemId,
				userId,
				answers,
				openedAt
			);
			return saved ? 'saved' : 'not-next';
		},

		async picturePath(viewer, itemId, level) {
			const item = await repository.item(itemId);
			if (!item) throw new NotFoundError('Study item', itemId);
			if (!viewer.isAdmin && !(await repository.isAssignedTo(viewer.id, itemId))) {
				throw new NotFoundError('Study item', itemId);
			}
			return {
				detail: item.detailPicture,
				semantic: item.semanticPicture,
				concept: item.conceptPicture
			}[level];
		}
	};
}
