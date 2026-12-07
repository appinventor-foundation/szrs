<!--
  Copyright 2026 appinventor.org
  Released under the Apache License, Version 2.0
  http://www.apache.org/licenses/LICENSE-2.0
-->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import FieldErrors from '#lib/components/FieldErrors.svelte';
	import RatingQuestion from '#lib/components/RatingQuestion.svelte';
	import StudyInstructions from '#lib/components/StudyInstructions.svelte';
	import ZoomPictures from '#lib/components/ZoomPictures.svelte';
	import { CONCEPT_COUNT_ANSWERS, CONCEPT_COUNT_LABELS } from '#lib/schemas/study.js';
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
	<h2 class="h4">The Semantic level</h2>
	<RatingQuestion
		name="semanticFaithful"
		statement="Everything the Semantic level says is true of the program."
		value={values.semanticFaithful}
		errors={errors.semanticFaithful}
	/>
	<RatingQuestion
		name="semanticComplete"
		statement="Nothing important the program does is missing from the Semantic level."
		value={values.semanticComplete}
		errors={errors.semanticComplete}
	/>

	<h2 class="h4">The Concept level</h2>
	<RatingQuestion
		name="conceptFaithful"
		statement="Everything the Concept level says is true of the program."
		value={values.conceptFaithful}
		errors={errors.conceptFaithful}
	/>
	<RatingQuestion
		name="conceptComplete"
		statement="Nothing important the program does is missing from the Concept level."
		value={values.conceptComplete}
		errors={errors.conceptComplete}
	/>
	<fieldset class="space-y-2">
		<legend class="font-semibold">The Concept level splits this program into:</legend>
		{#each CONCEPT_COUNT_ANSWERS as answer (answer)}
			<label class="flex items-center gap-2">
				<input
					class="radio"
					type="radio"
					name="conceptCount"
					value={answer}
					checked={values.conceptCount === answer}
				/>
				{CONCEPT_COUNT_LABELS[answer]}
			</label>
		{/each}
		<FieldErrors messages={errors.conceptCount} />
	</fieldset>
	<label class="label">
		<span class="label-text">What would you group differently? (optional)</span>
		<textarea class="textarea" name="groupingComment" rows="3"
			>{values.groupingComment ?? ''}</textarea
		>
		<FieldErrors messages={errors.groupingComment} />
	</label>

	<h2 class="h4">The zoom as a whole</h2>
	<RatingQuestion
		name="useful"
		statement="This zoom would help someone understand this program faster than reading the Detail level."
		value={values.useful}
		errors={errors.useful}
	/>
	<label class="label">
		<span class="label-text">Anything look wrong, odd or confusing? Anything else? (optional)</span>
		<textarea class="textarea" name="comment" rows="4">{values.comment ?? ''}</textarea>
		<FieldErrors messages={errors.comment} />
	</label>

	{#if Object.keys(errors).length > 0}
		<p class="text-error-500" role="alert">
			Some answers are missing. Please check the questions above.
		</p>
	{/if}
	<button class="btn preset-filled" type="submit">Submit and continue</button>
</form>
