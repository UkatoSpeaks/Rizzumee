<script lang="ts">
	import { untrack } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import PageHead from '#lib/components/PageHead.svelte';
	import { fill, templateProblems } from '#lib/template.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Editable copies; the saved values only change when the form is saved.
	let subject = $state(untrack(() => data.settings?.subjectTemplate ?? ''));
	let body = $state(untrack(() => data.settings?.bodyTemplate ?? ''));
	let linkedin = $state(untrack(() => data.settings?.linkedinTemplate ?? ''));
	let saving = $state<string | null>(null);

	const SAMPLE = {
		firstName: 'Riya',
		company: 'Example Labs',
		opening:
			'I saw that Example Labs reads shipping forms with AI. I built ApplyAI, which reads resumes, so the problem feels familiar.',
		role: 'AI Engineer Intern',
		usefulPoint:
			'Your forms pipeline reads scanned documents, and I have built LLM extraction that checks each field before saving it.'
	};
	const problems = $derived([
		...templateProblems(subject, body),
		...templateProblems('LinkedIn', linkedin).map((p) => `LinkedIn note: ${p}`)
	]);
	const changed = $derived(
		subject !== data.settings?.subjectTemplate ||
			body !== data.settings?.bodyTemplate ||
			linkedin !== data.settings?.linkedinTemplate
	);

	const problemsFor = (name: string) =>
		form && 'problems' in form && form.form === name ? (form.problems as string[]) : [];
	const savedFor = (name: string) => form && 'saved' in form && form.form === name;

	/** Shows "Saving…" while a form posts, and keeps typed text after it saves. */
	const submit = (name: string) => () => {
		saving = name;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			saving = null;
		};
	};
</script>

<svelte:head><title>Settings | Rizzume</title></svelte:head>

