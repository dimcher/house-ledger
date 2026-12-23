import { addEntry, attachPhoto, entryForm, expect, labelled, openTab, save, test } from './ledger';

test('records an expense with a photo and remembers the building', async ({ page, labels }) => {
  await page.goto('/');
  const form = entryForm(page);
  await form.getByLabel('Building').selectOption({ label: labels.building });
  await form.getByRole('combobox', { name: 'Category', exact: true }).selectOption({ label: labels.home });
  await attachPhoto(page);
  await form.getByLabel('Amount').fill('1,045.90');
  await form.getByLabel('Description').fill('Paint');
  await save(page);
  await expect(page.getByText('Saved')).toBeVisible();
  await expect(form.getByLabel('Building').locator('option:checked')).toHaveText(labels.building);

  await openTab(page, 'Entries');
  await page.locator('main > section').last().getByLabel('Building').selectOption({ label: labels.building });
  await expect(page.locator('.totals')).toContainText('$1,045.90');
  const link = await page.locator('.card a').first().getAttribute('href');
  const receipt = await page.request.get(link ?? '');
  expect(receipt.headers()['content-type']).toBe('image/jpeg');
});

test('shows one building across every category, then only one category', async ({ page, request, labels }) => {
  const { buildingId, homeId, taxesId } = labels;
  await addEntry(request, { ...labelled(buildingId, homeId), amountCents: 10_000 });
  await addEntry(request, { ...labelled(buildingId, taxesId), amountCents: 5_410 });
  await page.goto('/');
  await openTab(page, 'Entries');
  const filters = page.locator('main > section').last();
  await filters.getByLabel('Building').selectOption({ label: labels.building });
  await expect(page.locator('.totals')).toContainText('$154.10');
  await filters.getByRole('combobox', { name: 'Category', exact: true }).selectOption({ label: labels.home });
  await expect(page.locator('.totals')).toContainText('$100.00');
});

test('refuses an amount it cannot read', async ({ page }) => {
  await page.goto('/');
  await entryForm(page).getByLabel('Amount').fill('abc');
  await save(page);
  await expect(page.getByText('Check the amount')).toBeVisible();
});

test('warns about a second entry with the same date and amount', async ({ page, labels }) => {
  await page.goto('/');
  const form = entryForm(page);
  await form.getByLabel('Building').selectOption({ label: labels.building });
  for (const message of ['Saved', 'already have one']) {
    await form.getByLabel('Amount').fill('54.17');
    await save(page);
    await expect(page.getByText(message)).toBeVisible();
    await expect(form.getByLabel('Amount')).toHaveValue('');
  }
});

test('fits the phone screen with no sideways scroll', async ({ page }) => {
  await page.goto('/');
  for (const tab of ['Add', 'Entries', 'Report', 'Lists'] as const) {
    await openTab(page, tab);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});
