import { expect, test } from '@playwright/test';
import { resetSampleData } from './reset';

test.beforeEach(resetSampleData);

test('the tab is called Pick startups and a decision survives a reload', async ({ page }) => {
	await page.goto('/today');
	await expect(page).toHaveTitle('Pick startups | Rizzume');
	const headline = (await page.locator('#focus-name').innerText()).trim();
	// The heading reads like news: "{company} raises ...".
	const company = headline.split(' raises')[0];
	await page.getByRole('button', { name: /^Skip/ }).click();
	await expect(page.locator('#focus-name')).not.toHaveText(headline);

	await page.reload();
	await page.locator('aside summary', { hasText: 'Skipped' }).click();
	await expect(page.locator('aside').getByText(company)).toBeVisible();
	await expect(page.locator('#focus-name')).not.toHaveText(headline);

	await page.getByRole('button', { name: /^Undo/ }).click();
	await expect(page.locator('#focus-name')).toHaveText(headline);
});

test('adding a startup refuses private addresses and duplicates', async ({ page }) => {
	await page.goto('/today');
	await page.getByRole('button', { name: 'Add a startup' }).first().click();
	const dialog = page.getByRole('dialog');
	await dialog.getByLabel('Website').fill('http://192.168.1.1');
	await dialog.getByRole('button', { name: 'Research it' }).click();
	await expect(dialog.getByText(/Private addresses are blocked/).last()).toBeVisible();

	await dialog.getByLabel('Website').fill('https://www.paperkite.example.com/about');
	await dialog.getByRole('button', { name: 'Research it' }).click();
	await expect(dialog.getByText(/Paperkite is already in your list/).last()).toBeVisible();
});

test('settings shows connections without keys and previews the template live', async ({ page }) => {
	await page.goto('/settings');
	await expect(page.getByRole('heading', { name: 'Connections' })).toBeVisible();
	await expect(page.getByText('Not connected').first()).toBeVisible();
	await page.getByLabel('Subject').fill('Intern for {company}?');
	await expect(page.getByLabel('Preview')).toContainText('Intern for Example Labs?');
	await page.getByLabel('Body').fill('No placeholder here');
	await expect(page.getByText(/needs \{opening\} exactly once/)).toBeVisible();
	await expect(page.getByRole('button', { name: 'Save template' })).toBeDisabled();
});

