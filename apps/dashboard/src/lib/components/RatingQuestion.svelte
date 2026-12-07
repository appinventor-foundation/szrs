<!--
  Copyright 2026 appinventor.org
  Released under the Apache License, Version 2.0
  http://www.apache.org/licenses/LICENSE-2.0
-->
<script lang="ts">
	import FieldErrors from './FieldErrors.svelte';

	// One statement rated 1 to 5, with labelled ends (protocol 5.5).
	type Props = { name: string; statement: string; value?: string; errors?: string[] };

	const { name, statement, value, errors }: Props = $props();
	const points = [
		{ value: '1', label: '1', hint: 'Strongly disagree' },
		{ value: '2', label: '2', hint: 'Disagree' },
		{ value: '3', label: '3', hint: 'Neither' },
		{ value: '4', label: '4', hint: 'Agree' },
		{ value: '5', label: '5', hint: 'Strongly agree' }
	];
</script>

<fieldset class="space-y-2">
	<legend class="font-semibold">{statement}</legend>
	<div class="flex flex-wrap items-center gap-3">
		<span class="text-sm opacity-75" aria-hidden="true">Strongly disagree</span>
		{#each points as point (point.value)}
			<label class="flex items-center gap-1">
				<input
					class="radio"
					type="radio"
					{name}
					value={point.value}
					checked={value === point.value}
					aria-label="{point.label}: {point.hint}"
				/>
				<span aria-hidden="true">{point.label}</span>
			</label>
		{/each}
		<span class="text-sm opacity-75" aria-hidden="true">Strongly agree</span>
	</div>
	<FieldErrors messages={errors} />
</fieldset>
