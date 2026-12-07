// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import type { Manifest } from '#lib/schemas/study.js';
import type { ReviewerAccount, StudyAdminRepository } from '#lib/server/repositories/study.js';

// An in-memory stand-in for the study repository, for unit tests. It keeps one
// imported manifest per study, each slot's account and the number of answers.
export function fakeStudyAdminRepository(reviewers: ReviewerAccount[] = []) {
	const studies = new Map<string, Manifest>();
	const accounts = new Map<string, string | null>();
	const reviews = new Map<string, number>();
	const key = (studyId: string, slot: string) => `${studyId}/${slot}`;

	const repository: StudyAdminRepository = {
		async hasReviews(studyId) {
			return [...reviews.entries()].some(([k, n]) => k.startsWith(`${studyId}/`) && n > 0);
		},
		async replaceStudy(manifest) {
			const kept = new Map(
				manifest.lists.map((list) => [list.slot, accounts.get(key(manifest.studyId, list.slot))])
			);
			for (const k of [...accounts.keys()]) {
				if (k.startsWith(`${manifest.studyId}/`)) accounts.delete(k);
			}
			for (const list of manifest.lists) {
				accounts.set(key(manifest.studyId, list.slot), kept.get(list.slot) ?? null);
			}
			studies.set(manifest.studyId, manifest);
		},
		async summaries() {
			return [...studies.values()].map((manifest) => ({
				studyId: manifest.studyId,
				items: manifest.items.filter((item) => item.kind === 'main').length,
				controls: manifest.items.filter((item) => !['main', 'warm-up'].includes(item.kind)).length,
				slots: manifest.lists.length,
				mapped: manifest.lists.filter((list) => accounts.get(key(manifest.studyId, list.slot)))
					.length,
				reviews: 0
			}));
		},
		async slots(studyId) {
			const manifest = studies.get(studyId);
			return (manifest?.lists ?? []).map((list) => {
				const userId = accounts.get(key(studyId, list.slot)) ?? null;
				const account = reviewers.find((r) => r.id === userId);
				return {
					slot: list.slot,
					userId,
					userName: account?.name ?? null,
					userEmail: account?.email ?? null,
					items: list.items.length,
					reviews: reviews.get(key(studyId, list.slot)) ?? 0
				};
			});
		},
		async slotExists(studyId, slot) {
			return accounts.has(key(studyId, slot));
		},
		async slotHasReviews(studyId, slot) {
			return (reviews.get(key(studyId, slot)) ?? 0) > 0;
		},
		async slotOfUser(studyId, userId) {
			for (const [k, v] of accounts) {
				if (v === userId && k.startsWith(`${studyId}/`)) return k.slice(studyId.length + 1);
			}
			return undefined;
		},
		async reviewerAccounts() {
			return reviewers;
		},
		async mapSlot(studyId, slot, userId) {
			accounts.set(key(studyId, slot), userId);
		},
		// Progress, reassignment and export are tested on their pure parts
		// (study-progress.test.ts) and end to end; these stand-ins are enough here.
		async slotStates(studyId) {
			return (studies.get(studyId)?.lists ?? []).map((list) => ({
				slot: list.slot,
				consentedAt: null,
				experienceAskedAt: null,
				finishedAt: null,
				createdAt: new Date(0)
			}));
		},
		async listRows() {
			return [];
		},
		async moveAssignments() {},
		async items() {
			return [];
		},
		async item() {
			return undefined;
		},
		async exportRows() {
			return [];
		},
		async participantsExport() {
			return [];
		}
	};

	return {
		repository,
		studies,
		accounts,
		answer: (studyId: string, slot: string) =>
			reviews.set(key(studyId, slot), (reviews.get(key(studyId, slot)) ?? 0) + 1)
	};
}
