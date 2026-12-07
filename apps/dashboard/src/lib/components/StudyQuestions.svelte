<!--
  Copyright 2026 appinventor.org
  Released under the Apache License, Version 2.0
  http://www.apache.org/licenses/LICENSE-2.0
-->
<script lang="ts">
	import { CONCEPT_COUNT_ANSWERS, CONCEPT_COUNT_LABELS } from '#lib/schemas/study.js';
	import FieldErrors from './FieldErrors.svelte';
	import RatingQuestion from './RatingQuestion.svelte';

	// The questions asked about every study item, in the protocol's order (5.5).
	// The reviewer's item page puts them in its form; the admin's preview shows
	// them disabled.
	type Props = {
		values?: Record<string, string>;
		errors?: Record<string, string[] | undefined>;
	};

	const { values = {}, errors = {} }: Props = $props();
</script>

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
