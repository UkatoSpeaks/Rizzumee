import { expect, test } from '@playwright/test';
import { resetSampleData } from './reset';

test.beforeEach(resetSampleData);

test('root is the landing page and does not redirect', async ({ page }) => {
	const res = await page.goto('/');
	expect(res?.status()).toBe(200);
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'They just raised. Shoot your shot.'
	);
	// Its own layout: none of the app chrome.
	await expect(page.getByRole('button', { name: 'Practice mode' })).toHaveCount(0);
	await expect(page.getByText(/sends? left/)).toHaveCount(0);
	await page.getByRole('link', { name: 'Open Rizzume' }).first().click();
	await expect(page).toHaveURL(/\/today$/);
});

test('hero shows the finished email and stamp with reduced motion', async ({ browser }) => {
	const context = await browser.newContext({ reducedMotion: 'reduce' });
	const page = await context.newPage();
	await page.goto('/');
	await expect(page.getByText('help automate month-end close.')).toBeVisible();
	await expect(page.getByText('Ready for your OK')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Replay' })).toHaveCount(0);
	await context.close();
});

test('hero plays to the stamp and can replay', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByText('Ready for your OK')).toBeVisible({ timeout: 10_000 });
	await page.getByRole('button', { name: 'Replay' }).click();
	await expect(page.getByText('Ready for your OK')).toBeVisible({ timeout: 10_000 });
});

test('Approve needs a hold: a tap does nothing, holding Space approves', async ({ page }) => {
	await page.goto('/');
	const button = page.getByRole('button', { name: 'Approve', exact: true });
	const status = page.getByRole('status');
	await button.scrollIntoViewIfNeeded();
	await button.click();
	await page.waitForTimeout(1500);
	await expect(status).toHaveText('');

	await button.focus();
	await page.keyboard.down('Space');
	await page.waitForTimeout(1500);
	await page.keyboard.up('Space');
	await expect(status).toHaveText('Approved. The email is on its way.');
});

test('with reduced motion one press approves', async ({ browser }) => {
	const context = await browser.newContext({ reducedMotion: 'reduce' });
	const page = await context.newPage();
	await page.goto('/');
	await page.getByRole('button', { name: 'Approve', exact: true }).click();
	await expect(page.getByRole('status')).toHaveText('Approved. The email is on its way.');
	await context.close();
});

test('floating nav FAQ link lands on the questions', async ({ page }) => {
	await page.goto('/');
	await page.mouse.wheel(0, 1200);
	await page.getByRole('navigation', { name: 'Page' }).getByRole('link', { name: 'FAQ' }).click();
	await expect(page).toHaveURL(/#faq$/);
	await expect(page.getByRole('heading', { name: 'Questions people ask' })).toBeInViewport();
});

test('Today has the app nav with the three steps, no practice mode and no Soon labels', async ({
	page
}) => {
	await page.goto('/today');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Would you work here?');
	const steps = page.getByRole('navigation', { name: 'Steps' }).filter({ visible: true });
	await expect(steps.locator('a[aria-current="page"]')).toContainText('Pick startups');
	await expect(steps.getByRole('link', { name: /Track replies/ })).not.toContainText('Soon');
	await expect(page.getByRole('button', { name: 'Practice mode' })).toHaveCount(0);
	await expect(page.getByText('Soon', { exact: true })).toHaveCount(0);
});

test('Skip moves on, Undo brings it back, and the nav count always matches the page', async ({
	page
}) => {
	await page.goto('/today');
	const left = (n: number) => page.getByText(`${n} left today`, { exact: true });
	const pill = page
		.getByRole('navigation', { name: 'Steps' })
		.filter({ visible: true })
		.getByRole('link', { name: /Pick startups/ });
	await expect(left(5)).toBeVisible();
	await expect(pill).toContainText('5');
	const first = await page.locator('#focus-name').innerText();

	await page.getByRole('button', { name: /^Skip/ }).click();
	await expect(left(4)).toBeVisible();
	await expect(pill).toContainText('4');
	await expect(page.locator('#focus-name')).not.toHaveText(first);
	await expect(page.locator('aside').getByText(/^Skipped \(\d+\)$/)).toBeVisible();

	await page.keyboard.press('u');
	await expect(left(5)).toBeVisible();
	await expect(pill).toContainText('5');
	await expect(page.locator('#focus-name')).toHaveText(first);
	await expect(page.locator('#focus-name')).toBeFocused();
});

test('the S shortcut skips every startup, then the empty state shows one next step', async ({
	page
}) => {
	await page.goto('/today');
	await page.locator('#focus-name').waitFor();
	for (let i = 0; i < 5; i++) await page.keyboard.press('s');
	await expect(
		page.getByRole('heading', { name: /^(Nothing new today|All checked for today)\.$/ })
	).toBeVisible();
	await expect(page.getByRole('button', { name: /^Keep/ })).toHaveCount(0);
});

test('the K shortcut keeps the startup on the desk and opens its page', async ({ page }) => {
	await page.goto('/today');
	const name = (await page.locator('#focus-name').innerText()).split(' raises')[0];
	await page.keyboard.press('k');
	await expect(page).toHaveURL(/\/startups\/\d+$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Write to ${name}`);
});

test('state previews are ignored outside development', async ({ page }) => {
	await page.goto('/today?state=error');
	await expect(page.getByRole('alert')).toHaveCount(0);
	await expect(page.locator('#focus-name')).toBeVisible();
});
