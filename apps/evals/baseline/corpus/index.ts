// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { allBlocks } from '@szrs/llm-proxy/zoom/saved-blocks.js';
import { programs, type ProgramSource } from './programs.js';
import { robot, robotBlockDefs } from './robot.js';
import { studyPrograms, warmUpProgram } from './study.js';

/** Size tiers by block count (plan section 9.2). The plan's "about" ranges leave gaps; these close them. */
export type Tier = 'S' | 'M' | 'L' | 'XL';

export function tierOf(blocks: number): Tier {
	if (blocks < 20) return 'S';
	if (blocks < 60) return 'M';
	if (blocks < 200) return 'L';
	return 'XL';
}

export interface CorpusProgram extends ProgramSource {
	tier: Tier;
	blocks: number;
	topLevelStacks: number;
	/** Where it came from, for the record. */
	provenance: string;
	/** Block definitions a headless workspace needs to load it (a custom block set). */
	blockDefs?: Record<string, unknown>[];
	/** For a composition, how many independent programs it holds (D15: at least this many concepts). */
	composedOf?: number;
	/** Which slice of the corpus it belongs to. */
	slice: 'core' | 'composition' | 'custom-block-set' | 'warm-up';
}

function describe(source: ProgramSource, extra: Partial<CorpusProgram> = {}): CorpusProgram {
	const workspaceJson = source.workspace as unknown as Record<string, unknown>;
	const blocks = allBlocks(workspaceJson).length;
	const top = (source.workspace.blocks.blocks as unknown[]).length;
	return {
		...source,
		tier: tierOf(blocks),
		blocks,
		topLevelStacks: top,
		provenance: 'hand-written for this repository, 2026-11',
		slice: source.composedOf === undefined ? 'core' : 'composition',
		...extra
	};
}

/** The corpus: 20 programs. Frozen once the baseline has run on it; a new program is a new version. */
export const corpus: CorpusProgram[] = [
	...programs.map((source) => describe(source)),
	describe(
		{
			id: 'robot',
			title: 'Toy robot (custom block set)',
			description:
				'Three event handlers in a block set with its own types, categories and colours; no core block.',
			expectedConcepts: [3, 3],
			columns: [[0], [1], [2]],
			workspace: robot
		},
		{ blockDefs: robotBlockDefs, slice: 'custom-block-set' }
	)
];

/**
 * The human study's fresh programs (planning_documents/human_study_v1.md, section 4.1): twenty
 * programs never zoomed before the study, kept apart from `corpus` so the baseline stays as it ran.
 * The study's 40 programs are `corpus` and these together.
 */
export const studyCorpus: CorpusProgram[] = studyPrograms.map((source) =>
	describe(source, { provenance: 'hand-written for the human study, 2026-12' })
);

/** The study's practice program, the same for every reviewer and never one of its 40 items. */
export const warmUp: CorpusProgram = describe(warmUpProgram, {
	provenance: 'hand-written for the human study, 2026-12',
	slice: 'warm-up'
});

export function findProgram(id: string): CorpusProgram {
	const found = [...corpus, ...studyCorpus, warmUp].find((program) => program.id === id);
	if (!found) throw new Error(`Unknown corpus program "${id}"`);
	return found;
}

/**
 * The programs a run can use, by name: `baseline` (the frozen 20, the default), `fresh` (the
 * human study's 20 new programs) or `study` (everything the study zooms: its 40 programs,
 * baseline first, then the warm-up).
 */
export const CORPUS_NAMES = ['baseline', 'fresh', 'study'] as const;
export type CorpusName = (typeof CORPUS_NAMES)[number];

export function corpusNamed(name: string): CorpusProgram[] {
	if (name === 'baseline') return corpus;
	if (name === 'fresh') return studyCorpus;
	if (name === 'study') return [...corpus, ...studyCorpus, warmUp];
	throw new Error(`Unknown corpus "${name}": use ${CORPUS_NAMES.join(', ')}`);
}
