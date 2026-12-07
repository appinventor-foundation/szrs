<!--
  Copyright 2026 appinventor.org
  Released under the Apache License, Version 2.0
  http://www.apache.org/licenses/LICENSE-2.0
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import StudyInstructions from '#lib/components/StudyInstructions.svelte';
</script>

<h1 class="h2">Instructions</h1>
<section class="mt-4 max-w-2xl">
	<StudyInstructions />
</section>
<p class="mt-6"><a class="anchor" href={resolve('/(protected)/study')}>Back to the study</a></p>
