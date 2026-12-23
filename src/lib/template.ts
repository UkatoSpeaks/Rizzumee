// The user's email template. The body is used exactly as saved: only the placeholders are filled.

export const PLACEHOLDERS = ['first_name', 'company', 'opening'] as const;

export const DEFAULT_SUBJECT = 'Internship at {company}';
export const DEFAULT_BODY =
	'Hi {first_name},\n\n{opening}\n\nI am a final-year student looking for an AI or full-stack internship. My resume is attached, with links to Kavach and ApplyAI.\n\nIf there is room for an intern on your team, I would be glad to talk. Even a short no helps.\n\nThanks for reading,\nYour name';

export interface TemplateVars {
	firstName: string;
	company: string;
	opening?: string;
}

export function firstName(fullName: string): string {
	return fullName.trim().split(/\s+/)[0] ?? '';
}

/** Fills {first_name} and {company}; {opening} too when given. */
export function fill(template: string, v: TemplateVars): string {
	// Function replacers: a "$&" or "$$" in a name or opening would otherwise be read as a pattern.
	let out = template
		.replaceAll('{first_name}', () => v.firstName)
		.replaceAll('{company}', () => v.company);
	const opening = v.opening;
	if (opening !== undefined) out = out.replaceAll('{opening}', () => opening);
	return out;
}

/** Problems with a template the user is about to save, for the Settings form. */
export function templateProblems(subject: string, body: string): string[] {
	const problems: string[] = [];
	if (!subject.trim()) problems.push('Add a subject.');
	const count = body.split('{opening}').length - 1;
	if (count !== 1) problems.push('The body needs {opening} exactly once, where the AI lines go.');
	const unknown = [...`${subject} ${body}`.matchAll(/\{([a-z_]+)\}/gi)]
		.map((m) => m[1])
		.filter((p) => !(PLACEHOLDERS as readonly string[]).includes(p));
	for (const p of new Set(unknown))
		problems.push(`{${p}} is not a placeholder. Use {first_name}, {company} or {opening}.`);
	return problems;
}

/** The body split around {opening}, so the Review screen can edit each part. */
export interface BodyParts {
	/** Text before the opening ("Hi Riya,"), without the blank lines that follow it. */
	greeting: string;
	sepBefore: string;
	sepAfter: string;
	/** Text after the opening, without the blank lines before it. */
	rest: string;
}

export function splitBody(filledBody: string): BodyParts {
	const at = filledBody.indexOf('{opening}');
	const before = at === -1 ? '' : filledBody.slice(0, at);
	const after = at === -1 ? `\n\n${filledBody}` : filledBody.slice(at + '{opening}'.length);
	const greeting = before.trimEnd();
	const rest = after.trimStart();
	return {
		greeting,
		sepBefore: before.slice(greeting.length),
		sepAfter: after.slice(0, after.length - rest.length),
		rest
	};
}

/** The exact text that gets approved: the parts joined back the way the template had them. */
export function composeBody(p: BodyParts, opening: string): string {
	return `${p.greeting}${p.sepBefore}${opening.trim()}${p.sepAfter}${p.rest}`;
}

/**
 * The follow-up body: the greeting, the follow-up line, and the sign-off from the user's own
 * template (its last paragraph), so the user's words and name stay theirs.
 */
export function followUpTemplate(body: string): string {
	const paragraphs = body.split(/\n\s*\n/);
	const signOff = paragraphs.length > 2 ? paragraphs.at(-1)?.trim() : '';
	return `Hi {first_name},\n\n{opening}${signOff ? `\n\n${signOff}` : ''}`;
}
