// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

/**
 * Makes the human study's manifest: the items (one zoom per program, the warm-up and the
 * controls) and the reviewer lists, for the dashboard's /admin/study import
 * (planning_documents/rating_page_v1.md, section 4). Calls no model: it reads the zoom run, the
 * pictures drawn from it and from the controls, and writes one file. Run from apps/evals:
 *
 *   pnpm study:assign --zooms results/<zoom run>.json \
 *     --pictures results/<zoom pictures>.json,results/2026-12-06-study-controls-pictures.json \
 *     --reviewers 12 --study-id 2026-12-zoom-quality [--seed 1] [--models a,b,c]
 *
 * A zoom counts as shown only if the run is valid and both its levels drew in the pictures; a
 * program whose chosen model's zoom does not, takes the next model's (protocol 4.2). Writes
 * results/<date>-study-manifest.json; an existing file is never overwritten.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { corpus, findProgram, studyCorpus, warmUp } from '../baseline/corpus/index.js';
import type { EvalRecord } from '../baseline/record.js';
import { freshPath } from '../results-path.js';
import {
	buildLists,
	chooseZooms,
	itemKey,
	type ItemKind,
	type Manifest,
	type Pictures,
	type StudyItem
} from './assign.js';
import { CONTROLS } from './controls.js';

const DEFAULT_MODELS = ['deepseek-v4.1-flash-1017', 'gemini-3.5-flash-lite', 'claude-haiku-5.5'];
const STUDY_ID = /^[a-z0-9][a-z0-9-]{2,63}$/;

const here = dirname(fileURLToPath(import.meta.url));
const resultsDir = resolve(here, '..', 'results');

function option(name: string): string | undefined {
	const at = process.argv.indexOf(`--${name}`);
	return at >= 0 ? process.argv[at + 1] : undefined;
}
function usage(message: string): never {
	console.error(
		`${message}\nUsage: pnpm study:assign --zooms <run.json> --pictures <a.json,b.json> --reviewers N --study-id <id> [--seed n] [--models a,b,c]`
	);
	process.exit(2);
}

interface Drawn {
	file?: string;
	error?: string;
}
interface PicturesFile {
	screenshots: string;
	programs: { id: string; detail: Drawn }[];
	items: {
		program: string;
		model: string;
		prompt: string;
		status: string;
		levels?: Record<string, Drawn>;
	}[];
}

const zoomsFile = option('zooms') ?? usage('--zooms is required');
const picturesFiles = (option('pictures') ?? usage('--pictures is required')).split(',');
const reviewers = Number(option('reviewers'));
const studyId = option('study-id') ?? usage('--study-id is required');
const seed = Number(option('seed') ?? 1);
const models = option('models')?.split(',') ?? DEFAULT_MODELS;
if (!Number.isInteger(reviewers) || reviewers < 2)
	usage('--reviewers must be a whole number, 2 or more');
if (!STUDY_ID.test(studyId)) usage('--study-id is 3 to 64 lowercase letters, digits and hyphens');
if (!Number.isInteger(seed)) usage('--seed must be a whole number');

const zooms = (JSON.parse(readFileSync(resolve(zoomsFile), 'utf8')) as { records: EvalRecord[] })
	.records;
const valid = new Set(
	zooms
		.filter((record) => record.prompt.id === 'v3' && record.sample === 1 && record.metrics?.valid)
		.map((record) => itemKey(record.program.id, record.model.id))
);

// Where each zoom's pictures are, relative to results/ (EVALS_DIR), if both levels drew.
const details = new Map<string, string>();
const levels = new Map<string, Omit<Pictures, 'detail'>>();
for (const file of picturesFiles) {
	const shots = JSON.parse(readFileSync(resolve(file), 'utf8')) as PicturesFile;
	for (const program of shots.programs) {
		if (program.detail.file && !program.detail.error) {
			details.set(program.id, `${shots.screenshots}/${program.detail.file}`);
		}
	}
	for (const item of shots.items) {
		const semantic = item.levels?.semantic;
		const concept = item.levels?.concept;
		if (item.prompt !== 'v3' || item.status !== 'ok' || !semantic?.file || !concept?.file) continue;
		if (semantic.error || concept.error) continue;
		levels.set(itemKey(item.program, item.model), {
			semantic: `${shots.screenshots}/${semantic.file}`,
			concept: `${shots.screenshots}/${concept.file}`
		});
	}
}
const picturesOf = (programId: string, modelId: string): Pictures | undefined => {
	const detail = details.get(programId);
	const drawn = levels.get(itemKey(programId, modelId));
	return detail && drawn ? { detail, ...drawn } : undefined;
};

const baselineIds = new Set(corpus.map((program) => program.id));
const toItem = (programId: string, modelId: string, kind: ItemKind): StudyItem => {
	const program = findProgram(programId);
	const pictures = picturesOf(programId, modelId);
	if (!pictures) throw new Error(`No pictures for ${itemKey(programId, modelId)}`);
	return {
		key: itemKey(programId, modelId),
		kind,
		programId,
		tier: program.tier,
		seen: baselineIds.has(programId),
		modelId,
		pictures
	};
};

// The main items: a usable zoom is a valid run whose pictures drew.
const usable = (programId: string, modelId: string) =>
	valid.has(itemKey(programId, modelId)) && picturesOf(programId, modelId) !== undefined;
const { chosen, swaps, dropped } = chooseZooms([...corpus, ...studyCorpus], models, usable, (id) =>
	baselineIds.has(id)
);
const main = chosen.map(({ program, modelId }) => toItem(program.id, modelId, 'main'));

const warmUpModel = models.find((model) => usable(warmUp.id, model));
if (!warmUpModel) usage(`No model's zoom of the warm-up (${warmUp.id}) can be shown`);
const warm = toItem(warmUp.id, warmUpModel, 'warm-up');

// The controls (study/controls.ts), from their own run and pictures.
const controls = CONTROLS.map((choice) => {
	if (!picturesOf(choice.program, choice.model)) {
		usage(
			`No pictures for the control ${itemKey(choice.program, choice.model)}: pass its pictures file`
		);
	}
	return toItem(choice.program, choice.model, choice.kind);
});

let lists;
try {
	lists = buildLists({ main, controls, warmUp: warm, reviewers, reviewsPerItem: 2, seed });
} catch (error) {
	usage(String(error instanceof Error ? error.message : error));
}

const manifest: Manifest = {
	studyId,
	items: [warm, ...main, ...controls],
	lists: lists.map(({ slot, items }) => ({ slot, items }))
};
const day = new Date().toISOString().slice(0, 10);
const out = freshPath(resultsDir, `${day}-study-manifest`, '.json');
writeFileSync(out, `${JSON.stringify(manifest, null, '\t')}\n`);

const perModel = models.map(
	(model) => `${model} ${main.filter((item) => item.modelId === model).length}`
);
console.log(`written ${out}`);
console.log(
	`${main.length} main items (${perModel.join(', ')}), ${controls.length} controls, warm-up ${warm.key}`
);
for (const swap of swaps) console.log(`swapped ${swap.programId}: ${swap.from} -> ${swap.to}`);
for (const id of dropped) console.log(`DROPPED ${id}: no model's zoom can be shown`);
const minutes = lists.map((list) => list.minutes);
console.log(
	`${lists.length} lists, ${Math.min(...minutes)} to ${Math.max(...minutes)} estimated minutes each (warm-up not counted), seed ${seed}`
);
