// A small robots.txt reader: the groups for our agent or "*", longest matching rule wins.

export const USER_AGENT = 'RizzumeBot/0.1 (personal research tool)';
const AGENT_TOKEN = 'rizzumebot';

interface Rule {
	allow: boolean;
	path: string;
}

export function parseRobots(text: string): Rule[] {
	const groups: { agents: string[]; rules: Rule[] }[] = [];
	let current: { agents: string[]; rules: Rule[] } | null = null;
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.replace(/#.*/, '').trim();
		const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
		if (!m) continue;
		const key = m[1].toLowerCase();
		const value = m[2].trim();
		if (key === 'user-agent') {
			if (!current || current.rules.length > 0) {
				current = { agents: [], rules: [] };
				groups.push(current);
			}
			current.agents.push(value.toLowerCase());
		} else if ((key === 'allow' || key === 'disallow') && current) {
			// An empty Disallow allows everything, so it adds no rule.
			if (value) current.rules.push({ allow: key === 'allow', path: value });
		}
	}
	const ours = groups.filter((g) => g.agents.some((a) => a !== '*' && AGENT_TOKEN.includes(a)));
	const chosen = ours.length > 0 ? ours : groups.filter((g) => g.agents.includes('*'));
	return chosen.flatMap((g) => g.rules);
}

function matches(rulePath: string, path: string): boolean {
	const anchored = rulePath.endsWith('$');
	const pattern = (anchored ? rulePath.slice(0, -1) : rulePath)
		.split('*')
		.map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
		.join('.*');
	return new RegExp(`^${pattern}${anchored ? '$' : ''}`).test(path);
}

export function isAllowed(rules: Rule[], pathWithQuery: string): boolean {
	let best: Rule | null = null;
	for (const r of rules) {
		if (!matches(r.path, pathWithQuery)) continue;
		if (
			!best ||
			r.path.length > best.path.length ||
			(r.path.length === best.path.length && r.allow)
		)
			best = r;
	}
	return best ? best.allow : true;
}
