import type { Page } from '@playwright/test';

import { expect, test } from '../fixtures/override';

async function openRecipePicker(page: Page) {
  await page.goto('editor?settings=integrations__automations');
  const newButton = page.getByRole('heading', { name: 'Automations New' }).getByRole('button');
  await newButton.scrollIntoViewIfNeeded();
  await newButton.click();
  await page.getByRole('menuitem', { name: 'From a recipe' }).click();
}

test.describe('Automation recipes', () => {
  test('lists recipes in a tab for each software, narrowed by the search', async ({ page }) => {
    await openRecipePicker(page);

    await page.getByRole('tab', { name: /^QLab/ }).click();
    await expect(page.getByRole('button', { name: /^GO/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^panic/ })).toBeVisible();

    await page.getByRole('textbox', { name: 'Search recipes' }).fill('qlab go');
    await expect(page.getByRole('tab')).toHaveCount(1);
    await expect(page.getByRole('tab', { name: /^QLab/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^panic/ })).toBeHidden();

    await page.getByRole('textbox', { name: 'Search recipes' }).fill('nothing like this');
    await expect(page.getByText('No recipes match "nothing like this"')).toBeVisible();
  });

  test('creates an automation from a recipe, previewing it as the settings change', async ({ page }) => {
    await openRecipePicker(page);
    await page.getByRole('tab', { name: /^QLab/ }).click();
    await page.getByRole('button', { name: /^GO/ }).click();

    const preview = page.locator('fieldset[aria-label="Resulting automation"]');
    await expect(preview.locator('input[name="outputs.0.targetIP"]')).toHaveValue('127.0.0.1');

    await page.getByRole('textbox', { name: 'IP address' }).fill('10.0.0.5');
    await expect(preview.locator('input[name="outputs.0.targetIP"]')).toHaveValue('10.0.0.5');

    const created = page.waitForResponse(
      (response) => response.url().endsWith('/automations/automation') && response.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Create' }).click();
    await created;

    const row = page.getByRole('row').filter({ hasText: 'QLab: GO' });
    await expect(row).toBeVisible();
    await expect(row.getByText('On Start')).toBeVisible();

    await row.getByRole('button', { name: 'Delete QLab: GO' }).click();
    await page.getByRole('button', { name: 'Delete automation' }).click();
    await expect(row).toBeHidden();
  });

  test('enter leaves the field of a recipe without creating the automation', async ({ page }) => {
    await openRecipePicker(page);
    await page.getByRole('tab', { name: /^QLab/ }).click();
    await page.getByRole('button', { name: /^GO/ }).click();

    const address = page.getByRole('textbox', { name: 'IP address' });
    await address.fill('10.0.0.5');
    await address.press('Enter');

    await expect(address).not.toBeFocused();
    await expect(page.getByRole('button', { name: 'Create' })).toBeEnabled();
  });
});

test('enter leaves the field of the automation editor without saving', async ({ page }) => {
  await page.goto('editor?settings=integrations__automations');
  await page.getByRole('heading', { name: 'Automations New' }).getByRole('button').click();
  await page.getByRole('menuitem', { name: 'Blank' }).click();

  const title = page.getByRole('textbox', { name: 'Title' });
  await title.fill('Not saved yet');
  await title.press('Enter');

  await expect(title).not.toBeFocused();
  await expect(page.getByRole('button', { name: 'Save automation' })).toBeEnabled();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Not saved yet' })).toBeHidden();
});
