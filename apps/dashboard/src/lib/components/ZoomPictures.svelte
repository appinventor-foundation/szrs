<!--
  Copyright 2026 appinventor.org
  Released under the Apache License, Version 2.0
  http://www.apache.org/licenses/LICENSE-2.0
-->
<script lang="ts">
	import type { Attachment } from 'svelte/attachments';

	// The three levels of one study item as pictures, switched with radio
	// buttons and shown at their real size in a scrolling box. The switch is CSS,
	// so it works without script. With script, `onView` hears which levels were
	// opened, and a picture wider than the box offers to be shrunk to fit; without
	// script a wide picture just scrolls. The pictures come by item id: nothing in
	// the markup names a model. Mount one per item (the page keys it), so every
	// item starts on its first level.
	type Level = 'detail' | 'semantic' | 'concept';
	type Props = {
		pictures: { level: Level; label: string; src: string }[];
		onView?: (level: Level) => void;
	};

	const { pictures, onView }: Props = $props();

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

	let frame: HTMLDivElement | undefined = $state();
	// Whether any picture is wider than the box: only then is there anything to fit.
	let wide = $state(false);

	// Measures a picture once it has loaded. The hidden levels have no width of
	// their own, so compare with the always-visible frame instead.
	const measure: Attachment<HTMLImageElement> = (img) => {
		const check = () => {
			if (frame && img.naturalWidth > frame.clientWidth) wide = true;
		};
		if (img.complete) check();
		img.addEventListener('load', check);
		return () => img.removeEventListener('load', check);
	};
</script>

<div class="group/zoom space-y-3" bind:this={frame}>
	<div class="flex flex-wrap items-center gap-4" role="radiogroup" aria-label="Level">
		{#each pictures as picture, i (picture.level)}
			<label class="btn preset-tonal {filledWhenChosen[picture.level]}">
				<input
					class="sr-only"
					type="radio"
					name="level-shown"
					value={picture.level}
					checked={i === 0}
					onchange={() => onView?.(picture.level)}
				/>
				{picture.label}
			</label>
		{/each}
		{#if wide}
			<label class="ml-auto flex items-center gap-2">
				<input class="checkbox" type="checkbox" name="fit-width" />
				Shrink wide pictures to fit
			</label>
		{/if}
	</div>
	{#if wide}
		<p class="text-sm opacity-75">
			Some pictures are wider than the page: scroll them, or shrink them to fit.
		</p>
	{/if}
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
				{@attach measure}
			/>
		</div>
	{/each}
</div>
