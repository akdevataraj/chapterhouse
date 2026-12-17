// Optional real-Chrome tests. Included for the recipient; NOT run during this delivery.
import { test, expect } from '@playwright/test';
test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your next chapter starts here.' })).toBeVisible();
  await expect(page.locator('.book-card')).toHaveCount(8);
});
test('catalog filters, searches, sorts and loads more', async ({ page }) => {
  await page.getByRole('button', { name: 'Mystery', exact: true }).click();
  await expect(page.locator('.book-card')).toHaveCount(2);
  await page.getByRole('button', { name: 'All books', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search the collection' }).fill('Jane Austen');
  await expect(page.locator('.book-card')).toHaveCount(2);
  await page.getByRole('textbox', { name: 'Search the collection' }).fill('');
  await page.getByRole('combobox', { name: 'Sort books' }).selectOption('price-asc');
  await expect(page.locator('.book-card').first()).toContainText('$8.99');
  await page.getByRole('button', { name: 'A few more good books' }).click();
  await expect(page.locator('.book-card')).toHaveCount(16);
});
test('reading list survives a page refresh', async ({ page }) => {
  const card = page.locator('.book-card').first();
  const save = card.getByRole('button', { name: /^Save / });
  await save.click();
  await expect(save).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await page.getByRole('button', { name: 'Reading list, 1 saved books' }).click();
  await expect(page.locator('.book-card')).toHaveCount(1);
});
test('bag totals, quantity and MongoDB persistence', async ({ page }) => {
  await page.getByRole('button', { name: 'Add Meditations to bag', exact: true }).click();
  await page.getByRole('button', { name: 'Open book bag, 1 items' }).click();
  let dialog = page.getByRole('dialog');
  await expect(dialog.getByText('$13.98', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Increase quantity of Meditations' }).click();
  await expect(dialog.getByRole('heading', { name: 'Your book bag (2)' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close dialog' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Open book bag, 2 items' })).toBeVisible();
});
test('demo payment requires consent, a separate approval, and a saved receipt', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Add Meditations to bag', exact: true }).click();
  await page.getByRole('button', { name: 'Open book bag, 1 items' }).click();
  await page.getByRole('button', { name: 'Continue to demo checkout' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: /Review payment/ })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Use sample details' }).click();
  await dialog.getByRole('checkbox').check();
  await expect(dialog.getByRole('button', { name: /Review payment/ })).toBeEnabled();
  await dialog.getByRole('button', { name: /Review payment/ }).click();
  await expect(dialog.getByRole('button', { name: 'Approve demo payment' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Approve demo payment' }).click();
  await expect(page.getByRole('heading', { name: 'A new chapter, confirmed.' })).toBeVisible();
  await expect(page.getByText(/CH-[a-f0-9-]{36}/)).toBeVisible();
});
test('concierge discloses guided mode, shows tools, and does not overflow', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.getByRole('button', { name: 'Open book concierge' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Guided mode · rule-based catalog tools')).toBeVisible();
  await dialog
    .getByRole('textbox', { name: 'Message the book concierge' })
    .fill('A philosophy book under $10');
  await dialog.getByRole('button', { name: 'Send message' }).click();
  await expect(dialog.getByText('1 catalog tool used')).toBeVisible();
  await expect(dialog.locator('.agent-book')).toHaveCount(2);
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    )
    .toBe(true);
  expect(errors).toEqual([]);
});
