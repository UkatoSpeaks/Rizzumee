import { expect, test, type Page } from '@playwright/test';

const title = (page: Page) => page.locator('#draft-title');
const approve = (page: Page) => page.getByRole('button', { name: 'Approve and send' });

test('approve opens a dialog, logs in dry run, stamps, then opens the next draft', async ({
	page
}) => {
	await page.goto('/review');
	await expect(title(page)).toHaveText('Brightfold');
	await approve(page).click();

	const dialog = page.getByRole('dialog');
	await expect(dialog).toContainText('rhea.castellan@example.com');
	await expect(dialog).toContainText('Internship at Brightfold');
	await expect(dialog).toContainText('logged, not sent');
	await dialog.getByRole('button', { name: 'Approve and log' }).click();

	await expect(page.getByText('Logged, not sent.', { exact: true })).toBeVisible();
	await expect(page.locator('.review-stamp')).toHaveText('Approved');
	await expect(title(page)).toHaveText('Otterbase');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('2 drafts to review');
});

test('an unverified address needs the tick before Approve', async ({ page }) => {
	await page.goto('/review');
	await page.getByRole('button', { name: /Otterbase/ }).click();
	await expect(title(page)).toHaveText('Otterbase');
	await expect(approve(page)).toBeDisabled();

	await page.getByLabel('I know this address is not verified').check();
	await expect(approve(page)).toBeEnabled();
});

test('typing a different address also needs the tick', async ({ page }) => {
	await page.goto('/review');
	await page.getByLabel('To', { exact: true }).fill('someone.else@example.com');
	await expect(approve(page)).toBeDisabled();
	await expect(page.getByLabel('I know this address is not verified')).toBeVisible();
});

test('reject removes the draft and Undo brings it back', async ({ page }) => {
	await page.goto('/review');
	await page.getByRole('button', { name: 'Reject' }).click();
	await expect(title(page)).toHaveText('Otterbase');
	await expect(page.getByText('Rejected the Brightfold draft.', { exact: true })).toBeVisible();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('2 drafts to review');

	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(title(page)).toHaveText('Brightfold');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('3 drafts to review');
});

test('rewriting an edited opening asks first and can be restored', async ({ page }) => {
	await page.goto('/review');
	const opening = page.getByLabel('Opening, written from the facts');
	await opening.fill('My own opening.');
	await page.getByRole('button', { name: 'Rewrite opening' }).click();
	await expect(
		page.getByText('You edited this opening. A rewrite replaces your words.', { exact: true })
	).toBeVisible();
	await page.getByRole('button', { name: 'Rewrite anyway' }).click();
	await expect(opening).not.toHaveValue('My own opening.');

	await page.getByRole('button', { name: 'Restore previous' }).click();
	await expect(opening).toHaveValue('My own opening.');
});

test('body edits stay in that email, never the template', async ({ page }) => {
	await page.goto('/review');
	const body = page.getByLabel('Body');
	const template = await body.inputValue();
	await body.fill('Edited only here.');
	await page.getByRole('button', { name: /Saltwire/ }).click();
	await expect(body).toHaveValue(template);
});

test('the daily limit preview is ignored outside development', async ({ page }) => {
	// The limit itself is unit tested in src/lib/review.test.ts; this guards the dev-only hook.
	await page.goto('/review?state=limit');
	await expect(page.getByText(/Daily limit reached/)).toHaveCount(0);
});
