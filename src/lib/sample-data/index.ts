// Fictional sample data for Phase 1 (frontend only). Every company, person and link here is made up.
import type { Draft, SentEntry, Settings, Startup } from '#lib/types/index.js';

const DAY = 24 * 60 * 60 * 1000;
// Dates are relative to page load so the sample data never goes stale.
const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString();
const minutesAgo = (n: number) => new Date(Date.now() - n * 60 * 1000).toISOString();

export const startups: Startup[] = [
	{
		id: 'lumen-ledger',
		name: 'Lumen Ledger',
		domain: 'lumenledger.example.com',
		description: 'Bookkeeping that closes your month while you sleep.',
		round: 'Seed',
		amountUsd: 3_200_000,
		fundedAt: daysAgo(12),
		location: 'Bengaluru',
		score: 86,
		reasons: [
			{ text: 'AI is the product, not a feature', fits: true },
			{ text: 'Seed round, 12 days ago', fits: true },
			{ text: 'Team of about 9', fits: true },
			{ text: 'Hiring two engineers, remote is fine', fits: true }
		],
		sourceName: 'Ledger Weekly (sample)',
		sourceUrl: 'https://news.example.com/lumen-ledger-seed',
		status: 'new'
	},
	{
		id: 'tiny-lantern',
		name: 'Tiny Lantern Robotics and Applied Warehouse Intelligence Co.',
		domain: 'tinylantern.example.com',
		description: 'Small robots that count stock on warehouse shelves at night.',
		round: 'Series A',
		amountUsd: 11_000_000,
		fundedAt: daysAgo(25),
		location: 'Pune',
		score: 71,
		reasons: [
			{ text: 'Series A, 25 days ago', fits: true },
			{ text: 'Vision models sit at the core', fits: true },
			{ text: 'Team of about 60, so a founder may not reply', fits: false },
			{ text: 'Most open roles are hardware', fits: false }
		],
		sourceName: 'Factory Floor News (sample)',
		sourceUrl: 'https://news.example.com/tiny-lantern-series-a',
		status: 'new'
	},
	{
		id: 'quillpond',
		name: 'Quillpond',
		domain: 'quillpond.example.com',
		description: 'Turns messy meeting notes into tidy project updates.',
		round: 'Pre-seed',
		amountUsd: null,
		fundedAt: daysAgo(8),
		location: 'Remote, India and EU',
		score: 78,
		reasons: [
			{ text: 'AI writing product', fits: true },
			{ text: 'Team of 4, the founders read every email', fits: true },
			{ text: 'Remote first', fits: true },
			{ text: 'Amount not disclosed', fits: false },
			{ text: 'No careers page yet', fits: false }
		],
		sourceName: 'Founder Notes (sample)',
		sourceUrl: 'https://news.example.com/quillpond-pre-seed',
		status: 'new'
	},
	{
		id: 'paperkite',
		name: 'Paperkite',
		domain: 'paperkite.example.com',
		description: 'An API that reads shipping documents and fills in customs forms.',
		round: 'Seed',
		amountUsd: 4_500_000,
		fundedAt: daysAgo(19),
		location: 'Gurugram',
		score: 81,
		reasons: [
			{ text: 'Document AI with a public API', fits: true },
			{ text: 'Seed round, 19 days ago', fits: true },
			{ text: 'Careers page lists a full-stack role', fits: true },
			{ text: 'Office only, no remote mention', fits: false }
		],
		sourceName: 'Trade Desk Daily (sample)',
		sourceUrl: 'https://news.example.com/paperkite-seed',
		status: 'new'
	},
	{
		id: 'mossgrid',
		name: 'Mossgrid',
		domain: 'mossgrid.example.com',
		description: 'Energy meters and dashboards for small factories.',
		round: 'Seed',
		amountUsd: 1_800_000,
		fundedAt: daysAgo(51),
		location: 'Ahmedabad',
		score: 34,
		reasons: [
			{ text: 'Seed round', fits: true },
			{ text: 'Mostly sensors and hardware, little AI', fits: false },
			{ text: 'Funded 51 days ago, close to the 60 day cutoff', fits: false },
			{ text: 'Not hiring right now', fits: false }
		],
		sourceName: 'Plant Ops Journal (sample)',
		sourceUrl: 'https://news.example.com/mossgrid-seed',
		status: 'new'
	},
	{
		id: 'brightfold',
		name: 'Brightfold',
		domain: 'brightfold.example.com',
		description: 'Interview scheduling for small hiring teams.',
		round: 'Seed',
		amountUsd: 2_400_000,
		fundedAt: daysAgo(16),
		location: 'Hyderabad',
		score: 83,
		reasons: [
			{ text: 'AI scheduling assistant', fits: true },
			{ text: 'Seed round, 16 days ago', fits: true },
			{ text: 'Team of about 7', fits: true }
		],
		sourceName: 'Hiring Stack (sample)',
		sourceUrl: 'https://news.example.com/brightfold-seed',
		status: 'drafted'
	},
	{
		id: 'otterbase',
		name: 'Otterbase',
		domain: 'otterbase.example.com',
		description: 'A database for tracking lab samples from fridge to report.',
		round: 'Series A',
		amountUsd: 8_000_000,
		fundedAt: daysAgo(30),
		location: 'Chennai',
		score: 74,
		reasons: [
			{ text: 'Series A, 30 days ago', fits: true },
			{ text: 'Uses AI to read lab notes', fits: true },
			{ text: 'Team of about 40', fits: false }
		],
		sourceName: 'Lab Bench Wire (sample)',
		sourceUrl: 'https://news.example.com/otterbase-series-a',
		status: 'drafted'
	},
	{
		id: 'saltwire',
		name: 'Saltwire',
		domain: 'saltwire.example.com',
		description: 'A support inbox that drafts replies from your own docs.',
		round: 'Seed',
		amountUsd: 3_000_000,
		fundedAt: daysAgo(22),
		location: 'Remote',
		score: 80,
		reasons: [
			{ text: 'AI is the product', fits: true },
			{ text: 'Seed round, 22 days ago', fits: true },
			{ text: 'Remote first', fits: true }
		],
		sourceName: 'Support Ops Digest (sample)',
		sourceUrl: 'https://news.example.com/saltwire-seed',
		status: 'drafted'
	}
];

