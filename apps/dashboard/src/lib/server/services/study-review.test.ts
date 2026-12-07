// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { describe, expect, it } from 'vitest';
import type { StudyItem } from '#lib/schemas/study.js';
import { NotFoundError } from '#lib/server/errors.js';
import type {
	Answers,
	Participant,
	StudyReviewRepository
} from '#lib/server/repositories/study-review.js';
import { createStudyReviewService } from './study-review.js';

const answers: Answers = {
	semanticFaithful: 4,
	semanticComplete: 3,
	conceptFaithful: 5,
	conceptComplete: 4,
	conceptCount: 'about-right',
	groupingComment: null,
	useful: 4,
	comment: 'fine'
};

const item = (id: string, kind: StudyItem['kind']): StudyItem => ({
	id,
	studyId: 's',
	kind,
	programId: id,
	tier: 'S',
	seen: true,
	modelId: 'model-x',
	detailPicture: `study/${id}__detail.png`,
	semanticPicture: `study/${id}__model-x__semantic.png`,
	conceptPicture: `study/${id}__model-x__concept.png`,
	createdAt: new Date(0)
});

// One study, slot R01 given to "rita", list: warm-up, a, b.
function setup() {
	let clock = 1_000;
	const items = [item('warm', 'warm-up'), item('a', 'main'), item('b', 'known-bad')];
	const opened = new Map<string, Date>();
	const reviews = new Map<string, Answers & { openedAt: Date }>();
	const who: Participant & { experience?: string | null; comment?: string | null } = {
		studyId: 's',
		slot: 'R01',
		consentedAt: null,
		experienceAskedAt: null,
		finishedAt: null
	};

	const repository: StudyReviewRepository = {
		async participantOf(userId) {
			return userId === 'rita' ? { ...who } : undefined;
		},
		async consent(_s, _slot, at) {
			who.consentedAt ??= at;
		},
		async setExperience(_s, _slot, experience, at) {
			who.experience = experience;
			who.experienceAskedAt = at;
		},
		async finish(_s, _slot, comment, at) {
			who.comment = comment;
			who.finishedAt = at;
		},
		async list() {
			return items.map((entry, position) => ({
				position,
				itemId: entry.id,
				warmUp: entry.kind === 'warm-up',
				answered: reviews.has(entry.id),
				lastOpenedAt: opened.get(entry.id) ?? null
			}));
		},
		async markOpened(_s, _slot, itemId, at) {
			opened.set(itemId, at);
		},
		async saveReview(_s, _slot, itemId, _user, given, openedAt) {
			if (reviews.has(itemId)) return false;
			reviews.set(itemId, { ...given, openedAt });
			return true;
		},
		async item(itemId) {
			return items.find((entry) => entry.id === itemId);
		},
		async isAssignedTo(userId, itemId) {
			return userId === 'rita' && items.some((entry) => entry.id === itemId);
		}
	};

	const service = createStudyReviewService(repository, () => new Date(clock));
	return { service, who, reviews, tick: (ms: number) => (clock += ms) };
}

async function begin(service: ReturnType<typeof setup>['service']) {
	await service.consent('rita');
	await service.setExperience('rita', null);
}

describe('study review service', () => {
	it('takes a reviewer through consent, the experience question, the items and the close', async () => {
		const { service, who } = setup();

		expect(await service.step('nobody')).toEqual({ kind: 'none' });
		expect(await service.step('rita')).toEqual({ kind: 'consent' });
		await service.consent('rita');
		expect(await service.step('rita')).toEqual({ kind: 'experience' });
		await service.setExperience('rita', 'over-3-years');
		expect(who.experience).toBe('over-3-years');
		expect(await service.step('rita')).toEqual({ kind: 'item', position: 0 });

		for (const position of [0, 1, 2]) {
			expect(await service.openItem('rita', position)).toBeDefined();
			expect(await service.submit('rita', position, answers)).toBe('saved');
		}
		expect(await service.step('rita')).toEqual({ kind: 'closing' });

		await service.finish('rita', 'thanks');
		expect(who.comment).toBe('thanks');
		expect(await service.step('rita')).toEqual({ kind: 'done' });
	});

	it('records a blank experience answer as asked', async () => {
		const { service, who } = setup();
		await service.consent('rita');
		await service.setExperience('rita', null);

		expect(who.experienceAskedAt).not.toBeNull();
		expect(await service.step('rita')).toEqual({ kind: 'item', position: 0 });
	});

	it('numbers the scored items and marks the warm-up, naming nothing else', async () => {
		const { service } = setup();
		await begin(service);

		expect(await service.openItem('rita', 0)).toEqual({
			position: 0,
			itemId: 'warm',
			warmUp: true,
			number: 0,
			total: 2
		});
		await service.submit('rita', 0, answers);
		expect(await service.openItem('rita', 1)).toEqual({
			position: 1,
			itemId: 'a',
			warmUp: false,
			number: 1,
			total: 2
		});
	});

	it('opens only the next unanswered item, never an answered or a later one', async () => {
		const { service } = setup();
		expect(await service.openItem('rita', 0)).toBeUndefined();
		await begin(service);

		expect(await service.openItem('rita', 1)).toBeUndefined();
		await service.openItem('rita', 0);
		await service.submit('rita', 0, answers);
		expect(await service.openItem('rita', 0)).toBeUndefined();
		expect(await service.openItem('rita', 2)).toBeUndefined();
		expect(await service.openItem('rita', 1)).toBeDefined();
	});

	it('refuses a submit for any but the next item, and a repeated one', async () => {
		const { service, reviews } = setup();
		await begin(service);

		expect(await service.submit('rita', 1, answers)).toBe('not-next');
		expect(await service.submit('rita', 0, answers)).toBe('saved');
		expect(await service.submit('rita', 0, answers)).toBe('not-next');
		expect(reviews.size).toBe(1);
	});

	it('times an item from its last opening to the submit', async () => {
		const { service, reviews, tick } = setup();
		await begin(service);

		await service.openItem('rita', 0);
		tick(60_000);
		await service.openItem('rita', 0);
		const lastOpened = new Date(1_000 + 60_000);
		tick(30_000);
		await service.submit('rita', 0, answers);

		expect(reviews.get('warm')?.openedAt).toEqual(lastOpened);
	});

	it('does not finish while items are left', async () => {
		const { service, who } = setup();
		await begin(service);

		await service.finish('rita', 'early');
		expect(who.finishedAt).toBeNull();
	});

	it('serves a picture only to a reviewer whose list has it, or to an admin', async () => {
		const { service } = setup();

		expect(await service.picturePath({ id: 'rita', isAdmin: false }, 'a', 'semantic')).toBe(
			'study/a__model-x__semantic.png'
		);
		expect(await service.picturePath({ id: 'boss', isAdmin: true }, 'b', 'detail')).toBe(
			'study/b__detail.png'
		);
		await expect(
			service.picturePath({ id: 'sam', isAdmin: false }, 'a', 'detail')
		).rejects.toBeInstanceOf(NotFoundError);
		await expect(
			service.picturePath({ id: 'boss', isAdmin: true }, 'nope', 'detail')
		).rejects.toBeInstanceOf(NotFoundError);
	});
});
