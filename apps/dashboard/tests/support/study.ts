// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

// A small study manifest for the e2e tests, in the shape `pnpm study:assign`
// makes. Its pictures are in evals-fixture/study (EVALS_DIR in the e2e
// config), named like the real ones, model name included, so the tests can
// check that no reviewer page or URL shows those names.

const pictures = (program: string, model: string) => ({
	detail: `study/${program}__detail.png`,
	semantic: `study/${program}__${model}__v3__semantic.png`,
	concept: `study/${program}__${model}__v3__concept.png`
});

export const studyId = 'e2e-study';

export function studyManifest(overrides: Record<string, unknown> = {}) {
	return {
		studyId,
		items: [
			{
				key: 'warm',
				kind: 'warm-up',
				programId: 'greeting',
				tier: 'S',
				seen: true,
				modelId: 'claude-haiku-5.5',
				pictures: pictures('greeting', 'claude-haiku-5.5')
			},
			{
				key: 'fizzbuzz',
				kind: 'main',
				programId: 'fizzbuzz',
				tier: 'M',
				seen: true,
				modelId: 'claude-haiku-5.5',
				pictures: pictures('fizzbuzz', 'claude-haiku-5.5')
			},
			{
				key: 'countdown',
				kind: 'main',
				programId: 'countdown',
				tier: 'S',
				seen: true,
				modelId: 'gemini-3.5-flash-lite',
				pictures: pictures('countdown', 'gemini-3.5-flash-lite')
			},
			{
				key: 'calculator',
				kind: 'known-bad',
				programId: 'calculator',
				tier: 'M',
				seen: true,
				modelId: 'gemma-4-26b-a4b-it',
				pictures: pictures('calculator', 'gemma-4-26b-a4b-it')
			}
		],
		lists: [
			{ slot: 'R01', items: ['warm', 'fizzbuzz', 'calculator'] },
			{ slot: 'R02', items: ['warm', 'countdown', 'fizzbuzz'] }
		],
		...overrides
	};
}

// What setInputFiles uploads for a manifest.
export function manifestFile(manifest: unknown, name = 'manifest.json') {
	return { name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(manifest)) };
}
