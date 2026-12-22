import { expect, test, type Page } from '@playwright/test';

const title = (page: Page) => page.locator('#draft-title');
const approve = (page: Page) => page.getByRole('button', { name: 'Approve (practice)' });
const draftCount = (page: Page, text: string) => page.getByText(text).filter({ visible: true });

test('approve opens a dialog, saves in practice mode, stamps, then opens the next draft', async ({
	page
}) => {
	await page.goto('/review');
	await expect(title(page)).toHaveText('Rhea Castellan, Co-founder and CTO at Brightfold');
	await expect(draftCount(page, 'Draft 1 of 3')).toBeVisible();
	await approve(page).click();

	const dialog = page.getByRole('dialog');
	await expect(dialog).toContainText('rhea.castellan@example.com');
	await expect(dialog).toContainText('Internship at Brightfold');
	await expect(dialog).toContainText('only saved, not sent');
	await dialog.getByRole('button', { name: 'Approve (practice)' }).click();

	await expect(page.getByText('Saved, not sent.', { exact: true })).toBeVisible();
	await expect(page.locator('.review-stamp')).toHaveText('Approved');
	await expect(title(page)).toContainText('Otterbase');
	await expect(draftCount(page, 'Draft 1 of 2')).toBeVisible();
});

test('an unverified address needs the tick before Approve', async ({ page }) => {
	await page.goto('/review');
	await page.getByRole('button', { name: /Otterbase/ }).click();
	await expect(title(page)).toHaveText('Tomas Ferreira, Engineering lead at Otterbase');
	await expect(page.getByText('Email not verified', { exact: true })).toBeVisible();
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
	await expect(title(page)).toContainText('Otterbase');
	await expect(page.getByText('Rejected the Brightfold draft.', { exact: true })).toBeVisible();
	await expect(draftCount(page, 'Draft 1 of 2')).toBeVisible();

	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(title(page)).toContainText('Brightfold');
	await expect(draftCount(page, 'Draft 1 of 3')).toBeVisible();
});

test('rewriting an edited opening asks first and can be restored', async ({ page }) => {
	await page.goto('/review');
	const opening = page.getByLabel('Opening, written by AI');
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

test('the sources panel shows only facts the email uses', async ({ page }) => {
	await page.goto('/review');
	const sources = page.getByRole('complementary', { name: 'Where this came from' });
	await expect(sources.getByText('Books interviews across three time zones')).toBeVisible();
	await expect(sources.getByText('Raised a seed round to grow the engineering team.')).toBeHidden();
	await sources.getByText('1 more fact').click();
	await expect(
		sources.getByText('Raised a seed round to grow the engineering team.')
	).toBeVisible();
});

test('at 1024px the sources fold into a Show sources button', async ({ page }) => {
	await page.setViewportSize({ width: 1024, height: 768 });
	await page.goto('/review');
	const sources = page.getByRole('complementary', { name: 'Where this came from' });
	await expect(sources).toBeHidden();
	await page.getByRole('button', { name: 'Show sources' }).click();
	await expect(sources).toBeVisible();
});
