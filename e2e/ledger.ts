import { test as base, expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { BUILDING_LIST_ID, CATEGORY_LIST_ID, type EntryInput } from '../src/shared/model';

export const PHOTO = 'public/icon-512.png';

type Labels = { building: string; buildingId: string; home: string; homeId: string; taxes: string; taxesId: string };

async function addLabel(request: APIRequestContext, listId: string, name: string): Promise<string> {
  const id = crypto.randomUUID();
  const response = await request.put(`/api/lists/${listId}/items/${id}`, { data: { name } });
  expect(response.ok()).toBe(true);
  return id;
}

export function labelled(buildingId: string, categoryId: string): Pick<EntryInput, 'labels'> {
  return { labels: { [BUILDING_LIST_ID]: [buildingId], [CATEGORY_LIST_ID]: [categoryId] } };
}

async function addLabels(request: APIRequestContext): Promise<Labels> {
  const tag = crypto.randomUUID().slice(0, 8);
  const [building, home, taxes] = [`9459 ${tag}`, `Home ${tag}`, `Taxes ${tag}`];
  const [buildingId, homeId, taxesId] = await Promise.all([
    addLabel(request, BUILDING_LIST_ID, building),
    addLabel(request, CATEGORY_LIST_ID, home),
    addLabel(request, CATEGORY_LIST_ID, taxes),
  ]);
  return { building, buildingId, home, homeId, taxes, taxesId };
}

export async function addEntry(request: APIRequestContext, changes: Partial<EntryInput>): Promise<string> {
  const id = crypto.randomUUID();
  const blank = { type: 'expense', amountCents: null, vendor: '', description: '', labels: {} };
  const entryDate = `${new Date().getFullYear()}-01-15`;
  const response = await request.put(`/api/entries/${id}`, { data: { ...blank, entryDate, ...changes } });
  expect(response.ok()).toBe(true);
  return id;
}

/** Receipt reading is stubbed for every page, so a real key in .dev.vars can never send or bill anything. */
async function turnReceiptReadingOff(page: Page): Promise<void> {
  await page.route('**/api/features', (route) => route.fulfill({ json: { readReceipts: false } }));
  await page.route('**/api/receipts/read', (route) => route.abort());
}

export const test = base.extend<{ labels: Labels }>({
  page: async ({ page }, use) => {
    const crashes: string[] = [];
    page.on('pageerror', (error) => crashes.push(error.message));
    await turnReceiptReadingOff(page);
    await use(page);
    expect(crashes).toEqual([]);
  },
  labels: async ({ request }, use) => use(await addLabels(request)),
});

export { expect };

export function entryForm(page: Page): Locator {
  return page.locator('form').first();
}

export async function openTab(page: Page, name: 'Add' | 'Entries' | 'Report' | 'Lists'): Promise<void> {
  await page.getByRole('navigation').getByRole('button', { name }).click();
}

export async function attachPhoto(page: Page): Promise<void> {
  await entryForm(page).locator('input[type=file]').first().setInputFiles(PHOTO);
  await expect(entryForm(page).getByText('icon-512.jpg')).toBeVisible();
}

export async function save(page: Page): Promise<void> {
  await entryForm(page).getByRole('button', { name: 'Save', exact: true }).click();
}
