import type { Page } from '@playwright/test';

import { expect, test } from '../fixtures/override';

const fileToUpload = 'e2e/tests/fixtures/Ontime rundown template v4.xlsx';

test('imports spreadsheet and applies imported rundown to editor', async ({ page }) => {
  await page.goto('editor');
  await page.getByRole('button', { name: 'Edit' }).click();

  // clear the rundown
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(0);

  // open the spreadsheet
  await page.getByRole('button', { name: 'Toggle settings' }).click();
  await page.getByRole('button', { name: 'Rundown', exact: true }).click();
  await page.getByRole('button', { name: 'Import spreadsheet' }).first().click();
  await expect(page.getByRole('heading', { name: 'Import spreadsheet' })).toBeVisible();

  // upload the spreadsheet
  const fileChooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import from spreadsheet', exact: true }).click();
  const fileChooser = await fileChooserPromise;
  await fileChooser.setFiles(fileToUpload);
  const worksheetSelect = page.getByRole('combobox', { name: 'Worksheet', exact: true });
  await expect(worksheetSelect).toBeVisible();
  await worksheetSelect.click();
  await page.getByRole('option', { name: 'Event schedule advanced' }).click();
  await expect(worksheetSelect).toContainText('Event schedule advanced');

  // apply import
  await page.getByRole('button', { name: 'Preview import' }).click();
  await page.getByRole('button', { name: 'Apply import' }).click();
  await expect(page.getByText('Import complete')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open editor' })).toBeVisible();
  await page.getByRole('button', { name: 'Import another' }).click();

  // verify the data in the rundown
  await page.getByRole('button', { name: 'Close settings' }).scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Close settings' }).click();

  await expectGroupSummary(page, {
    title: 'Morning Sessions',
    entries: '5 entries',
    start: '10:00',
    end: '12:00',
    duration: '2h',
  });
  await expectGroupSummary(page, {
    title: 'Lunch',
    entries: '1 entry',
    start: '12:00',
    end: '13:00',
    duration: '1h',
  });
  await expectGroupSummary(page, {
    title: 'Afternoon Sessions',
    entries: '4 entries',
    start: '13:00',
    end: '14:00',
    duration: '1h',
  });

  await expectTitle(page, 'Lunch / Countdown to next session');

  await expectTitle(page, '11:30 - House staff setup lunch in lobby');
});

async function expectGroupSummary(
  page: Page,
  {
    title,
    entries,
    start,
    end,
    duration,
  }: { title: string; entries: string; start: string; end: string; duration: string },
) {
  const group = page.getByTestId('rundown-group').filter({ has: page.getByText(title, { exact: true }) });

  await expect(group).toHaveCount(1);
  await expect(group).toContainText(start);
  await expect(group).toContainText(end);
  await expect(group).toContainText(duration);

  // a collapsed group says how many entries it holds
  await group.getByRole('button', { name: 'Collapse' }).click();
  await expect(group).toContainText(entries);
  await group.getByRole('button', { name: 'Expand' }).click();
}

async function expectTitle(page: Page, value: string) {
  await expect(page.getByTestId('rundown').getByText(value, { exact: true })).toHaveCount(1);
}
