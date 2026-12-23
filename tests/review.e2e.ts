import { expect, test, type Page } from '@playwright/test';
import { resetSampleData } from './reset';

test.beforeEach(resetSampleData);

const title = (page: Page) => page.locator('#draft-title');
const openGmail = (page: Page) => page.getByRole('link', { name: /Open in Gmail/ });
const openGmailOff = (page: Page) => page.getByRole('button', { name: 'Open in Gmail' });
const draftCount = (page: Page, text: string) => page.getByText(text).filter({ visible: true });

test('Open in Gmail fills To, Subject and body; "Yes, sent" moves it to Track replies', async ({
	page,
	context
}) => {
	// Never reach the real Gmail: the compose tab is stopped before it loads.
	await context.route('https://mail.google.com/**', (r) => r.abort());
	await page.goto('/review');
	await expect(title(page)).toHaveText('Rhea Castellan, Co-founder and CTO at Brightfold');
	await expect(draftCount(page, 'Draft 1 of 3')).toBeVisible();

	const href = (await openGmail(page).getAttribute('href')) ?? '';
	const q = new URL(href).searchParams;
	expect(q.get('to')).toBe('rhea.castellan@example.com');
	expect(q.get('su')).toBe('Internship at Brightfold');
	expect(q.get('body')).toContain('Hi Rhea,');

	const popup = context.waitForEvent('page');
	await openGmail(page).click();
	await (await popup).close();
	await expect(page.getByText('Did you send it?', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Yes, sent' }).click();

	await expect(page.getByText('Marked as sent.', { exact: true })).toBeVisible();
	await expect(page.locator('.review-stamp')).toHaveText('Sent');
	await expect(title(page)).toContainText('Otterbase');
	await expect(draftCount(page, 'Draft 1 of 2')).toBeVisible();

	await page.goto('/pipeline');
	const sent = page.getByRole('region', { name: /Sent/ });
	await expect(sent.getByText('Brightfold')).toBeVisible();
	await sent.getByLabel('Move to').selectOption('replied');
	await expect(page.getByRole('region', { name: /Replied/ }).getByText('Brightfold')).toBeVisible();
});

test('an unverified address needs the tick before Open in Gmail', async ({ page }) => {
	await page.goto('/review');
	await page.getByRole('button', { name: /Otterbase/ }).click();
	await expect(title(page)).toHaveText('Tomas Ferreira, Engineering lead at Otterbase');
	await expect(page.getByText('Not verified', { exact: true }).last()).toBeVisible();
	await expect(openGmailOff(page)).toBeDisabled();

	await page.getByLabel('I know this address is not verified').check();
	await expect(openGmail(page)).toBeVisible();
});

test('typing a different address also needs the tick', async ({ page }) => {
	await page.goto('/review');
	await page.getByLabel('To', { exact: true }).fill('someone.else@example.com');
	await expect(openGmailOff(page)).toBeDisabled();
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

test('rewriting an edited opening asks first, and a failed rewrite keeps my words', async ({
	page
}) => {
	await page.goto('/review');
	const opening = page.getByLabel('Opening, written by AI');
	await opening.fill('My own opening.');
	await page.getByRole('button', { name: 'Rewrite opening' }).click();
	await expect(
		page.getByText('You edited this opening. A rewrite replaces your words.', { exact: true })
	).toBeVisible();
	await page.getByRole('button', { name: 'Rewrite anyway' }).click();
	// The tests run with no AI connected, so the rewrite fails visibly and nothing is lost.
	await expect(page.getByText(/No AI is connected/)).toBeVisible();
	await expect(opening).toHaveValue('My own opening.');
});

test('drafts list marks addresses that are not verified', async ({ page }) => {
	await page.goto('/review');
	const list = page.getByRole('complementary', { name: 'Drafts waiting' });
	await expect(list.getByRole('button', { name: /Otterbase/ })).toContainText('Not verified');
	await expect(list.getByRole('button', { name: /Brightfold/ })).not.toContainText('Not verified');
});

test('body edits stay in that email, never the template', async ({ page }) => {
	await page.goto('/review');
	const body = page.getByLabel('Body');
	const template = await body.inputValue();
	expect(template).toContain('final-year student');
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

test('switching person refills name, greeting and To, and Get email asks no real finder', async ({
	page
}) => {
	await page.goto('/review');
	const contact = page.getByRole('region', { name: 'Contact Brightfold' });
	await expect(contact.getByText('rhea.castellan@example.com')).toBeVisible();
	await expect(contact.getByRole('button', { name: /Copy email/ })).toBeVisible();

	await contact.getByRole('button', { name: 'Write to someone else at Brightfold' }).click();
	await contact.getByRole('button', { name: /Arjun Nair/ }).click();
	await expect(title(page)).toHaveText('Arjun Nair, Co-founder and CEO at Brightfold');
	await expect(page.getByLabel('To', { exact: true })).toHaveValue('');
	await expect(page.getByLabel('Greeting')).toHaveValue(/Arjun/);
	// On the email and in the drafts list.
	await expect(page.getByText('No email yet', { exact: true })).toHaveCount(2);
	await expect(page.getByLabel('I know this address is not verified')).toHaveCount(0);

	// The tests run with every finder key empty, so the search stops with a reason and costs nothing.
	await contact.getByRole('button', { name: 'Get founder’s email' }).click();
	// A second person at the same company: it asks before anything can cost credits.
	await expect(contact.getByText(/You already revealed Rhea Castellan/)).toBeVisible();
	await contact.getByRole('button', { name: 'Get it anyway' }).click();
	await expect(contact.getByText(/not connected/).first()).toBeVisible();

	// The switch is saved on the server, so a reload still shows Arjun.
	await page.reload();
	await expect(title(page)).toHaveText('Arjun Nair, Co-founder and CEO at Brightfold');
});

test('the copy buttons sit behind one Copy parts link', async ({ page }) => {
	await page.goto('/review');
	await expect(page.getByRole('button', { name: 'Copy subject' })).toBeHidden();
	await page.getByText('Copy parts', { exact: true }).click();
	await expect(page.getByRole('button', { name: 'Copy subject' })).toBeVisible();
	await expect(page.getByText('Written by AI, check this part')).toBeVisible();
});
