import type { Page, Route } from '@playwright/test';
import { attachPhoto, entryForm, expect, save, test } from './ledger';

const DETAILS = { amountCents: 124_590, vendor: 'Roof Co', description: 'Roof repair', entryDate: '2026-12-01' };

async function openWithReader(page: Page, answer: (route: Route) => Promise<void>) {
  let answerNow = () => {};
  const held = new Promise<void>((resolve) => (answerNow = resolve));
  await page.route('**/api/features', (route) => route.fulfill({ json: { readReceipts: true } }));
  await page.route('**/api/receipts/read', async (route) => {
    await held;
    await answer(route).catch(() => undefined);
  });
  const loaded = page.waitForResponse('**/api/features');
  await page.goto('/');
  await loaded;
  await attachPhoto(page);
  await expect(page.getByText('Reading the receipt')).toBeVisible();
  return { answerNow, amount: entryForm(page).getByLabel('Amount') };
}

const sendDetails = (route: Route) => route.fulfill({ json: DETAILS });

test('fills only the empty fields', async ({ page }) => {
  const { answerNow, amount } = await openWithReader(page, sendDetails);
  await entryForm(page).getByLabel('Vendor').fill('Mine');
  answerNow();
  await expect(amount).toHaveValue('1245.90');
  await expect(entryForm(page).getByLabel('Vendor')).toHaveValue('Mine');
  await expect(entryForm(page).getByLabel('Description')).toHaveValue('Roof repair');
});

test('ignores the answer for a photo that was removed', async ({ page }) => {
  const { answerNow, amount } = await openWithReader(page, sendDetails);
  await page.getByRole('button', { name: 'Remove' }).first().click();
  answerNow();
  await page.waitForTimeout(500);
  await expect(amount).toHaveValue('');
});

test('does not leak a late answer into the next entry', async ({ page }) => {
  const { answerNow, amount } = await openWithReader(page, sendDetails);
  await save(page);
  await expect(page.getByText('Saved')).toBeVisible();
  answerNow();
  await page.waitForTimeout(500);
  await expect(amount).toHaveValue('');
});

test('leaves the form usable when reading fails', async ({ page }) => {
  const { answerNow, amount } = await openWithReader(page, (route) => route.fulfill({ status: 502, json: {} }));
  answerNow();
  await expect(page.getByText('Could not read the receipt')).toBeVisible();
  await expect(amount).toBeEnabled();
});
