// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { describe, expect, it } from 'vitest';

import { allBlocks } from '@szrs/llm-proxy/zoom/saved-blocks.js';
import {
	corpus,
	corpusNamed,
	findProgram,
	studyCorpus,
	tierOf,
	warmUp,
	type CorpusProgram
} from '../../baseline/corpus/index.js';
import { loadsInBlockly } from '../../baseline/headless.js';
import { prepareProgram, programHash } from '../../baseline/prepare.js';

describe('corpus', () => {
	it('has twenty programs with unique ids', () => {
		expect(corpus).toHaveLength(20);
		expect(new Set(corpus.map((program) => program.id)).size).toBe(20);
	});

	it('covers every size tier up to L, a composition slice and a custom block set', () => {
		const tiers = new Set(corpus.map((program) => program.tier));
		for (const tier of ['S', 'M', 'L']) expect(tiers.has(tier as 'S')).toBe(true);
		expect(corpus.filter((program) => program.slice === 'composition')).toHaveLength(2);
		expect(corpus.filter((program) => program.slice === 'custom-block-set')).toHaveLength(1);
	});

	it('puts block counts in the tier boundaries', () => {
		expect([tierOf(19), tierOf(20), tierOf(59), tierOf(60), tierOf(199), tierOf(200)]).toEqual([
			'S',
			'M',
			'M',
			'L',
			'L',
			'XL'
		]);
		for (const program of corpus) expect(program.tier).toBe(tierOf(program.blocks));
	});

	it('records a sensible range of expected concepts, and at least k stacks for a composition of k', () => {
		for (const program of corpus) {
			const [min, max] = program.expectedConcepts;
			expect(min).toBeGreaterThanOrEqual(1);
			expect(max).toBeGreaterThanOrEqual(min);
			if (program.composedOf !== undefined) {
				expect(program.topLevelStacks).toBeGreaterThanOrEqual(program.composedOf);
				expect(min).toBeGreaterThanOrEqual(program.composedOf);
			}
		}
	});

	it('has no core block in the custom block set', () => {
		const robot = findProgram('robot');
		expect(
			allBlocks(robot.workspace as never).every((block) => block.type.startsWith('robot_'))
		).toBe(true);
	});

	it.each(corpus.map((program) => [program.id, program] as const))(
		'%s loads in a headless Blockly workspace and keeps its block count',
		(_id, program) => {
			const loaded = loadsInBlockly({
				blockDefs: program.blockDefs ?? [],
				workspaceJson: program.workspace as never
			});
			expect(loaded.error).toBeUndefined();
			expect(loaded.ok).toBe(true);
			expect(loaded.blocks).toBe(program.blocks);
		}
	);

	it('hashes a program by its content', () => {
		expect(programHash(findProgram('fizzbuzz'))).toBe(programHash(findProgram('fizzbuzz')));
		expect(programHash(findProgram('fizzbuzz'))).not.toBe(programHash(findProgram('countdown')));
	});
});