{#snippet feedback(name: string, ok: string)}
	{#each problemsFor(name) as p (p)}
		<p class="text-sm" role="alert"><span class="font-medium">Not saved.</span> {p}</p>
	{/each}
	{#if savedFor(name)}
		<p class="text-sm font-medium text-green" role="status">{ok}</p>
	{/if}
{/snippet}

<div class="flex flex-1 flex-col">
	<PageHead title="Settings" line="Your template, resume and daily limit." />

	<div class="mx-auto w-full max-w-app flex-1 border-x">
		{#if data.loadError || !data.settings}
			<div class="px-4 py-12 lg:px-8" role="alert">
				<h2 class="heading-panel min-w-0 break-words">Settings did not load</h2>
				<p class="mt-3 max-w-[52ch] text-lg">
					The database did not answer. Start it with docker compose up -d, then try again.
				</p>
				<Button href={resolve('/settings')} variant="outline" class="mt-6">Try again</Button>
			</div>
		{:else}
			<!-- Template -->
			<section class="grid border-b lg:grid-cols-2" aria-labelledby="tpl-title">
				<form
					method="POST"
					action="?/template"
					class="grid content-start gap-4 px-4 py-6 lg:border-r lg:px-8"
					{@attach fromAction(enhance, () => submit('template'))}
				>
					<div>
						<h2 id="tpl-title" class="text-lg font-medium">My email template</h2>
						<p class="mt-1 text-sm text-muted">
							Used exactly as you save it. <code>{'{first_name}'}</code>,
							<code>{'{company}'}</code>, <code>{'{role}'}</code>, <code>{'{useful_point}'}</code>
							and
							<code>{'{opening}'}</code> are filled in. The AI writes only the opening and the
							useful point; a line with an empty <code>{'{useful_point}'}</code> is left out. Put
							<code>**two stars**</code> around words to make them bold, and links stay clickable, when
							you use Copy email and paste into Gmail.
						</p>
					</div>
					<label class="grid gap-1">
						<span class="font-medium">Subject</span>
						<input class="field" name="subject" type="text" bind:value={subject} />
					</label>
					<label class="grid gap-1">
						<span class="font-medium">Body</span>
						<textarea class="field body py-2" name="body" rows="12" bind:value={body}></textarea>
					</label>
					<label class="grid gap-1">
						<span class="font-medium">LinkedIn note</span>
						<span class="text-sm text-muted">
							Used when no email is found. LinkedIn notes must stay under 300 characters with the
							opening.
						</span>
						<textarea class="field body py-2" name="linkedin" rows="3" bind:value={linkedin}
						></textarea>
					</label>
					{#if problems.length > 0}
						<ul class="grid gap-1 text-sm" aria-live="polite">
							{#each problems as p (p)}<li>{p}</li>{/each}
						</ul>
					{/if}
					{@render feedback('template', 'Template saved.')}
					<div>
						<Button
							type="submit"
							variant="primary"
							disabled={problems.length > 0 || !changed || saving === 'template'}
						>
							{saving === 'template' ? 'Saving…' : 'Save template'}
						</Button>
					</div>
				</form>

				<div class="bg-desk px-4 py-6 lg:px-8">
					<h3 class="label">Preview</h3>
					<p class="mt-1 text-sm text-muted">
						With a made-up founder, company and opening. Updates as you type.
					</p>
					<article
						class="mt-3 rounded-panel border bg-sheet px-4 py-3 sm:px-6"
						aria-label="Preview"
					>
						<p class="border-b pb-2 text-sm">
							<span class="text-muted">Subject</span>
							<span class="ml-2 font-medium break-words">{fill(subject, SAMPLE)}</span>
						</p>
						<p class="pt-3 text-md leading-relaxed break-words whitespace-pre-wrap">
							{fill(body, SAMPLE)}
						</p>
					</article>
				</div>
			</section>

			<!-- About me -->
			<section class="grid border-b lg:grid-cols-2" aria-labelledby="me-title">
				<form
					method="POST"
					action="?/profile"
					class="grid content-start gap-4 px-4 py-6 lg:border-r lg:px-8"
					{@attach fromAction(enhance, () => submit('profile'))}
				>
					<h2 id="me-title" class="text-lg font-medium">About me</h2>
					<label class="grid gap-1">
						<span class="font-medium">My skills summary</span>
						<span class="text-sm text-muted">
							One or two lines the AI may use. Never put your phone or email here.
						</span>
						<textarea class="field py-2" name="skillsSummary" rows="3" maxlength="600"
							>{data.settings.skillsSummary}</textarea
						>
					</label>
					<label class="grid max-w-48 gap-1">
						<span class="font-medium">Daily limit</span>
						<input
							class="field"
							name="dailyLimit"
							type="number"
							min="1"
							max="50"
							value={data.settings.dailyLimit}
						/>
					</label>
					{@render feedback('profile', 'Saved.')}
					<div>
						<Button type="submit" variant="primary" disabled={saving === 'profile'}>
							{saving === 'profile' ? 'Saving…' : 'Save'}
						</Button>
					</div>
				</form>

				<div class="grid content-start gap-4 px-4 py-6 lg:px-8">
					<h2 class="text-lg font-medium">Resume</h2>
					{#if data.settings.resumeFileName && data.resumeOnDisk}
						<p>
							<span class="font-medium">{data.settings.resumeFileName}</span>
							<span class="text-sm text-muted">
								is offered as "Download resume" on Check emails.
							</span>
						</p>
					{:else if data.settings.resumeFileName}
						<p class="text-sm" role="alert">The saved resume file is missing. Upload it again.</p>
					{:else}
						<p class="text-sm text-muted">No resume yet. Upload a PDF, at most 5 MB.</p>
					{/if}
					<form
						method="POST"
						action="?/resume"
						enctype="multipart/form-data"
						class="flex flex-wrap items-center gap-3"
						{@attach fromAction(enhance, () => submit('resume'))}
					>
						<input
							class="text-sm"
							type="file"
							name="resume"
							accept="application/pdf,.pdf"
							aria-label="Resume PDF"
							required
						/>
						<Button type="submit" variant="outline" size="sm" disabled={saving === 'resume'}>
							{saving === 'resume' ? 'Uploading…' : 'Upload'}
						</Button>
					</form>
					{#if data.settings.resumeFileName}
						<form
							method="POST"
							action="?/removeResume"
							{@attach fromAction(enhance, () => submit('resume'))}
						>
							<Button type="submit" variant="quiet" size="sm" class="px-0">Remove resume</Button>
						</form>
					{/if}
					{@render feedback('resume', 'Resume updated.')}
				</div>
			</section>
		{/if}

		<!-- Connections: read from .env on the server; only yes or no reaches this page. -->
		<section class="px-4 py-6 lg:px-8" aria-labelledby="conn-title">
			<h2 id="conn-title" class="text-lg font-medium">Connections</h2>
			<p class="mt-1 text-sm text-muted">
				Read from the .env file. Connected means the keys are there; they are not shown here.
			</p>
			<ul class="mt-4 grid gap-px border bg-line sm:grid-cols-2 lg:grid-cols-4">
				{#each data.connections as c (c.name)}
					<li class="bg-paper px-4 py-3">
						<p class="font-medium">{c.name}</p>
						{#if c.connected}
							<p class="text-sm font-medium text-green">Connected</p>
						{:else}
							<p class="text-sm">Not connected</p>
							<p class="mt-1 text-label break-words text-muted">Missing {c.missing.join(', ')}</p>
						{/if}
					</li>
				{/each}
			</ul>
			<p class="mt-3 text-sm">
				Rizzume never sends email and never reads your mailbox. You send from your own Gmail.
			</p>
		</section>

		{#if data.settings}
			<section class="grid border-t lg:grid-cols-2" aria-labelledby="budget-title">
				<div class="px-4 py-6 lg:border-r lg:px-8">
					<h2 id="budget-title" class="text-lg font-medium">Free tier budget</h2>
					<p class="mt-1 text-sm text-muted">
						Fixed in code: Apify stops at $4.50 a month and $0.02 a lookup, Skrapp at 50 credits a
						month. When a figure cannot be read, nothing is spent.
					</p>
					<ul class="mt-3 grid gap-1">
						{#each data.budget as b (b.name)}
							<li class={b.warn ? 'font-medium' : ''}>
								{b.text}{#if b.warn && !b.error}. Over 80% used.{/if}
								{#if b.error}<span class="block text-sm font-normal text-muted">
										{b.error}
									</span>{/if}
							</li>
						{/each}
						{#each data.ai as a (a.name)}
							<li class={a.used >= a.limit * 0.8 ? 'font-medium' : ''}>
								{a.name}: {a.used} of {a.limit} free requests in the last 24 hours
							</li>
						{/each}
					</ul>
				</div>
				<form
					method="POST"
					action="?/finders"
					class="grid content-start gap-3 px-4 py-6 lg:px-8"
					{@attach fromAction(enhance, () => submit('finders'))}
				>
					<h2 class="text-lg font-medium">Email finders</h2>
					<p class="text-sm text-muted">
						Tried in this order. The first verified email stops the search.
					</p>
					{#each data.finders as f (f.name)}
						<label class="flex items-center gap-3">
							<input
								type="checkbox"
								name="on"
								value={f.name}
								class="size-4 accent-ink"
								checked={f.enabled}
								disabled={f.name === 'site'}
							/>
							<span>{f.label}</span>
							{#if !f.configured}<span class="text-sm text-muted">not connected</span>{/if}
						</label>
					{/each}
					{@render feedback('finders', 'Saved.')}
					<div>
						<Button type="submit" variant="outline" size="sm" disabled={saving === 'finders'}>
							{saving === 'finders' ? 'Saving…' : 'Save finders'}
						</Button>
					</div>
				</form>
			</section>
		{/if}
	</div>
</div>

<style>
	.field {
		width: 100%;
		min-height: 40px;
		padding-inline: 12px;
		border: 1px solid var(--color-line-strong);
		border-radius: var(--radius-panel);
		background: var(--color-sheet);
		color: var(--color-ink);
	}
	.field:focus-visible {
		outline: 2px solid var(--color-ink);
		outline-offset: 2px;
	}
	.body {
		font-size: var(--text-md);
		line-height: 1.6;
		resize: vertical;
	}
	code {
		font-size: 0.9em;
		padding-inline: 3px;
		border-radius: 3px;
		background: var(--color-sand);
	}
</style>
