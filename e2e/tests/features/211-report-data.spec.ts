import { expect, test } from '../fixtures/override';

test('show warning when event crosses midnight', async ({ page }) => {
  await page.goto('editor');

  await page.getByRole('button', { name: 'Edit' }).click();

  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();

  await page.getByRole('button', { name: 'Create event' }).click();
  await page.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();
  await page.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();
  await page
    .getByTestId('entry-2')
    .getByTestId('rundown-event')
    .getByTestId('entry__cue')
    .filter({ hasText: /^2$/ })
    .click();
  await page.getByTestId('entry-2').getByTestId('lock__end').click();
  await page.getByTestId('entry-2').getByTestId('time-input-timeEnd').click();
  await page.getByTestId('entry-2').getByTestId('time-input-timeEnd').fill('23h');
  await page.getByTestId('entry-2').getByTestId('time-input-timeEnd').press('Enter');
  await page
    .getByTestId('entry-3')
    .getByTestId('rundown-event')
    .getByTestId('entry__cue')
    .filter({ hasText: /^3$/ })
    .click();
  await page.getByTestId('entry-3').getByTestId('time-input-duration').click();
  await page.getByTestId('entry-3').getByTestId('time-input-duration').fill('2h');
  await page.getByTestId('entry-3').getByTestId('time-input-duration').press('Enter');

  await expect(page.getByTestId('editor-container').getByTestId('event-warning')).toBeVisible();
});

test('show day badge when event starts next day midnight', async ({ page }) => {
  await page.goto('editor');

  await page.getByRole('button', { name: 'Edit' }).click();

  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();

  await page.getByRole('button', { name: 'Create event' }).click();
  await page.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();
  await page.getByTestId('entry-2').getByTestId('lock__end').click();
  await page.getByTestId('entry-2').getByTestId('time-input-timeEnd').click();
  await page.getByTestId('entry-2').getByTestId('time-input-timeEnd').fill('0');
  await page.getByTestId('entry-2').getByTestId('time-input-timeEnd').press('Enter');
  await page.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();

  await expect(page.getByRole('button', { name: 'Day 2' })).toBeVisible();
});
