// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

/**
 * Writes the human study's controls (study/controls.ts) as one baseline results file, so the
 * screenshot script can draw them like any run and the report can show them. Calls no model.
 * Run from apps/evals:
 *
 *   pnpm study:controls
 *   pnpm baseline:screenshots --results results/<date>-study-controls.json --prompts v3 \
 *     --colour --full-size --name study-controls \
 *     --pairs calculator/gemma-4-26b-a4b-it,shopping-receipt/qwen3-coder-next,...
 *
 * Writes results/<date>-study-controls.json; an existing file is never overwritten.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { EvalRecord } from '../baseline/record.js';
import { freshPath } from '../results-path.js';
import {
	CONTROL_SOURCE,
	CONTROLS,
	REFERENCE_MODEL,
	referenceRecord,
	storedControl
} from './controls.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const source = JSON.parse(readFileSync(resolve(root, CONTROL_SOURCE), 'utf8')) as {
	runId: string;
	litellm?: unknown;
	code?: unknown;
	models: Record<string, unknown>;
	records: EvalRecord[];
};

const day = new Date().toISOString().slice(0, 10);
const path = freshPath(resolve(root, 'results'), `${day}-study-controls`, '.json');
const runId = 'study-controls';

const records = CONTROLS.map((choice) =>
	choice.model === REFERENCE_MODEL
		? referenceRecord(
				choice.program,
				readFileSync(resolve(here, 'reference', `${choice.program}.json`), 'utf8'),
				runId
			)
		: storedControl(source.records, choice)
);
const models = Object.fromEntries(
	CONTROLS.map((choice) => [
		choice.model,
		choice.model === REFERENCE_MODEL
			? { model: REFERENCE_MODEL, provider: 'written by hand', vendor: 'study' }
			: source.models[choice.model]
	])
);

writeFileSync(
	path,
	JSON.stringify({
		kind: 'baseline',
		runId,
		ranAt: new Date().toISOString(),
		source: CONTROL_SOURCE,
		sourceRunId: source.runId,
		modelIds: Object.keys(models),
		models,
		prompts: ['v3'],
		samples: 1,
		controls: CONTROLS,
		records
	})
);
console.log(`written ${path}`);
for (const [i, choice] of CONTROLS.entries()) {
	const metrics = records[i].metrics!;
	console.log(
		`${choice.kind.padEnd(13)} ${choice.program}/${choice.model}: valid ${metrics.valid}, Semantic ${metrics.semantic?.blocks} blocks, Concept ${metrics.concept?.blocks}, bindings ${metrics.bindings}, D24a flags ${metrics.anchorChecks?.flagged ?? 0}/${metrics.anchorChecks?.checked ?? 0}`
	);
}
console.log(
	`draw with: --pairs ${CONTROLS.map((choice) => `${choice.program}/${choice.model}`).join(',')}`
);
