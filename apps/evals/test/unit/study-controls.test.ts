// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { allBlocks } from '@szrs/llm-proxy/zoom/saved-blocks.js';
import type { EvalRecord } from '../../baseline/record.js';
import {
	CONTROL_SOURCE,
	CONTROLS,
	REFERENCE_MODEL,
	referenceRecord,
	storedControl
} from '../../study/controls.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

describe('study controls', () => {
	it('has the protocol mix: one known-bad, three seeded wrong-colour items and one reference, on five programs', () => {
		const count = (kind: string) => CONTROLS.filter((choice) => choice.kind === kind).length;
		expect([count('known-bad'), count('seeded-colour'), count('reference')]).toEqual([1, 3, 1]);
		expect(new Set(CONTROLS.map((choice) => choice.program)).size).toBe(5);
	});

	it('finds every stored control as a valid v3 run, and names wrong-colour blocks it has', () => {
		const source = JSON.parse(readFileSync(resolve(root, CONTROL_SOURCE), 'utf8')) as {
			records: EvalRecord[];
		};
		for (const choice of CONTROLS.filter((c) => c.model !== REFERENCE_MODEL)) {
			const record = storedControl(source.records, choice);
			const ids = allBlocks(record.result!.semantic.workspaceJson as never).map((b) => b.id);
			for (const id of choice.wrongColour ?? []) expect(ids, choice.program).toContain(id);
		}
	});

	it('scores the hand-written reference as a valid v3 answer with no warnings, anchors or repairs to spare', () => {
		const choice = CONTROLS.find((c) => c.kind === 'reference')!;
		const raw = readFileSync(resolve(root, 'study', 'reference', `${choice.program}.json`), 'utf8');
		const record = referenceRecord(choice.program, raw, 'test');
		const metrics = record.metrics!;
		expect(metrics.valid).toBe(true);
		expect(metrics.warnings).toBeUndefined();
		expect(metrics.repairs).toEqual({});
		expect(metrics.bindingValidity).toBe(1);
		expect(metrics.conceptCountInRange).toBe(true);
		expect(metrics.anchorChecks?.flagged).toBe(0);
		expect(metrics.anchors?.semantic).toEqual({ zoomBlocks: 6, named: 6, resolved: 6 });
	});

	it('refuses a reference that is not a valid zoom', () => {
		expect(() => referenceRecord('parking-fee', '{"plan": {}}', 'test')).toThrow('not valid');
	});
});
