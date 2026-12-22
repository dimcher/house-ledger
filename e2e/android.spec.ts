import type { Page } from '@playwright/test';
import { entryForm, expect, openTab, save, test } from './ledger';

async function openWithWorker(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

async function shareFile(page: Page, name: string, type = 'application/pdf'): Promise<void> {
  const landed = page.waitForEvent('load');
  await page.evaluate(
    ([filename, contentType]) => {
      const form = document.createElement('form');
      Object.assign(form, { method: 'POST', action: '/share', enctype: 'multipart/form-data' });
      const input = document.createElement('input');
      Object.assign(input, { type: 'file', name: 'receipts' });
      const transfer = new DataTransfer();
      transfer.items.add(new File(['%PDF-1.4 sample'], filename, { type: contentType }));
      input.files = transfer.files;
      form.append(input);
      document.body.append(form);
      form.submit();
    },
    [name, type] as const,
  );
  await landed;
}

test('attaches files shared from other apps and lets go of them after saving', async ({ page }) => {
  const description = `Shared ${crypto.randomUUID().slice(0, 8)}`;
  await openWithWorker(page);
  await shareFile(page, 'först.pdf');
  await expect(entryForm(page).getByText('först.pdf')).toBeVisible();
  await shareFile(page, 'second.pdf');
  await expect(entryForm(page).getByText('först.pdf')).toBeVisible();
  await expect(entryForm(page).getByText('second.pdf')).toBeVisible();

  await entryForm(page).getByLabel('Amount').fill('12.30');
  await entryForm(page).getByLabel('Description').fill(description);
  await save(page);
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(entryForm(page).getByLabel('Amount')).toBeVisible();
  await expect(entryForm(page).getByText('second.pdf')).toBeHidden();

  await openTab(page, 'Entries');
  await page.getByLabel('Search').fill(description);
  await expect(page.locator('.card')).toHaveCount(1);
  await expect(page.locator('.card')).toContainText('Receipt 2');
});

test('forgets a shared file that was removed from the form', async ({ page }) => {
  await openWithWorker(page);
  await shareFile(page, 'wrong.pdf');
  await entryForm(page).getByRole('button', { name: 'Remove' }).click();
  await expect(entryForm(page).getByText('wrong.pdf')).toBeHidden();
  await page.reload();
  await expect(entryForm(page).getByLabel('Amount')).toBeVisible();
  await expect(entryForm(page).getByText('wrong.pdf')).toBeHidden();
});

test('refuses a shared file that is not a photo or a PDF, once', async ({ page }) => {
  await openWithWorker(page);
  await shareFile(page, 'notes.txt', 'text/plain');
  await expect(page.getByText('notes.txt: only photos and PDF files work')).toBeVisible();
  await page.reload();
  await expect(entryForm(page).getByLabel('Amount')).toBeVisible();
  await expect(page.getByText('notes.txt')).toBeHidden();
});

test('opens the screen named by an icon shortcut', async ({ page }) => {
  await page.goto('/?tab=report');
  await expect(page.getByRole('button', { name: 'Report' })).toHaveAttribute('aria-current', 'page');
});

test('shows the install button only when the browser offers it', async ({ page }) => {
  await page.goto('/');
  const install = page.getByRole('button', { name: 'Install the app on this device' });
  await expect(install).toBeHidden();
  await page.evaluate(() => {
    const offer = Object.assign(new Event('beforeinstallprompt'), {
      prompt: async () => {
        document.body.setAttribute('data-prompted', 'yes');
      },
    });
    window.dispatchEvent(offer);
  });
  await install.click();
  await expect(page.locator('body')).toHaveAttribute('data-prompted', 'yes');
  await expect(install).toBeHidden();
});
