// Fictional sample data, loaded only by `pnpm db:seed` and used by tests. Every company, person and link is made up.
import type { Draft, Startup } from '#lib/types/index.js';

const DAY = 24 * 60 * 60 * 1000;
// Dates are relative to page load so the sample data never goes stale.
const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString();

export const startups: Startup[] = [
	{
		id: 'lumen-ledger',
		name: 'Lumen Ledger',
		domain: 'lumenledger.example.com',
		linkedinUrl: null,
		description: 'Bookkeeping that closes your month while you sleep.',
		round: 'Seed',
		amountText: null,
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
		status: 'new',
		decidedAt: null,
		researchedAt: daysAgo(1),
		lastError: null,
		chosenContactId: null,
		pitchRole: null,
		usefulPoint: null,
		isSample: true
	},
	{
		id: 'tiny-lantern',
		name: 'Tiny Lantern Robotics and Applied Warehouse Intelligence Co.',
		domain: 'tinylantern.example.com',
		linkedinUrl: null,
		description: 'Small robots that count stock on warehouse shelves at night.',
		round: 'Series A',
		amountText: null,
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
		status: 'new',
		decidedAt: null,
		researchedAt: daysAgo(1),
		lastError: null,
		chosenContactId: null,
		pitchRole: null,
		usefulPoint: null,
		isSample: true
	},
	{
		id: 'quillpond',
		name: 'Quillpond',
		domain: 'quillpond.example.com',
		linkedinUrl: null,
		description: 'Turns messy meeting notes into tidy project updates.',
		round: 'Pre-seed',
		amountText: null,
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
		status: 'new',
		decidedAt: null,
		researchedAt: daysAgo(1),
		lastError: null,
		chosenContactId: null,
		pitchRole: null,
		usefulPoint: null,
		isSample: true
	},
	{
		id: 'paperkite',
		name: 'Paperkite',
		domain: 'paperkite.example.com',
		linkedinUrl: null,
		description: 'An API that reads shipping documents and fills in customs forms.',
		round: 'Seed',
		amountText: null,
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
		status: 'new',
		decidedAt: null,
		researchedAt: daysAgo(1),
		lastError: null,
		chosenContactId: null,
		pitchRole: null,
		usefulPoint: null,
		isSample: true
	},
	{
		id: 'mossgrid',
		name: 'Mossgrid',
		domain: 'mossgrid.example.com',
		linkedinUrl: null,
		description: 'Energy meters and dashboards for small factories.',
		round: 'Seed',
		amountText: null,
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
		status: 'new',
		decidedAt: null,
		researchedAt: daysAgo(1),
		lastError: null,
		chosenContactId: null,
		pitchRole: null,
		usefulPoint: null,
		isSample: true
	},
	{
		id: 'brightfold',
		name: 'Brightfold',
		domain: 'brightfold.example.com',
		linkedinUrl: null,
		description: 'Interview scheduling for small hiring teams.',
		round: 'Seed',
		amountText: null,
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
		status: 'drafted',
		decidedAt: null,
		researchedAt: daysAgo(1),
		lastError: null,
		chosenContactId: null,
		pitchRole: null,
		usefulPoint: null,
		isSample: true
	},
	{
		id: 'otterbase',
		name: 'Otterbase',
		domain: 'otterbase.example.com',
		linkedinUrl: null,
		description: 'A database for tracking lab samples from fridge to report.',
		round: 'Series A',
		amountText: null,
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
		status: 'drafted',
		decidedAt: null,
		researchedAt: daysAgo(1),
		lastError: null,
		chosenContactId: null,
		pitchRole: null,
		usefulPoint: null,
		isSample: true
	},
	{
		id: 'saltwire',
		name: 'Saltwire',
		domain: 'saltwire.example.com',
		linkedinUrl: null,
		description: 'A support inbox that drafts replies from your own docs.',
		round: 'Seed',
		amountText: null,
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
		status: 'drafted',
		decidedAt: null,
		researchedAt: daysAgo(1),
		lastError: null,
		chosenContactId: null,
		pitchRole: null,
		usefulPoint: null,
		isSample: true
	}
];

const startupById = (id: string) => startups.find((s) => s.id === id)!;