test('a kept startup opens its page, which walks through the steps and spends nothing without finders', async ({
	page
}) => {
	await page.goto('/today');
	// Lumen Ledger is either on the desk already or waiting in Next up.
	const mini = page.locator('aside').getByRole('button', { name: /Lumen Ledger/ });
	if (await mini.count()) await mini.click();
	await expect(page.locator('#focus-name')).toContainText('Lumen Ledger');
	// Keep stamps the clipping and opens the startup page: the next step.
	await page.getByRole('button', { name: /^Keep/ }).click();
	await expect(page).toHaveURL(/\/startups\/\d+$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Write to Lumen Ledger');
	// The sample has a website, so step 1 is done and step 2 is open.
	await expect(page.getByRole('heading', { name: /Find their website, done/ })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Choose who to write to' })).toHaveAttribute(
		'aria-current',
		'step'
	);
	await expect(
		page.getByRole('link', { name: /Find on LinkedIn for Lumen Ledger/ })
	).toHaveAttribute('href', /linkedin\.com\/search\/results\/companies\/\?keywords=Lumen%20Ledger/);

	// Adding a person sits behind a link, not an open form.
	await expect(page.getByLabel('Full name')).toHaveCount(0);
	await page.getByRole('button', { name: 'Add someone else' }).click();
	await page.getByLabel('Full name').fill('Asha Rao');
	await page.getByLabel('Role').fill('Co-founder and CTO');
	await page.getByRole('button', { name: 'Add person' }).click();
	const card = page.locator('li', { hasText: 'Asha Rao' });
	await expect(card.getByText('Best person to write to')).toBeVisible();
	await expect(card.getByRole('link', { name: /Find on LinkedIn/ })).toHaveAttribute(
		'href',
		/linkedin\.com\/search\/results\/people\/\?keywords=Asha%20Rao%20Lumen%20Ledger/
	);
	await card.getByRole('button', { name: 'Write to Asha' }).click();

	// Step 3: AI Engineer Intern first and chosen; with no fact to rest on, the point is left out.
	await expect(page.getByRole('radio', { name: 'AI Engineer Intern' })).toBeChecked();
	await expect(page.getByText(/Nothing honest fits/)).toBeVisible();
	await page.getByRole('button', { name: 'Use this role' }).click();

	// Step 4. The browser tests run with no Skrapp or Apify key, so nothing can be spent.
	await expect(page.getByRole('heading', { name: /Choose your role, done/ })).toBeVisible();
	await page.getByRole('button', { name: 'Reveal email' }).click();
	await expect(page.getByText(/Skrapp is not connected/)).toBeVisible();
	await expect(page.getByRole('button', { name: 'Reveal email' })).toBeVisible();

	// "Change" reopens a finished step; Pick startups links straight to the open one.
	await page.getByRole('button', { name: /Change choose who to write to/ }).click();
	await expect(page.getByRole('button', { name: 'Write to Asha' })).toBeVisible();
	await page.goto('/today');
	await expect(page.getByRole('link', { name: 'Get email' })).toHaveAttribute(
		'href',
		/\/startups\/\d+\?step=email$/
	);
});

test('a company that does not look like tech is flagged, and Skip it skips it', async ({
	page
}) => {
	const { default: postgres } = await import('postgres');
	const { testDatabaseUrl } = await import('./test-db');
	const sql = postgres(testDatabaseUrl(), { max: 1 });
	try {
		await sql`delete from startups where name_key = 'e2ejewelbox'`;
		const [row] =
			await sql`insert into startups (name, name_key, domain, description, round, status, decided_at)
			values ('Jewelbox E2E', 'e2ejewelbox', 'jewelbox-e2e.example', 'Jewelbox sells lab-grown diamond jewellery.', 'Seed', 'kept', now())
			returning id`;
		await page.goto(`/startups/${Number(row.id)}`);
		await expect(
			page.getByText('This may not suit you: Jewelbox sells lab-grown diamond jewellery.')
		).toBeVisible();
		await page.getByRole('button', { name: 'Skip it' }).click();
		await expect(page).toHaveURL(/\/today$/);
		const [after] = await sql`select status from startups where id = ${Number(row.id)}`;
		expect(after.status).toBe('skipped');
	} finally {
		await sql`delete from startups where name_key = 'e2ejewelbox'`;
		await sql.end();
	}
});

test('Find new startups shows when the feeds were last checked', async ({ page }) => {
	await page.goto('/today');
	await expect(page.getByText(/Feeds not checked yet|Last checked/)).toBeVisible();
	await expect(page.getByRole('button', { name: 'Find new startups' })).toBeVisible();
});

test('a startup without a website is noted on the clipping and asked for after Keep', async ({
	page
}) => {
	const { default: postgres } = await import('postgres');
	const { testDatabaseUrl } = await import('./test-db');
	const sql = postgres(testDatabaseUrl(), { max: 1 });
	try {
		await sql`delete from startups where name_key = 'e2egreenaero'`;
		await sql`insert into startups (name, name_key, round, score, website_checked_at, website_guess)
			values ('Green Aero E2E', 'e2egreenaero', 'Seed', 99, now(),
			${sql.json({ domain: 'greenaero.example', title: 'Green Aero Bags', url: 'https://greenaero.example/' })})`;
		await page.goto('/today');
		// Pick startups only notes the guess; the question comes after Keep.
		await expect(page.locator('#focus-name')).toContainText('Green Aero E2E');
		await expect(
			page.getByText('Might be greenaero.example. You confirm it after Keep.')
		).toBeVisible();
		await expect(page.getByText('Is this them?')).toHaveCount(0);
		await page.getByRole('button', { name: /^Keep/ }).click();
		await expect(page).toHaveURL(/\/startups\/\d+$/);
		await expect(page.getByText('Is this them?')).toBeVisible();
		await expect(page.getByRole('link', { name: /Green Aero Bags/ })).toHaveAttribute(
			'href',
			'https://greenaero.example/'
		);
		// "No" fetches nothing; the paste box and Google search take its place.
		await page.getByRole('button', { name: 'No', exact: true }).click();
		await expect(page.getByText('We couldn’t find it. Search, then paste it here.')).toBeVisible();
		await expect(page.getByRole('link', { name: /Search Google/ })).toHaveAttribute(
			'href',
			/google\.com\/search\?q=Green%20Aero%20E2E$/
		);
		// Once a link is pasted, the orange button reads "Use this website" (not pressed: it would fetch).
		await expect(page.getByRole('button', { name: 'Use this website' })).toHaveCount(0);
		await page.getByLabel('Their website').fill('greenaero.co.in');
		await expect(page.getByRole('button', { name: 'Use this website' })).toBeVisible();
		const [row] = await sql`select website_rejected from startups where name_key = 'e2egreenaero'`;
		expect(row.website_rejected).toEqual(['greenaero.example']);
	} finally {
		await sql`delete from startups where name_key = 'e2egreenaero'`;
		await sql.end();
	}
});

test('a startup kept yesterday stays in Your startups, and Remove, Undo and Bring back work', async ({
	page
}) => {
	const { default: postgres } = await import('postgres');
	const { testDatabaseUrl } = await import('./test-db');
	const sql = postgres(testDatabaseUrl(), { max: 1 });
	try {
		await sql`delete from startups where name_key in ('e2eincore', 'e2ezoomedo')`;
		await sql`insert into startups (name, name_key, round, status, decided_at) values
			('InCore E2E', 'e2eincore', 'Seed', 'kept', now() - interval '1 day'),
			('Zoomedo E2E', 'e2ezoomedo', 'Pre-seed', 'skipped', now() - interval '2 days')`;
		await page.goto('/today');
		const list = page.getByRole('region', { name: 'Your startups' });
		const row = list.getByRole('listitem').filter({ hasText: 'InCore E2E' });
		await expect(row.getByText('Seed')).toBeVisible();
		await expect(row.getByRole('link', { name: 'Add website' })).toHaveAttribute(
			'href',
			/\/startups\/\d+\?step=website$/
		);

		await row.getByRole('button', { name: 'Remove InCore E2E' }).click();
		await expect(row).toHaveCount(0);
		await list.getByRole('button', { name: 'Undo' }).click();
		await expect(row).toBeVisible();

		await page.locator('summary', { hasText: 'Skipped' }).click();
		await page.getByRole('button', { name: 'Bring back Zoomedo E2E' }).click();
		await expect(list.getByRole('listitem').filter({ hasText: 'Zoomedo E2E' })).toBeVisible();
	} finally {
		await sql`delete from startups where name_key in ('e2eincore', 'e2ezoomedo')`;
		await sql.end();
	}
});
