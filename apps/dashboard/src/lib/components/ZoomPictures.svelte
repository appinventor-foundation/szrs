<!--
  Copyright 2026 appinventor.org
  Released under the Apache License, Version 2.0
  http://www.apache.org/licenses/LICENSE-2.0
-->
<script lang="ts">
	// The three levels of one study item as pictures, switched with radio
	// buttons and shown at their real size in a scrolling box, or fitted to the
	// width. CSS only, so it works without script. The pictures come by item id:
	// nothing in the markup names a model.
	type Level = 'detail' | 'semantic' | 'concept';
	type Props = { pictures: { level: Level; label: string; src: string }[] };

	const { pictures }: Props = $props();

	// Written out in full: Tailwind only makes classes it finds as literal text.
	const shownWhenChosen: Record<Level, string> = {
		detail: 'group-has-[input[name=level-shown][value=detail]:checked]/zoom:block',
		semantic: 'group-has-[input[name=level-shown][value=semantic]:checked]/zoom:block',
		concept: 'group-has-[input[name=level-shown][value=concept]:checked]/zoom:block'
	};
	const filledWhenChosen: Record<Level, string> = {
		detail: 'group-has-[input[name=level-shown][value=detail]:checked]/zoom:preset-filled',
		semantic: 'group-has-[input[name=level-shown][value=semantic]:checked]/zoom:preset-filled',
		concept: 'group-has-[input[name=level-shown][value=concept]:checked]/zoom:preset-filled'
	};
</script>

<div class="group/zoom space-y-3">
	<div class="flex flex-wrap items-center gap-4" role="radiogroup" aria-label="Level">
		{#each pictures as picture, i (picture.level)}
			<label class="btn preset-tonal {filledWhenChosen[picture.level]}">
				<input
					class="sr-only"
					type="radio"
					name="level-shown"
					value={picture.level}
					checked={i === 0}
				/>
				{picture.label}
			</label>
		{/each}
		<label class="ml-auto flex items-center gap-2">
			<input class="checkbox" type="checkbox" name="fit-width" />
			Fit to width
		</label>
	</div>
	{#each pictures as picture (picture.level)}
		<div
			class="card preset-outlined-surface-200-800 hidden max-h-[75vh] overflow-auto p-2 {shownWhenChosen[
				picture.level
			]}"
		>
			<img
				src={picture.src}
				alt="{picture.label} level"
				class="max-w-none group-has-[input[name=fit-width]:checked]/zoom:max-w-full"
			/>
		</div>
	{/each}
</div>
