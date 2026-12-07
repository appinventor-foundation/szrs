// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import {
	INTERRUPTED_AFTER_SECONDS,
	manifestSchema,
	type Manifest,
	type StudyItem
} from '#lib/schemas/study.js';
import { NotFoundError, RuleViolationError } from '#lib/server/errors.js';
import type {
	ExportRow,
	ParticipantExport,
	ReviewerAccount,
	SlotView,
	StudyAdminRepository,
	StudySummary
} from '#lib/server/repositories/study.js';
import { planReassignment, slotProgress, type SlotProgress } from './study-progress.js';

export interface StudyOverview {
	summary: StudySummary;
	slots: (SlotView & SlotProgress & { consented: boolean; finished: boolean })[];
	items: StudyItem[];
}

// One answer as exported: the time spent and whether it was interrupted are
// worked out here, so the analysis does not have to.
export interface ExportedReview extends ExportRow {
	seconds: number;
	interrupted: boolean;
}

export interface StudyExport {
	studyId: string;
	exportedAt: Date;
	reviews: ExportedReview[];
	participants: ParticipantExport[];
}

export interface StudyAdminService {
	// Reads, checks and imports a manifest (planning_documents/rating_page_v1.md,
	// section 4). Throws RuleViolationError with a message for the admin.
	importManifest(text: string): Promise<StudySummary>;
	overview(): Promise<{ studies: StudyOverview[]; reviewers: ReviewerAccount[] }>;
	mapSlot(studyId: string, slot: string, userId: string | null): Promise<void>;
	// Moves the unanswered items of a list idle for a week to other reviewers
	// (protocol 5.1). Returns how many moved and how many no one could take.
	reassign(studyId: string, slot: string): Promise<{ moved: number; kept: number }>;
	exportStudy(studyId: string): Promise<StudyExport>;
	item(itemId: string): Promise<StudyItem>;
}

// How many problems to name in one message: enough to fix several at once.
const SHOWN = 5;

function refuse(problems: string[]): never {
	const shown = problems.slice(0, SHOWN).join('; ');
	const more = problems.length > SHOWN ? ` (and ${problems.length - SHOWN} more)` : '';
	throw new RuleViolationError(`The manifest was not imported: ${shown}${more}.`);
}

function parseManifest(text: string): Manifest {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		refuse(['it is not valid JSON']);
	}
	const parsed = manifestSchema.safeParse(json);
	if (!parsed.success) {
		refuse(
			parsed.error.issues.map((issue) => `${issue.path.join('.') || 'the file'}: ${issue.message}`)
		);
	}
	return parsed.data;
}

// The rules a manifest's items and lists must follow, beyond their shape.
export function manifestProblems(manifest: Manifest): string[] {
	const problems: string[] = [];
	const kindOf = new Map<string, string>();
	const zooms = new Set<string>();
	for (const item of manifest.items) {
		if (kindOf.has(item.key)) problems.push(`item ${item.key} appears twice`);
		kindOf.set(item.key, item.kind);
		const zoom = `${item.programId}/${item.modelId}`;
		if (zooms.has(zoom)) problems.push(`the zoom ${zoom} appears twice`);
		zooms.add(zoom);
	}

	const slots = new Set<string>();
	const listed = new Set<string>();
	for (const list of manifest.lists) {
		if (slots.has(list.slot)) problems.push(`slot ${list.slot} has two lists`);
		slots.add(list.slot);
		const seen = new Set<string>();
		list.items.forEach((key, position) => {
			if (!kindOf.has(key)) problems.push(`slot ${list.slot} lists an unknown item ${key}`);
			if (seen.has(key)) problems.push(`slot ${list.slot} lists ${key} twice`);
			seen.add(key);
			listed.add(key);
			const isWarmUp = kindOf.get(key) === 'warm-up';
			if (position === 0 && kindOf.has(key) && !isWarmUp) {
				problems.push(`slot ${list.slot} does not start with the warm-up`);
			}
			if (position > 0 && isWarmUp) {
				problems.push(`slot ${list.slot} has a warm-up after the start`);
			}
		});
	}
	for (const key of kindOf.keys()) {
		if (!listed.has(key)) problems.push(`item ${key} is in no list`);
	}
	return problems;
}

