<!--
  Copyright 2026 appinventor.org
  Released under the Apache License, Version 2.0
  http://www.apache.org/licenses/LICENSE-2.0
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import Breadcrumbs from '#lib/components/Breadcrumbs.svelte';
	import StudyQuestions from '#lib/components/StudyQuestions.svelte';
	import ZoomPictures from '#lib/components/ZoomPictures.svelte';
	import type { PageProps } from './$types';

	const { data }: PageProps = $props();

	const picture = (level: 'detail' | 'semantic' | 'concept') =>
		resolve('/(protected)/study/pictures/[itemId]/[level]', { itemId: data.item.id, level });
	const pictures = $derived([
		{ level: 'detail' as const, label: 'Detail', src: picture('detail') },
		{ level: 'semantic' as const, label: 'Semantic', src: picture('semantic') },
		{ level: 'concept' as const, label: 'Concept', src: picture('concept') }
	]);
</script>

<Breadcrumbs
	items={[
		{ label: 'Study', href: resolve('/(protected)/admin/study') },
		{ label: `${data.item.programId} / ${data.item.modelId}` }
	]}
/>

<h1 class="h2">Preview: {data.item.programId}</h1>
<p class="mt-2">
	{data.item.studyId} · {data.item.kind} · {data.item.tier} · {data.item.seen ? 'seen' : 'fresh'} ·
	{data.item.modelId}
</p>
<p class="mt-1 opacity-75">
	What a reviewer sees, below the line, without the heading. Nothing here is recorded.
</p>

<section class="mt-6" aria-label="The program and its zoom">
	<ZoomPictures {pictures} />
</section>

<fieldset disabled class="mt-8 max-w-3xl space-y-6">
	<StudyQuestions />
</fieldset>
