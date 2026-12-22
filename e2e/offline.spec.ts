import { attachPhoto, entryForm, expect, openTab, save, test } from './ledger';

test('keeps an entry made with no connection and uploads it later', async ({ page, context }) => {
  const name = `Offline ${crypto.randomUUID().slice(0, 8)}`;
  await page.goto('/');
  await context.route('**/api/**', (route) => route.abort());
  await attachPhoto(page);
  await entryForm(page).getByLabel('Amount').fill('77.77');
  await entryForm(page).getByLabel('Description').fill(name);
  await save(page);
  await expect(page.getByText('Not uploaded yet: 1')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Not uploaded yet: 1')).toBeVisible();

  await context.unroute('**/api/**');
  await expect(async () => {
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(page.getByText('Not uploaded yet')).toBeHidden({ timeout: 1_000 });
  }).toPass();
  await openTab(page, 'Entries');
  await page.getByLabel('Search').fill(name);
  await expect(page.locator('.card')).toHaveCount(1);
  await expect(page.locator('.card')).toContainText('Receipt 1');
});

test('opens with no connection after the first visit', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'the WebKit test browser cannot go offline with a service worker');
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(entryForm(page).getByLabel('Amount')).toBeVisible();
});
