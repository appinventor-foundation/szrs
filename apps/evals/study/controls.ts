// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

/**
 * The human study's controls (planning_documents/human_study_v1.md, section 6): items whose
 * quality is known in advance, mixed in unlabelled and reported apart from the main estimate.
 * The known-bad and the seeded wrong-colour items are real stored `v3` runs, chosen on 2026-12-06
 * by looking at their pictures (`results/2026-12-06-study-control-candidates*.json`); the reference
 * is a zoom written by hand in `v3`'s output format and scored like a model's answer.
 */
import { promptFingerprint } from '@szrs/llm-proxy/zoom/cache-key.js';
import { getZoomPrompt } from '@szrs/llm-proxy/zoom/prompts/index.js';

import { findProgram } from '../baseline/corpus/index.js';
import { scoreRecord } from '../baseline/metrics.js';
import { prepareProgram, programHash } from '../baseline/prepare.js';
import type { EvalRecord } from '../baseline/record.js';

export type ControlKind = 'known-bad' | 'reference' | 'seeded-colour';

export interface ControlChoice {
	kind: ControlKind;
	program: string;
	/** The stored run's model, or `reference` for the hand-written zoom. */
	model: string;
	/** For a seeded item: the Semantic blocks whose colour suggests the wrong kind of block. */
	wrongColour?: string[];
	/** Why it was chosen, from its picture and stored measures. */
	why: string;
}

/** The stored run the known-bad and seeded items come from. */
export const CONTROL_SOURCE = 'results/2026-11-08-v3-baseline.json';
export const REFERENCE_MODEL = 'reference';

export const CONTROLS: ControlChoice[] = [
	{
		kind: 'known-bad',
		program: 'calculator',
		model: 'gemma-4-26b-a4b-it',
		why: 'Valid and loads, but the Semantic level drops the calculate procedure (the operator dispatch and the divide-by-zero guard) and leaves a "calculate + of 6 and 3" block with nothing behind it; the prints are drawn procedure purple; the Concept level is "arithmetic engine" and "run calculation examples". D24a flags 3 of its 3 checked anchors.'
	},
	{
		kind: 'seeded-colour',
		program: 'shopping-receipt',
		model: 'qwen3-coder-next',
		wrongColour: ['s2', 's3', 's5'],
		why: 'Faithful labels, but three blocks take the colour of their neighbour: "set subtotal to 0" is loop green, the for-each is logic blue and the if is print teal; the last three blocks have no anchor and are grey. D24a flags none of it.'
	},
	{
		kind: 'seeded-colour',
		program: 'fizzbuzz',
		model: 'qwen3-coder-next',
		wrongColour: ['s6'],
		why: 'A good zoom whose three parallel branches differ in colour for no reason: two are logic blue, the third ("else if i % 5 = 0, print Buzz") is print teal.'
	},
	{
		kind: 'seeded-colour',
		program: 'bank-account',
		model: 'gemma-4-26b-a4b-it',
		wrongColour: ['s1', 's2'],
		why: 'The deposit and withdraw procedures are drawn variable pink (anchored on a change-balance block) instead of procedure purple, like the set-balance block beside them. Also noticed in the 2026-11-08 pictures. The zoom is thin as well: it drops both guards.'
	},
	{
		kind: 'reference',
		program: 'parking-fee',
		model: REFERENCE_MODEL,
		why: 'Written by hand (study/reference/parking-fee.json) as a good zoom: the fee procedure with its tiers and cap, the list of stays and the loop printing each fee; every tier limit and price editable, the 3-hour boundary as one value bound to both Detail blocks that hold it; two concepts.'
	}
];

/**
 * The reference zoom as a record, scored from its raw text exactly as a model's answer to `v3`
 * would be. Throws if it is not valid or breaks a plan rule: a reference must pass every check.
 */
export function referenceRecord(program: string, rawText: string, runId: string): EvalRecord {
	const corpusProgram = findProgram(program);
	const prompt = getZoomPrompt('v3');
	const attempts = [{ n: 1, rawText, latencyMs: 0 }];
	const scored = scoreRecord({ attempts }, prepareProgram(corpusProgram), { promptId: 'v3' });
	if (!scored.metrics.valid) {
		throw new Error(
			`the reference zoom of ${program} is not valid: ${scored.metrics.failureMessage ?? scored.metrics.failure}`
		);
	}
	if (scored.metrics.warnings) {
		throw new Error(
			`the reference zoom of ${program} breaks a plan rule: ${scored.metrics.warnings.join('; ')}`
		);
	}
	return {
		runId,
		program: {
			id: corpusProgram.id,
			tier: corpusProgram.tier,
			blocks: corpusProgram.blocks,
			topLevelStacks: corpusProgram.topLevelStacks,
			hash: programHash(corpusProgram)
		},
		prompt: { id: 'v3', fingerprint: promptFingerprint(prompt) },
		model: { id: REFERENCE_MODEL, sentAs: 'written by hand', params: {} },
		sample: 1,
		startedAt: new Date(0).toISOString(),
		attempts,
		result: scored.result,
		plan: scored.plan,
		repairs: scored.repairs,
		metrics: scored.metrics
	};
}

/** The stored run of one chosen control, or an error naming it. */
export function storedControl(records: EvalRecord[], choice: ControlChoice): EvalRecord {
	const found = records.find(
		(record) =>
			record.program.id === choice.program &&
			record.model.id === choice.model &&
			record.prompt.id === 'v3' &&
			record.sample === 1
	);
	if (!found?.metrics?.valid) {
		throw new Error(`no valid stored v3 run for ${choice.program} / ${choice.model}`);
	}
	return found;
}
