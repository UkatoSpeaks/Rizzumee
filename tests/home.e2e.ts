import { expect, test } from '@playwright/test';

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

test('Today has the app nav with the three steps and Practice mode', async ({ page }) => {
	await page.goto('/today');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pick startups');
	const steps = page.getByRole('navigation', { name: 'Steps' }).filter({ visible: true });
	await expect(steps.locator('a[aria-current="page"]')).toContainText('Pick startups');
	await expect(steps.getByRole('link', { name: /Track replies/ })).toContainText('Soon');

	const practice = page.getByRole('button', { name: 'Practice mode' });
	await practice.focus();
	await expect(page.getByRole('tooltip')).toHaveText(
		'Nothing is really sent. Approved emails are only saved.'
	);
	await page.keyboard.press('Escape');
	await expect(page.getByRole('tooltip')).toBeHidden();
});

test('Keep moves on, Undo brings it back, counts follow', async ({ page }) => {
	await page.goto('/today');
	const left = (n: number) => page.getByText(`${n} to check`, { exact: true });
	await expect(left(5)).toBeVisible();
	const first = await page.locator('#focus-name').innerText();

	await page.getByRole('button', { name: /^Keep/ }).click();
	await expect(left(4)).toBeVisible();
	await expect(page.locator('#focus-name')).not.toHaveText(first);
	await expect(page.getByText('Kept, waiting for research')).toBeVisible();

	await page.keyboard.press('u');
	await expect(left(5)).toBeVisible();
	await expect(page.locator('#focus-name')).toHaveText(first);
	await expect(page.locator('#focus-name')).toBeFocused();
});

test('shortcuts decide every startup, then the empty state shows', async ({ page }) => {
	await page.goto('/today');
	await page.locator('#focus-name').waitFor();
	for (const k of ['k', 's', 'k', 'k', 's']) await page.keyboard.press(k);
	await expect(page.getByText('All checked for today.', { exact: true })).toBeVisible();
	await expect(page.getByText('3 kept, 2 skipped.', { exact: false })).toBeVisible();
});

test('state previews are ignored outside development', async ({ page }) => {
	await page.goto('/today?state=error');
	await expect(page.getByRole('alert')).toHaveCount(0);
	await expect(page.locator('#focus-name')).toBeVisible();
});
