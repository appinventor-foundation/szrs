<!--
  Copyright 2026 appinventor.org
  Released under the Apache License, Version 2.0
  http://www.apache.org/licenses/LICENSE-2.0
-->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import StudyInstructions from '#lib/components/StudyInstructions.svelte';
	import StudyQuestions from '#lib/components/StudyQuestions.svelte';
	import ZoomPictures from '#lib/components/ZoomPictures.svelte';
	import type { PageProps } from './$types';

	const { data, form }: PageProps = $props();

	const picture = (level: 'detail' | 'semantic' | 'concept') =>
		resolve('/(protected)/study/pictures/[itemId]/[level]', { itemId: data.item.itemId, level });
	const pictures = $derived([
		{ level: 'detail' as const, label: 'Detail', src: picture('detail') },
		{ level: 'semantic' as const, label: 'Semantic', src: picture('semantic') },
		{ level: 'concept' as const, label: 'Concept', src: picture('concept') }
	]);
	// What was chosen before a failed submit, so nothing has to be chosen again.
	const values = $derived(form?.values ?? {});
	const errors = $derived(form?.errors ?? {});
</script>

{#if data.item.warmUp}
	<h1 class="h2">Practice program</h1>
	<details open class="card preset-tonal mt-4 max-w-3xl p-4">
		<summary class="font-semibold">Instructions</summary>
		<div class="mt-3"><StudyInstructions /></div>
		<p class="mt-3">This first program is for practice: your answers to it are not counted.</p>
	</details>
{:else}
	<div class="flex flex-wrap items-baseline justify-between gap-4">
		<h1 class="h2">Program {data.item.number} of {data.item.total}</h1>
		<a class="anchor" href={resolve('/(protected)/study/instructions')}>Instructions</a>
	</div>
{/if}

<section class="mt-6" aria-label="The program and its zoom">
	<ZoomPictures {pictures} />
</section>

<form method="POST" use:enhance class="mt-8 max-w-3xl space-y-6">
	<StudyQuestions {values} {errors} />

	{#if Object.keys(errors).length > 0}
		<p class="text-error-500" role="alert">
			Some answers are missing. Please check the questions above.
		</p>
	{/if}
	<button class="btn preset-filled" type="submit">Submit and continue</button>
</form>