export function createStudyAdminService(
	repository: StudyAdminRepository,
	pictureExists: (path: string) => Promise<boolean>,
	now: () => Date = () => new Date()
): StudyAdminService {
	return {
		async importManifest(text) {
			const manifest = parseManifest(text);
			const problems = manifestProblems(manifest);
			if (problems.length > 0) refuse(problems);

			const paths = [
				...new Set(
					manifest.items.flatMap((item) => [
						item.pictures.detail,
						item.pictures.semantic,
						item.pictures.concept
					])
				)
			];
			const missing: string[] = [];
			for (const path of paths) if (!(await pictureExists(path))) missing.push(path);
			if (missing.length > 0) refuse(missing.map((path) => `the picture ${path} is missing`));

			if (await repository.hasReviews(manifest.studyId)) {
				throw new RuleViolationError(
					`Study ${manifest.studyId} already has answers, so it cannot be imported again.`
				);
			}
			await repository.replaceStudy(manifest);
			const summary = (await repository.summaries()).find((s) => s.studyId === manifest.studyId);
			if (!summary) throw new Error(`Study ${manifest.studyId} could not be read back`);
			return summary;
		},

		async overview() {
			const summaries = await repository.summaries();
			const studies = await Promise.all(
				summaries.map(async (summary) => {
					const [slots, states, rows, items] = await Promise.all([
						repository.slots(summary.studyId),
						repository.slotStates(summary.studyId),
						repository.listRows(summary.studyId),
						repository.items(summary.studyId)
					]);
					const at = now();
					return {
						summary,
						items,
						slots: slots.map((slot) => {
							const state = states.find((s) => s.slot === slot.slot)!;
							return {
								...slot,
								...slotProgress(rows, state, at),
								consented: state.consentedAt !== null,
								finished: state.finishedAt !== null
							};
						})
					};
				})
			);
			return { studies, reviewers: await repository.reviewerAccounts() };
		},

		async mapSlot(studyId, slot, userId) {
			if (!(await repository.slotExists(studyId, slot))) {
				throw new RuleViolationError(`Study ${studyId} has no slot ${slot}.`);
			}
			if (await repository.slotHasReviews(studyId, slot)) {
				throw new RuleViolationError(
					`Slot ${slot} already has answers, so its account cannot change.`
				);
			}
			if (userId !== null) {
				const reviewers = await repository.reviewerAccounts();
				if (!reviewers.some((account) => account.id === userId)) {
					throw new RuleViolationError('Only an active reviewer account can be given a slot.');
				}
				const current = await repository.slotOfUser(studyId, userId);
				if (current !== undefined && current !== slot) {
					throw new RuleViolationError(`That reviewer already has slot ${current}.`);
				}
			}
			await repository.mapSlot(studyId, slot, userId);
		},

		async reassign(studyId, slot) {
			const [states, rows] = await Promise.all([
				repository.slotStates(studyId),
				repository.listRows(studyId)
			]);
			const state = states.find((s) => s.slot === slot);
			if (!state) throw new RuleViolationError(`Study ${studyId} has no slot ${slot}.`);
			const at = now();
			if (!slotProgress(rows, state, at).canReassign) {
				throw new RuleViolationError(
					`Slot ${slot} has nothing to reassign: it is not idle for a week, or has no unanswered items.`
				);
			}
			const plan = planReassignment(rows, states, slot, at);
			if (plan.moves.length > 0) await repository.moveAssignments(studyId, plan.moves);
			return { moved: plan.moves.length, kept: plan.kept.length };
		},

		async exportStudy(studyId) {
			const [rows, participants] = await Promise.all([
				repository.exportRows(studyId),
				repository.participantsExport(studyId)
			]);
			const reviews = rows.map((row) => {
				const seconds = Math.round((row.submittedAt.getTime() - row.openedAt.getTime()) / 1000);
				return { ...row, seconds, interrupted: seconds > INTERRUPTED_AFTER_SECONDS };
			});
			return { studyId, exportedAt: now(), reviews, participants };
		},

		async item(itemId) {
			const found = await repository.item(itemId);
			if (!found) throw new NotFoundError('Study item', itemId);
			return found;
		}
	};
}
