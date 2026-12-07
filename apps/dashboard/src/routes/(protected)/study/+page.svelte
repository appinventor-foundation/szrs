<!--
  Copyright 2026 appinventor.org
  Released under the Apache License, Version 2.0
  http://www.apache.org/licenses/LICENSE-2.0
-->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import FieldErrors from '#lib/components/FieldErrors.svelte';
	import { EXPERIENCE_LABELS, STUDY_EXPERIENCE } from '#lib/schemas/study.js';
	import type { PageProps } from './$types';

	const { data, form }: PageProps = $props();

	const errorsFor = (name: string) =>
		form && 'action' in form && form.action === name && 'errors' in form ? form.errors : undefined;
</script>

<h1 class="h2">Study</h1>

{#if data.step === 'none'}
	<p class="mt-4">There is nothing to review yet. You will be told when the study starts.</p>
{:else if data.step === 'consent'}
	<section class="mt-4 max-w-2xl space-y-4">
		<p>
			This study helps us design a tool that summarises block programs. It takes about half an hour
			to forty minutes, and you can stop and continue later, or stop for good, at any time. Your
			answers are stored under a code, not your name, and are used only to guide the design. By
			continuing you agree to take part.
		</p>
		<form method="POST" action="?/consent" use:enhance>
			<button class="btn preset-filled" type="submit">Continue</button>
		</form>
	</section>
{:else if data.step === 'experience'}
	<form method="POST" action="?/experience" use:enhance class="mt-4 max-w-2xl space-y-4">
		<fieldset class="space-y-2">
			<legend class="font-semibold"> How long have you used block languages? (optional) </legend>
			{#each STUDY_EXPERIENCE as value (value)}
				<label class="flex items-center gap-2">
					<input class="radio" type="radio" name="experience" {value} />
					{EXPERIENCE_LABELS[value]}
				</label>
			{/each}
			<FieldErrors messages={errorsFor('experience')?.experience} />
		</fieldset>
		<button class="btn preset-filled" type="submit">Continue</button>
	</form>
{:else if data.step === 'closing'}
	<form method="POST" action="?/finish" use:enhance class="mt-4 max-w-2xl space-y-4">
		<p>You have answered every program. Thank you!</p>
		<label class="label">
			<span class="label-text">Anything you would like to tell us about the study? (optional)</span>
			<textarea class="textarea" name="comment" rows="4"></textarea>
		</label>
		<FieldErrors messages={errorsFor('finish')?.comment} />
		<button class="btn preset-filled" type="submit">Finish</button>
	</form>
{:else}
	<p class="mt-4">Thank you for taking part. There is nothing left to do.</p>
{/if}

{#if data.step !== 'none' && data.step !== 'consent'}
	<p class="mt-8">
		<a class="anchor" href={resolve('/(protected)/study/instructions')}>Instructions</a>
	</p>
{/if}
