import { readFile } from 'node:fs/promises';
import { addEntry, expect, labelled, openTab, PHOTO, test } from './ledger';

test('totals a building for the year and downloads a zip with its receipts', async ({ page, request, labels }) => {
  const { buildingId, homeId, taxesId } = labels;
  const entryId = await addEntry(request, { ...labelled(buildingId, homeId), amountCents: 104_590 });
  await addEntry(request, { ...labelled(buildingId, homeId), amountCents: 590, type: 'refund' });
  await addEntry(request, { ...labelled(buildingId, taxesId), amountCents: 5_410 });
  await addEntry(request, { ...labelled(buildingId, homeId) });
  await request.put(`/api/entries/${entryId}/receipts/${crypto.randomUUID()}`, {
    data: await readFile(PHOTO),
    headers: { 'Content-Type': 'image/png' },
  });

  await page.goto('/');
  await openTab(page, 'Report');
  await page.locator('main > section').last().getByLabel('Building').selectOption({ label: labels.building });
  const byCategory = page
    .locator('table')
    .filter({ has: page.getByRole('columnheader', { name: 'Category', exact: true }) });
  await expect(byCategory).toContainText('$1,040.00');
  await expect(byCategory).toContainText('$1,094.10');
  await expect(page.getByText('1 in the Inbox')).toBeVisible();

  const waiting = page.waitForEvent('download');
  await page.getByRole('button', { name: /zip/ }).click();
  const zip = (await readFile(await (await waiting).path())).toString('latin1');
  expect(zip.startsWith('PK')).toBe(true);
  expect(zip).toContain('.csv');
  expect(zip).toContain('.png');
});
