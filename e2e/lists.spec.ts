import type { Locator } from '@playwright/test';
import { BUILDING_LIST_ID } from '../src/shared/model';
import { addEntry, entryForm, expect, openTab, save, test } from './ledger';

test('adds a list, uses it on an entry, then renames and hides it', async ({ page }) => {
  const tag = crypto.randomUUID().slice(0, 8);
  const [person, renamed, item] = [`Person ${tag}`, `Who ${tag}`, `Me ${tag}`];
  await page.goto('/');
  await openTab(page, 'Lists');
  const newList = page.getByRole('region', { name: 'New list' });
  await newList.getByRole('textbox').fill(person);
  await newList.getByRole('button', { name: 'Add' }).click();
  await page.getByLabel(`Add to ${person}`).fill(item);
  await page.getByRole('region', { name: person }).getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('button', { name: `Rename ${item}` })).toBeVisible();

  await openTab(page, 'Add');
  await entryForm(page).getByLabel('Amount').fill('12.34');
  await entryForm(page).getByLabel(person).selectOption({ label: item });
  await save(page);
  await expect(page.getByText('Saved')).toBeVisible();
  await expect(entryForm(page).getByLabel(person).locator('option:checked')).toHaveText(item);

  await openTab(page, 'Entries');
  await page.locator('main > section').last().getByLabel(person).selectOption({ label: item });
  await expect(page.locator('.card')).toHaveCount(1);
  await expect(page.locator('.card')).toContainText(item);

  await openTab(page, 'Lists');
  page.once('dialog', (dialog) => void dialog.accept(renamed));
  await page.getByRole('button', { name: `Rename ${person}` }).click();
  await page.getByRole('button', { name: `Hide ${renamed}` }).click();
  await expect(page.getByRole('button', { name: `Show ${renamed}` })).toBeVisible();
  await openTab(page, 'Report');
  await expect(page.locator('main > section').last().getByLabel('Building')).toBeVisible();
  await expect(page.getByLabel(renamed)).toHaveCount(0);
});

test('moves a list up', async ({ page, request }) => {
  const tag = crypto.randomUUID().slice(0, 8);
  const id = crypto.randomUUID();
  await request.put(`/api/lists/${id}`, { data: { name: `Project ${tag}` } });
  await page.goto('/');
  await openTab(page, 'Lists');
  const mine = page.getByRole('region', { name: `Project ${tag}` });
  const top = async () => (await mine.boundingBox())?.y ?? 0;
  await expect(mine).toBeVisible();
  const before = await top();
  await mine.getByRole('button', { name: 'Move' }).click();
  await expect.poll(top).toBeLessThan(before);
});

test('shows the server message for a name that is already used', async ({ page, labels }) => {
  await page.goto('/');
  await openTab(page, 'Lists');
  await page.getByLabel('Add to Building').fill(labels.building);
  await page
    .getByRole('region', { name: 'Building', exact: true })
    .getByRole('button', { name: 'Add', exact: true })
    .click();
  await expect(page.getByRole('alert')).toContainText('already exists');
});

test('keeps a hidden name on an old entry when it is edited', async ({ page, request, labels }) => {
  const description = `Old ${crypto.randomUUID().slice(0, 8)}`;
  const { building, buildingId } = labels;
  await addEntry(request, { description, amountCents: 100, labels: { [BUILDING_LIST_ID]: [buildingId] } });
  await request.put(`/api/lists/${BUILDING_LIST_ID}/items/${buildingId}`, { data: { name: building, isHidden: true } });
  await page.goto('/');
  await expect(entryForm(page).getByLabel('Building').locator('option', { hasText: building })).toHaveCount(0);
  await openTab(page, 'Entries');
  await page.getByLabel('Search').fill(description);
  await expect(page.locator('.card')).toHaveCount(1);
  await page.locator('.card').getByRole('button', { name: 'Edit' }).click();
  await expect(entryForm(page).getByLabel('Building').locator('option:checked')).toHaveText(`${building} (hidden)`);
  await entryForm(page).getByLabel('Amount').fill('2.00');
  await save(page);
  await openTab(page, 'Entries');
  await page.getByLabel('Search').fill(description);
  await expect(page.locator('.card')).toContainText('$2.00');
  await expect(page.locator('.card')).toContainText(building);
});