describe('study corpus', () => {
	type Block = {
		type: string;
		fields?: Record<string, unknown>;
		extraState?: { name?: string; params?: unknown[] };
	};
	const blocksOf = (program: CorpusProgram): Block[] =>
		allBlocks(program.workspace as never) as unknown as Block[];

	it('has twenty fresh programs with ids unused by the baseline corpus', () => {
		const ids = studyCorpus.map((program) => program.id);
		expect(new Set(ids).size).toBe(20);
		const baseline = new Set(corpus.map((program) => program.id));
		expect(ids.filter((id) => baseline.has(id))).toEqual([]);
		expect(findProgram('grid-robot').provenance).toContain('human study');
	});

	it('has the tiers the protocol plans (6 S, 7 M, 5 L, 2 XL), XL at most 400 blocks', () => {
		const count = (tier: string) => studyCorpus.filter((program) => program.tier === tier).length;
		expect([count('S'), count('M'), count('L'), count('XL')]).toEqual([6, 7, 5, 2]);
		for (const program of studyCorpus) {
			expect(program.tier).toBe(tierOf(program.blocks));
			expect(program.blocks).toBeLessThanOrEqual(400);
			const [min, max] = program.expectedConcepts;
			expect(min).toBeGreaterThanOrEqual(1);
			expect(max).toBeGreaterThanOrEqual(min);
		}
	});

	it('uses only block types the baseline corpus already uses', () => {
		const known = new Set(corpus.flatMap((program) => blocksOf(program).map((b) => b.type)));
		for (const program of studyCorpus) {
			const unknown = blocksOf(program).filter((block) => !known.has(block.type));
			expect(unknown.map((block) => `${program.id}: ${block.type}`)).toEqual([]);
		}
	});

	it('declares every variable it uses and calls only procedures it defines, with their parameters', () => {
		for (const program of studyCorpus) {
			const declared = new Set(program.workspace.variables.map((variable) => variable.id));
			const blocks = blocksOf(program);
			for (const block of blocks) {
				const variable = block.fields?.VAR as { id?: string } | undefined;
				if (variable?.id) expect(declared, `${program.id}: ${variable.id}`).toContain(variable.id);
			}
			const defined = new Map(
				blocks
					.filter((block) => block.type.startsWith('procedures_def'))
					.map((block) => [
						block.fields?.NAME as string,
						(block.extraState?.params as { name: string; id: string }[]).map((param) => {
							expect(declared, `${program.id}: ${param.id}`).toContain(param.id);
							return param.name;
						})
					])
			);
			for (const call of blocks.filter((block) => block.type.startsWith('procedures_call'))) {
				const name = call.extraState?.name as string;
				expect(defined.has(name), `${program.id}: call to ${name}`).toBe(true);
				expect(call.extraState?.params, `${program.id}: ${name}`).toEqual(defined.get(name));
			}
		}
	});

	it('arranges every program of the study (seen and fresh) of more than one stack in columns naming each stack once', () => {
		for (const program of [...corpus, ...studyCorpus]) {
			if (program.topLevelStacks === 1) {
				expect(program.columns, program.id).toBeUndefined();
				continue;
			}
			const named = (program.columns ?? []).flat().sort((a, b) => a - b);
			expect(named, program.id).toEqual([...Array(program.topLevelStacks).keys()]);
		}
	});

	it.each(studyCorpus.map((program) => [program.id, program] as const))(
		'%s loads in a headless Blockly workspace and keeps its block count',
		(_id, program) => {
			const loaded = loadsInBlockly({ blockDefs: [], workspaceJson: program.workspace as never });
			expect(loaded.error).toBeUndefined();
			expect(loaded.ok).toBe(true);
			expect(loaded.blocks).toBe(program.blocks);
		}
	);
});

describe('corpusNamed', () => {
	it('names the baseline (the default), the fresh programs and the whole study', () => {
		expect(corpusNamed('baseline')).toBe(corpus);
		expect(corpusNamed('fresh')).toBe(studyCorpus);
		expect(corpusNamed('study').map((program) => program.id)).toEqual([
			...corpus.map((program) => program.id),
			...studyCorpus.map((program) => program.id),
			'bus-fare'
		]);
	});

	it('has a small warm-up program that is none of the 40 and loads', () => {
		expect(warmUp).toMatchObject({ id: 'bus-fare', tier: 'S', slice: 'warm-up' });
		expect([...corpus, ...studyCorpus].some((program) => program.id === warmUp.id)).toBe(false);
		const loaded = loadsInBlockly({ blockDefs: [], workspaceJson: warmUp.workspace as never });
		expect(loaded.ok && loaded.blocks).toBe(warmUp.blocks);
		expect(findProgram('bus-fare')).toBe(warmUp);
	});

	it('refuses an unknown name', () => {
		expect(() => corpusNamed('all')).toThrow('Unknown corpus "all"');
	});
});

describe('prepareProgram', () => {
	it('gives every block an id and the canonical names the proxy uses', () => {
		const { workspaceJson } = prepareProgram(findProgram('dice-game'));
		const blocks = allBlocks(workspaceJson);
		expect(blocks.length).toBe(findProgram('dice-game').blocks);
		expect(blocks.every((block) => /^b\d+$/.test(block.id ?? ''))).toBe(true);
		expect(JSON.stringify(workspaceJson)).not.toMatch(/"x":|"y":/);
	});
});