export const drafts: Draft[] = [
	{
		id: 'draft-brightfold',
		startupId: 'brightfold',
		contact: {
			name: 'Rhea Castellan',
			role: 'Co-founder and CTO',
			email: 'rhea.castellan@example.com',
			verified: true,
			emailSource: 'Listed on the team page'
		},
		subject: 'Internship at Brightfold',
		opening:
			'I read that Brightfold now books interviews across three time zones without a single back and forth email. I like problems where the hard part is hidden from the user, and I would love to help build the next one.',
		facts: [
			{
				text: 'Books interviews across three time zones without a single back and forth email.',
				sourceUrl: 'https://brightfold.example.com/product',
				sourceName: 'Brightfold product page',
				quote: 'books interviews across three time zones without a single back and forth email'
			},
			{
				text: 'Raised a seed round to grow the engineering team.',
				sourceUrl: 'https://news.example.com/brightfold-seed',
				sourceName: 'Hiring Stack (sample)',
				quote: 'raised a seed round to grow the engineering team'
			}
		],
		rewrites: [
			'Congrats, I saw Brightfold raised a seed round to grow the engineering team. Your product books interviews across three time zones without a single back and forth email, and that is the kind of quiet, hard problem I want to work on.',
			'Brightfold books interviews across three time zones without a single back and forth email, which sounds simple and clearly is not. I would like to help on that as an intern.'
		]
	},
	{
		id: 'draft-otterbase',
		startupId: 'otterbase',
		contact: {
			name: 'Tomas Ferreira',
			role: 'Engineering lead',
			email: 'tomas.ferreira@example.com',
			verified: false,
			emailSource: 'Guessed from the name pattern, not checked'
		},
		subject: 'Full-stack intern for Otterbase?',
		opening:
			'Your careers page says the team is rebuilding the sample timeline view this quarter. I have been building data-heavy interfaces in SvelteKit and would like to help with that work.',
		facts: [
			{
				text: 'Rebuilding the sample timeline view this quarter.',
				sourceUrl: 'https://otterbase.example.com/careers',
				sourceName: 'Otterbase careers page',
				quote: 'rebuilding the sample timeline view this quarter'
			},
			{
				text: 'Raised a Series A to expand to more labs.',
				sourceUrl: 'https://news.example.com/otterbase-series-a',
				sourceName: 'Lab Bench Wire (sample)',
				quote: null
			}
		],
		rewrites: [
			'I saw that Otterbase is rebuilding the sample timeline view this quarter. Timeline views full of data are what I like building most, and I would be glad to help as an intern.'
		]
	},
	{
		id: 'draft-saltwire',
		startupId: 'saltwire',
		contact: {
			name: 'Ishaan Mehra',
			role: 'Founder',
			email: 'ishaan.mehra@example.com',
			verified: true,
			emailSource: 'Hunter (sample)'
		},
		subject: 'An intern who has built with LLMs',
		opening:
			'Saltwire drafts support replies from a team’s own docs. I built ApplyAI, which drafts job applications from a resume, so I have run into the same problem of keeping answers grounded.',
		facts: [
			{
				text: 'Drafts support replies using only the customer’s own docs.',
				sourceUrl: 'https://saltwire.example.com',
				sourceName: 'Saltwire home page',
				quote: 'drafts support replies from a team’s own docs'
			}
		],
		rewrites: [
			'I like that Saltwire drafts support replies from a team’s own docs instead of guessing. Keeping AI answers grounded is the problem I worked on in ApplyAI.'
		]
	}
];

// shortcut: sample sends are a few minutes old, so near midnight IST they may count as yesterday. Real data replaces this in Phase 2.
export const sentLog: SentEntry[] = [
	{ draftId: 'sample-sent-1', sentAt: minutesAgo(15) },
	{ draftId: 'sample-sent-2', sentAt: minutesAgo(40) },
	{ draftId: 'sample-sent-3', sentAt: minutesAgo(55) }
];

export const settings: Settings = {
	dailyLimit: 10,
	dryRun: true,
	template:
		'I am a final-year student looking for an AI or full-stack internship. My resume is attached, with links to Kavach and ApplyAI.\n\nIf there is room for an intern on your team, I would be glad to talk. Even a short no helps.\n\nThanks for reading,\nYour name',
	resumeFileName: 'resume.pdf'
};