test('uploads an entry that the old app left waiting, with its building', async ({ page, labels }) => {
  const description = `Waiting ${crypto.randomUUID().slice(0, 8)}`;
  await page.goto('/');
  const input = {
    type: 'expense',
    amountCents: 4321,
    entryDate: '2026-05-01',
    vendor: '',
    description,
    buildingId: labels.buildingId,
    categoryId: null,
  };
  await page.evaluate(
    (item) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('house-ledger', 1);
        request.addEventListener('error', () => reject(new Error('no database')));
        request.addEventListener('success', () => {
          const transaction = request.result.transaction('pending', 'readwrite');
          transaction.objectStore('pending').put(item);
          transaction.addEventListener('complete', () => {
            request.result.close();
            resolve();
          });
        });
      }),
    { id: crypto.randomUUID(), revision: 'old', input, receipts: [] },
  );
  await expect(async () => {
    await page.reload();
    await openTab(page, 'Entries');
    await page.getByLabel('Search').fill(description);
    await expect(page.locator('.card')).toContainText(labels.building, { timeout: 2_000 });
  }).toPass();
  await expect(page.locator('.card')).toContainText('$43.21');
});

test('adds a category and its subcategory from the dropdowns, without losing what was typed', async ({ page }) => {
  const tag = crypto.randomUUID().slice(0, 8);
  const [home, property, repairs] = [`Home ${tag}`, `Property ${tag}`, `Repairs ${tag}`];
  await page.goto('/');
  const form = entryForm(page);
  const category = form.getByRole('combobox', { name: 'Category', exact: true });
  const subcategory = form.getByLabel('Subcategory');
  const addNew = async (select: Locator, name: string) => {
    page.once('dialog', (dialog) => void dialog.accept(name));
    await select.selectOption({ label: '+ Add new…' });
    await expect(select.locator('option:checked')).toHaveText(name);
  };
  await form.getByLabel('Description').fill(`Pipe ${tag}`);
  await addNew(category, property);
  await addNew(subcategory, repairs);
  await addNew(category, home);
  await expect(subcategory.locator('option:checked')).toHaveText('None');
  await expect(subcategory.locator('option', { hasText: repairs })).toHaveCount(0);
  await addNew(subcategory, repairs);
  await expect(form.getByLabel('Description')).toHaveValue(`Pipe ${tag}`);

  page.once('dialog', (dialog) => void dialog.dismiss());
  await category.selectOption({ label: '+ Add new…' });
  await expect(category.locator('option:checked')).toHaveText(home);

  await form.getByLabel('Amount').fill('77.10');
  await save(page);
  await openTab(page, 'Entries');
  await page.getByLabel('Search').fill(`Pipe ${tag}`);
  await expect(page.locator('.card')).toContainText(`${home} · ${repairs}`);
  await openTab(page, 'Report');
  await page
    .locator('main > section')
    .last()
    .getByRole('combobox', { name: 'Category', exact: true })
    .selectOption({ label: home });
  await expect(page.getByRole('row', { name: `${home} › ${repairs}` })).toContainText('$77.10');
});

test('puts several tags on one entry and does not carry them to the next', async ({ page }) => {
  const tag = crypto.randomUUID().slice(0, 8);
  const names = [`Kitchen ${tag}`, `Tax ${tag}`];
  await page.goto('/');
  const tags = entryForm(page).getByRole('group', { name: 'Tags' });
  for (const name of names) {
    page.once('dialog', (dialog) => void dialog.accept(name));
    await tags.getByRole('button', { name: 'Add new' }).click();
    await expect(tags.getByRole('button', { name, pressed: true })).toBeVisible();
  }
  await entryForm(page).getByLabel('Amount').fill('55.20');
  await save(page);
  await expect(page.getByText(/^Saved/)).toBeVisible();
  await expect(tags.getByRole('button', { name: names[0], pressed: false })).toBeVisible();
  await openTab(page, 'Entries');
  await page
    .locator('main > section')
    .last()
    .getByLabel('Tags')
    .selectOption({ label: `Tax ${tag}` });
  await expect(page.locator('.card')).toHaveCount(1);
  await expect(page.locator('.card')).toContainText(names.join(', '));
});

test('says so when a new name cannot be added without a connection', async ({ page }) => {
  await page.goto('/');
  const category = entryForm(page).getByRole('combobox', { name: 'Category', exact: true });
  await page.route('**/api/lists/**', (route) => route.abort());
  page.once('dialog', (dialog) => void dialog.accept('Offline'));
  await category.selectOption({ label: '+ Add new…' });
  await expect(page.getByRole('alert')).toContainText('Could not add "Offline". Check your connection.');
});

test('makes a list that sits under another one', async ({ page, labels }) => {
  const name = `Room ${crypto.randomUUID().slice(0, 8)}`;
  await page.goto('/');
  await openTab(page, 'Lists');
  const newList = page.getByRole('region', { name: 'New list' });
  await newList.getByRole('textbox').fill(name);
  await newList.getByLabel('Kind of list').selectOption({ label: 'Under Building' });
  await newList.getByRole('button', { name: 'Add' }).click();
  const mine = page.getByRole('region', { name });
  await mine.getByRole('textbox').fill('Attic');
  await mine.getByLabel(`Where in ${name}`).selectOption({ label: labels.building });
  await mine.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(mine.getByText(`${labels.building} › Attic`)).toBeVisible();
});
