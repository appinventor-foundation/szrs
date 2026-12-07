<!--
  Copyright 2026 appinventor.org
  Released under the Apache License, Version 2.0
  http://www.apache.org/licenses/LICENSE-2.0
-->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import FieldErrors from '#lib/components/FieldErrors.svelte';
	import type { PageProps } from './$types';

	const { data, form }: PageProps = $props();

	// What the last submitted form reported, if it was this one (the slot forms
	// are told apart by their slot).
	const reported = (name: string, slot?: string) =>
		form &&
		'action' in form &&
		form.action === name &&
		(!slot || ('slot' in form && form.slot === slot))
			? form
			: undefined;
	const errorsFor = (name: string, slot?: string) => {
		const result = reported(name, slot);
		return result && 'errors' in result ? result.errors : undefined;
	};
	const succeeded = (name: string, slot?: string) => {
		const result = reported(name, slot);
		return Boolean(result && 'success' in result && result.success);
	};
	const imported = $derived(form && 'imported' in form ? form.imported : undefined);
	const moved = $derived(form && 'moved' in form ? form.moved : undefined);
	const dateFormat = new Intl.DateTimeFormat('en', {
		dateStyle: 'medium',
		timeStyle: 'short',
		timeZone: 'UTC'
	});
	const exportLink = (studyId: string, format: 'json' | 'csv') =>
		resolve('/(protected)/admin/study/export/[file]', { file: `${studyId}.${format}` });
</script>

<h1 class="h1">Study</h1>
<p class="mt-2 max-w-3xl">
	Import the manifest made by <code>pnpm study:assign</code> in apps/evals, then give each reviewer slot
	an account with the reviewer role. A study can be imported again until it has answers. A list left for
	a week or more can have its unanswered items moved to other reviewers.
</p>

<section class="card preset-outlined-surface-200-800 mt-6 max-w-xl p-4">
	<h2 class="h4 mb-4">Import a manifest</h2>
	<form method="POST" action="?/import" enctype="multipart/form-data" use:enhance class="space-y-4">
		<FieldErrors messages={errorsFor('import')?.form} />
		<label class="label">
			<span class="label-text">Manifest (JSON)</span>
			<input class="input" type="file" name="manifest" accept="application/json,.json" required />
		</label>
		<button class="btn preset-filled" type="submit">Import</button>
		{#if succeeded('import') && imported}
			<p role="status">
				Imported {imported.studyId}: {imported.items} items, {imported.controls} controls,
				{imported.slots} slots.
			</p>
		{/if}
	</form>
</section>

{#each data.studies as study (study.summary.studyId)}
	<section class="mt-8" aria-labelledby="study-{study.summary.studyId}">
		<h2 class="h3" id="study-{study.summary.studyId}">{study.summary.studyId}</h2>
		<p class="mt-1">
			{study.summary.items} items, {study.summary.controls} controls, {study.summary.slots} slots ({study
				.summary.mapped} with an account), {study.summary.reviews} answers.
		</p>
		<p class="mt-2 flex gap-4">
			<a class="anchor" href={exportLink(study.summary.studyId, 'csv')}>Export answers (CSV)</a>
			<a class="anchor" href={exportLink(study.summary.studyId, 'json')}
				>Export answers and slots (JSON)</a
			>
		</p>

		<div class="table-wrap mt-4">
			<table class="table" aria-label="Slots of {study.summary.studyId}">
				<thead>
					<tr>
						<th>Slot</th>
						<th>Reviewer</th>
						<th>Consented</th>
						<th>Answered</th>
						<th>Minutes left</th>
						<th>Last activity</th>
						<th>Idle</th>
					</tr>
				</thead>
				<tbody>
					{#each study.slots as slot (slot.slot)}
						<tr>
							<td>{slot.slot}</td>
							<td>
								<form
									method="POST"
									action="?/map"
									use:enhance
									class="flex flex-wrap items-center gap-2"
								>
									<input type="hidden" name="studyId" value={study.summary.studyId} />
									<input type="hidden" name="slot" value={slot.slot} />
									<select
										class="select w-auto"
										name="userId"
										value={slot.userId ?? ''}
										aria-label="Reviewer for {slot.slot}"
									>
										<option value="">No account</option>
										{#each data.reviewers as reviewer (reviewer.id)}
											<option value={reviewer.id}>{reviewer.name} ({reviewer.email})</option>
										{/each}
									</select>
									<button class="btn preset-tonal" type="submit">Save {slot.slot}</button>
									{#if succeeded('map', slot.slot)}<span role="status">Saved</span>{/if}
									<FieldErrors messages={errorsFor('map', slot.slot)?.form} />
								</form>
							</td>
							<td>{slot.consented ? 'Yes' : 'No'}</td>
							<td>{slot.reviews} of {slot.items}{slot.finished ? ', finished' : ''}</td>
							<td>{slot.minutesLeft}</td>
							<td>{slot.lastActivity ? dateFormat.format(slot.lastActivity) : 'None'}</td>
							<td>
								{slot.idleDays} days
								{#if slot.canReassign}
									<form method="POST" action="?/reassign" use:enhance class="mt-1">
										<input type="hidden" name="studyId" value={study.summary.studyId} />
										<input type="hidden" name="slot" value={slot.slot} />
										<button class="btn btn-sm preset-tonal" type="submit">
											Reassign {slot.slot}
										</button>
									</form>
								{/if}
								{#if succeeded('reassign', slot.slot) && moved}
									<p role="status">Moved {moved.moved}, kept {moved.kept}</p>
								{/if}
								<FieldErrors messages={errorsFor('reassign', slot.slot)?.form} />
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		<details class="mt-6">
			<summary class="font-semibold">Items ({study.items.length})</summary>
			<div class="table-wrap mt-2">
				<table class="table" aria-label="Items of {study.summary.studyId}">
					<thead>
						<tr>
							<th>Program</th>
							<th>Model</th>
							<th>Kind</th>
							<th>Tier</th>
							<th>Seen</th>
						</tr>
					</thead>
					<tbody>
						{#each study.items as item (item.id)}
							<tr>
								<td>
									<a
										class="anchor"
										href={resolve('/(protected)/admin/study/items/[itemId]', { itemId: item.id })}
										>{item.programId}</a
									>
								</td>
								<td>{item.modelId}</td>
								<td>{item.kind}</td>
								<td>{item.tier}</td>
								<td>{item.seen ? 'Seen' : 'Fresh'}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</details>
	</section>
{:else}
	<p class="mt-8">No study has been imported yet.</p>
{/each}
