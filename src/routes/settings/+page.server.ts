import { fail } from '@sveltejs/kit';
import { existsSync } from 'node:fs';
import { z } from 'zod';
import { connections } from '#lib/server/config.js';
import { aiUsageToday } from '#lib/server/ai/index.js';
import { ALL_FINDERS, budgetLines } from '#lib/server/finders/index.js';
import { getSettings, saveSettings } from '#lib/server/db/queries.js';
import {
	removeResume,
	RESUME_PATH,
	resumeProblem,
	safeFileName,
	saveResume
} from '#lib/server/resume.js';
import { templateProblems } from '#lib/template.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const conns = connections();
	try {
		const [settings, budget, ai] = await Promise.all([
			getSettings(),
			budgetLines(),
			aiUsageToday()
		]);
		// A name in the DB without the file means the file was deleted by hand.
		const resumeOnDisk = existsSync(RESUME_PATH);
		const finders = ALL_FINDERS.map((f) => ({
			name: f.name,
			label: f.label,
			configured: f.isConfigured(),
			enabled: !settings.disabledFinders.includes(f.name)
		}));
		return { settings, resumeOnDisk, connections: conns, budget, ai, finders, loadError: false };
	} catch (e) {
		console.error('Settings did not load:', e instanceof Error ? e.message : e);
		return {
			settings: null,
			resumeOnDisk: false,
			connections: conns,
			budget: [],
			ai: [],
			finders: [],
			loadError: true
		};
	}
};

const profile = z.object({
	skillsSummary: z.string().trim().max(600, 'Keep the skills summary under 600 characters.'),
	dailyLimit: z.coerce
		.number({ error: 'The daily limit must be a number.' })
		.int('The daily limit must be a whole number.')
		.min(1, 'The daily limit must be at least 1.')
		.max(50, 'Keep the daily limit at 50 or less.')
});

const text = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v : '');

export const actions: Actions = {
	template: async ({ request }) => {
		const form = await request.formData();
		// The body is saved exactly as typed: no trimming, so spacing stays the user's.
		const subject = text(form.get('subject')).trim();
		const body = text(form.get('body')).replace(/\r\n/g, '\n');
		const linkedin = text(form.get('linkedin')).replace(/\r\n/g, '\n');
		const problems = [
			...templateProblems(subject, body),
			...templateProblems('LinkedIn', linkedin).map((p) => `LinkedIn note: ${p}`)
		];
		if (problems.length > 0) return fail(400, { form: 'template', problems });
		await saveSettings({
			subjectTemplate: subject,
			bodyTemplate: body,
			linkedinTemplate: linkedin
		});
		return { form: 'template', saved: true };
	},
	profile: async ({ request }) => {
		const form = await request.formData();
		const parsed = profile.safeParse({
			skillsSummary: text(form.get('skillsSummary')),
			dailyLimit: text(form.get('dailyLimit'))
		});
		if (!parsed.success)
			return fail(400, { form: 'profile', problems: parsed.error.issues.map((i) => i.message) });
		await saveSettings(parsed.data);
		return { form: 'profile', saved: true };
	},
	resume: async ({ request }) => {
		const file = (await request.formData()).get('resume');
		if (!(file instanceof File))
			return fail(400, { form: 'resume', problems: ['Choose a PDF file.'] });
		const bytes = new Uint8Array(await file.arrayBuffer());
		const problem = resumeProblem(bytes);
		if (problem) return fail(400, { form: 'resume', problems: [problem] });
		await saveResume(bytes);
		await saveSettings({ resumeFileName: safeFileName(file.name) });
		return { form: 'resume', saved: true };
	},
	finders: async ({ request }) => {
		const on = new Set((await request.formData()).getAll('on').map(String));
		// The site finder is free, so only the paid-capable ones can be switched off here.
		const off = ALL_FINDERS.filter((f) => f.name !== 'site' && !on.has(f.name)).map((f) => f.name);
		await saveSettings({ disabledFinders: off });
		return { form: 'finders', saved: true };
	},
	removeResume: async () => {
		await removeResume();
		await saveSettings({ resumeFileName: null });
		return { form: 'resume', saved: true };
	}
};
