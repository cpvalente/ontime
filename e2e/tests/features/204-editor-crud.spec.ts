import { expect, test } from '../fixtures/override';

test('CRUD operations on the rundown', async ({ page }) => {
  await page.goto('editor');

  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(0);
  await expect(page.getByTestId('rundown-delay')).toHaveCount(0);
  await expect(page.getByTestId('rundown-group')).toHaveCount(0);

  // create event from the rundown empty button
  await page.getByRole('button', { name: 'Create event' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(1);
  await expect(page.getByTestId('rundown-delay')).toHaveCount(0);
  await expect(page.getByTestId('rundown-group')).toHaveCount(0);

  // create groups using the quick add buttons
  await page.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Group' }).click();
  await page.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Delay' }).click();
  await page.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(2);
  await expect(page.getByTestId('rundown-delay')).toHaveCount(1);
  await expect(page.getByTestId('rundown-group')).toHaveCount(1);

  // test quick add options - star2+5-t is last end
  await page.getByTestId('entry-2').getByTestId('time-input-duration').fill('20m');
  await page.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();
  await expect(page.getByTestId('entry-3').getByTestId('time-input-timeStart')).toHaveValue('00:30:00');
  await expect(page.getByTestId('rundown-event')).toHaveCount(3);
  await expect(page.getByTestId('rundown-delay')).toHaveCount(1);
  await expect(page.getByTestId('rundown-group')).toHaveCount(1);

  // test quick add options
  await page.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(4);
  await expect(page.getByTestId('rundown-delay')).toHaveCount(1);
  await expect(page.getByTestId('rundown-group')).toHaveCount(1);

  await expect(page.getByTestId('entry-4').locator('#entry-status')).toHaveAttribute('data-timerType', 'count-down');
});
