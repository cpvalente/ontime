import { expect, test } from '../fixtures/override';

test('Rearrange while playing', async ({ page }) => {
  await page.goto('rundown');
  await page.getByRole('button', { name: 'Edit' }).click();

  // clear rundown
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();

  // create events
  await page.getByRole('button', { name: 'Create event' }).click();
  await page.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();
  await page.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();

  // start event 2
  await page.getByTestId('entry-2').getByRole('button', { name: 'Start event' }).click();
  await expect(page.getByTestId('entry-2').getByTestId('rundown-event')).toHaveAttribute('data-running');

  // move event 2 up
  await page
    .getByTestId('entry-2')
    .getByTestId('rundown-event')
    .getByTestId('entry__cue')
    .filter({ hasText: /^2$/ })
    .click();
  await page
    .getByTestId('entry-2')
    .getByTestId('rundown-event')
    .getByTestId('entry__cue')
    .filter({ hasText: /^2$/ })
    .press('Alt+Control+ArrowUp');

  // event CUE1 should new be entry 2
  await expect(
    page.getByTestId('entry-2').getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^1$/ }),
  ).toBeVisible();
  // but entry 1 should be the one playing (it will be unlinked as it will be the first event)
  await expect(page.getByTestId('entry-1').getByTestId('rundown-event')).toHaveAttribute('data-running');
});

test('flag and unflag an event while playing', async ({ context }) => {
  const page = await context.newPage();
  const cuesheet = await context.newPage();
  await page.goto('editor/');
  // the time of the next flag shows in the cuesheet, the editor marks its title
  await cuesheet.goto('cuesheet');
  const flaggedTitle = page.getByRole('list', { name: 'Titles' }).getByLabel('Flagged');
  await page.getByRole('button', { name: 'Edit' }).click();

  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Create event' }).click();
  await page.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();

  //start the the first event
  await page.getByTestId('entry-1').getByRole('button', { name: 'Start event' }).click();

  await expect(cuesheet.getByTestId('next-flag')).toContainText('––:––:––');

  // set the flag
  await page
    .getByTestId('entry-2')
    .getByTestId('rundown-event')
    .getByTestId('entry__cue')
    .filter({ hasText: /^2$/ })
    .click({
      button: 'right',
    });
  await page.getByRole('menuitem', { name: 'Add flag' }).click();

  await expect(flaggedTitle).toBeVisible();
  await expect(cuesheet.getByTestId('next-flag')).not.toContainText('––:––:––');

  // remove the flag again
  await page
    .getByTestId('entry-2')
    .getByTestId('rundown-event')
    .getByTestId('entry__cue')
    .filter({ hasText: /^2$/ })
    .click({
      button: 'right',
    });
  await page.getByRole('menuitem', { name: 'Remove flag' }).click();

  await expect(flaggedTitle).toHaveCount(0);
  await expect(cuesheet.getByTestId('next-flag')).toContainText('––:––:––');
});
