import { expect, test } from './ledger';

test('shows the way to sign in when the session has ended', async ({ page }) => {
  await page.route('**/api/lists', (route) => route.fulfill({ status: 401, json: { error: 'Please sign in' } }));
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Sign in with Google' })).toHaveAttribute('href', '/api/sign-in');
});

test('does not ask a signed-in person to sign in', async ({ page }) => {
  const loaded = page.waitForResponse('**/api/lists');
  await page.goto('/');
  await loaded;
  await expect(page.getByRole('button', { name: 'Save' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign in with Google' })).toHaveCount(0);
});