export const drafts: Draft[] = [
	{
		id: 'draft-brightfold',
		startupId: 'brightfold',
		contactId: 1,
		startup: startupById('brightfold'),
		people: [],
		company: 'Brightfold',
		isSample: true,
		type: 'first',
		channel: 'email',
		othersContacted: [],
		role: 'AI Engineer Intern',
		usefulPoint: '',
		contact: {
			name: 'Rhea Castellan',
			role: 'Co-founder and CTO',
			email: 'rhea.castellan@example.com',
			verified: true,
			verification: 'verified',
			linkedinUrl: 'https://www.linkedin.com/search/results/people/?keywords=sample',
			emailSource: 'Listed on the team page'
		},
		subject: 'Internship at Brightfold',
		opening:
			'I read that Brightfold now books interviews across three time zones without a single back and forth email. I like problems where the hard part is hidden from the user, and I would love to help build the next one.',
		facts: [
			{
				id: 1,
				text: 'Books interviews across three time zones without a single back and forth email.',
				sourceUrl: 'https://brightfold.example.com/product',
				sourceName: 'Brightfold product page',
				quote: 'books interviews across three time zones without a single back and forth email'
			},
			{
				id: 2,
				text: 'Raised a seed round to grow the engineering team.',
				sourceUrl: 'https://news.example.com/brightfold-seed',
				sourceName: 'Hiring Stack (sample)',
				quote: 'raised a seed round to grow the engineering team'
			}
		]
	},
	{
		id: 'draft-otterbase',
		startupId: 'otterbase',
		contactId: 2,
		startup: startupById('otterbase'),
		people: [],
		company: 'Otterbase',
		isSample: true,
		type: 'first',
		channel: 'email',
		othersContacted: [],
		role: 'AI Engineer Intern',
		usefulPoint: '',
		contact: {
			name: 'Tomas Ferreira',
			role: 'Engineering lead',
			email: 'tomas.ferreira@example.com',
			verified: false,
			verification: 'unverified',
			linkedinUrl: 'https://www.linkedin.com/search/results/people/?keywords=sample',
			emailSource: 'Guessed from the name pattern, not checked'
		},
		subject: 'Full-stack intern for Otterbase?',
		opening:
			'Your careers page says the team is rebuilding the sample timeline view this quarter. I have been building data-heavy interfaces in SvelteKit and would like to help with that work.',
		facts: [
			{
				id: 3,
				text: 'Rebuilding the sample timeline view this quarter.',
				sourceUrl: 'https://otterbase.example.com/careers',
				sourceName: 'Otterbase careers page',
				quote: 'rebuilding the sample timeline view this quarter'
			},
			{
				id: 4,
				text: 'Raised a Series A to expand to more labs.',
				sourceUrl: 'https://news.example.com/otterbase-series-a',
				sourceName: 'Lab Bench Wire (sample)',
				quote: null
			}
		]
	},
	{
		id: 'draft-saltwire',
		startupId: 'saltwire',
		contactId: 3,
		startup: startupById('saltwire'),
		people: [],
		company: 'Saltwire',
		isSample: true,
		type: 'first',
		channel: 'email',
		othersContacted: [],
		role: 'AI Engineer Intern',
		usefulPoint: '',
		contact: {
			name: 'Ishaan Mehra',
			role: 'Founder',
			email: 'ishaan.mehra@example.com',
			verified: true,
			verification: 'verified',
			linkedinUrl: 'https://www.linkedin.com/search/results/people/?keywords=sample',
			emailSource: 'Skrapp (sample)'
		},
		subject: 'An intern who has built with LLMs',
		opening:
			'Saltwire drafts support replies from a team’s own docs. I built ApplyAI, which drafts job applications from a resume, so I have run into the same problem of keeping answers grounded.',
		facts: [
			{
				id: 5,
				text: 'Drafts support replies using only the customer’s own docs.',
				sourceUrl: 'https://saltwire.example.com',
				sourceName: 'Saltwire home page',
				quote: 'drafts support replies from a team’s own docs'
			}
		]
	}
];

/** Extra people at sample startups, with no email looked up yet. */
export const samplePeople = [
	{ startupId: 'brightfold', name: 'Arjun Nair', role: 'Co-founder and CEO' }
];
