<!--
  Copyright 2026 appinventor.org
  Released under the Apache License, Version 2.0
  http://www.apache.org/licenses/LICENSE-2.0
-->
<script lang="ts">
	import { onMount } from 'svelte';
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

	// A failed submit's answers come back so nothing has to be chosen again, but
	// only to the item they were given for: the next item starts empty.
	const mine = $derived(form?.position === data.item.position ? form : undefined);
	const values = $derived(mine?.values ?? {});
	const errors = $derived(mine?.errors ?? {});

	// Which levels each item has had open; Detail shows first. Answers can be
	// sent only once the Semantic and Concept levels have been looked at. That
	// needs script, so the button is held back only once the page is live:
	// without script it stays usable.
	const opened = $state<Record<string, string[]>>({});
	let live = $state(false);
	onMount(() => {
		live = true;
	});
	const seen = $derived(opened[data.item.itemId] ?? ['detail']);
	const seenBoth = $derived(seen.includes('semantic') && seen.includes('concept'));
	const view = (level: string) => {
		if (!seen.includes(level)) opened[data.item.itemId] = [...seen, level];
	};
</script>

<!-- Everything below is rebuilt for each item, so no choice carries over to the next. -->
{#key data.item.itemId}
	{#if data.item.warmUp}
		<h1 class="h2">Practice program</h1>
		<p class="mt-2">This first program is for practice: your answers to it are not counted.</p>
	{:else}
		<h1 class="h2">Program {data.item.number} of {data.item.total}</h1>
	{/if}
	<details open={data.item.warmUp} class="card preset-tonal mt-4 max-w-3xl p-4">
		<summary class="font-semibold">Instructions</summary>
		<div class="mt-3"><StudyInstructions /></div>
	</details>

	<section class="mt-6" aria-label="The program and its zoom">
		<ZoomPictures {pictures} onView={view} />
	</section>

	<form method="POST" use:enhance class="mt-8 max-w-3xl space-y-6">
		<StudyQuestions {values} {errors} />

		{#if Object.keys(errors).length > 0}
			<p class="text-error-500" role="alert">
				Some answers are missing. Please check the questions above.
			</p>
		{/if}
		{#if live && !seenBoth}
			<p id="look-first">Look at the Semantic and Concept levels before submitting.</p>
		{/if}
		<button
			class="btn preset-filled"
			type="submit"
			disabled={live && !seenBoth}
			aria-describedby={live && !seenBoth ? 'look-first' : undefined}>Submit and continue</button
		>
	</form>
{/key}
