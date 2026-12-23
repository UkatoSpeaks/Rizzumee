import { expect, test } from '@playwright/test';
import { resetSampleData } from './reset';

test.beforeEach(resetSampleData);

test('the tab is called Pick startups and a decision survives a reload', async ({ page }) => {
	await page.goto('/today');
	await expect(page).toHaveTitle('Pick startups | Rizzume');
	const name = (await page.locator('#focus-name').textContent())?.trim() ?? '';
	await page.getByRole('button', { name: /^Skip/ }).click();
	await expect(page.locator('#focus-name')).not.toHaveText(name);

	await page.reload();
	await expect(page.locator('aside').getByText(name)).toBeVisible();
	await expect(page.locator('#focus-name')).not.toHaveText(name);

	await page.getByRole('button', { name: /^Undo/ }).click();
	await expect(page.locator('#focus-name')).toHaveText(name);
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

test('a kept startup opens its page, where a person can be added and Reveal spends nothing without finders', async ({
	page
}) => {
	await page.goto('/today');
	await page
		.locator('aside')
		.getByRole('button', { name: /Lumen Ledger/ })
		.click();
	await page.getByRole('button', { name: /^Keep/ }).click();
	await page
		.locator('aside li', { hasText: 'Lumen Ledger' })
		.getByRole('link', { name: 'Choose a person' })
		.click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lumen Ledger');

	await page.getByLabel('Full name').fill('Asha Rao');
	await page.getByLabel('Role').fill('Co-founder and CTO');
	await page.getByRole('button', { name: 'Add person' }).click();
	const person = page.locator('li', { hasText: 'Asha Rao' });
	await expect(person.getByRole('link', { name: /Find on LinkedIn/ })).toHaveAttribute(
		'href',
		/linkedin\.com\/search\/results\/people\/\?keywords=Asha%20Rao%20Lumen%20Ledger/
	);
	// The browser tests run with no Skrapp or Apify key, so nothing can be spent.
	await person.getByRole('button', { name: 'Reveal email' }).click();
	await expect(person.getByText(/Skrapp is not connected/)).toBeVisible();
	await expect(person.getByRole('button', { name: 'Reveal email' })).toBeVisible();
});

test('Find new startups shows when the feeds were last checked', async ({ page }) => {
	await page.goto('/today');
	await expect(page.getByText(/Feeds not checked yet|Last checked/)).toBeVisible();
	await expect(page.getByRole('button', { name: 'Find new startups' })).toBeVisible();
});

test('a startup without a website shows "Needs website", with "Is this them?" and a paste box', async ({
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
		await page
			.locator('aside')
			.getByRole('button', { name: /Green Aero E2E/ })
			.click();
		await expect(page.locator('aside').getByText('Is this their site?')).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Is this them?' })).toBeVisible();
		await expect(page.getByRole('link', { name: /Green Aero Bags/ })).toHaveAttribute(
			'href',
			'https://greenaero.example/'
		);
		// "No" fetches nothing; the paste box and Google search take its place.
		await page.getByRole('button', { name: 'No', exact: true }).click();
		await expect(page.getByRole('heading', { name: 'Needs website' })).toBeVisible();
		await expect(page.locator('aside').getByText('Needs website')).toBeVisible();
		await expect(page.getByRole('link', { name: /Search Google/ })).toHaveAttribute(
			'href',
			/google\.com\/search\?q=Green%20Aero%20E2E%20startup/
		);
		await expect(page.getByLabel('Website of Green Aero E2E')).toBeVisible();
		const [row] = await sql`select website_rejected from startups where name_key = 'e2egreenaero'`;
		expect(row.website_rejected).toEqual(['greenaero.example']);
	} finally {
		await sql`delete from startups where name_key = 'e2egreenaero'`;
		await sql.end();
	}
});
