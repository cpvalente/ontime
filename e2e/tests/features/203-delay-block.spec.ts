import { expect, test } from '../fixtures/override';

test('cuesheet keyboard navigation skips hidden delays', async ({ context }) => {
  const editor = await context.newPage();
  const cuesheet = await context.newPage();
  await Promise.all([editor.goto('editor'), cuesheet.goto('cuesheet')]);

  await editor.getByRole('button', { name: 'Edit' }).click();
  await editor.getByRole('button', { name: 'Rundown menu' }).click();
  await editor.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await editor.getByRole('button', { name: 'Clear rundown' }).click();
  await editor.getByRole('button', { name: 'Create event' }).click();
  await editor.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();
  await editor.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Delay' }).click();

  await expect(cuesheet.getByTestId('cuesheet-delay-hidden')).toBeAttached();
  const titles = cuesheet.getByTestId('cuesheet-cell-title');
  await titles.first().focus();
  await cuesheet.keyboard.press('ArrowDown');
  await expect(titles.nth(1)).toBeFocused();
  await cuesheet.keyboard.press('ArrowUp');
  await expect(titles.first()).toBeFocused();
});

test('delays add time to events', async ({ page }) => {
  await page.goto('editor');

  // delete all events and add a new one
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Create event' }).click();

  // add data to new event
  await page.getByTestId('rundown').getByPlaceholder('Start').click();
  await page.getByTestId('rundown').getByPlaceholder('Start').fill('10m');
  await page.getByTestId('rundown').getByPlaceholder('Start').press('Enter');
  await page.getByTestId('rundown').getByPlaceholder('Duration').click();
  await page.getByTestId('rundown').getByPlaceholder('Duration').fill('20m');
  await page.getByTestId('rundown').getByPlaceholder('Duration').press('Enter');

  // add delay
  await page.getByRole('button', { name: 'Insert above' }).click();
  await page.getByRole('menuitem', { name: 'Delay' }).click();

  // fill positive delay
  await page.getByTestId('delay-input').click();
  await page.getByTestId('delay-input').fill('2m');
  await page.getByTestId('delay-input').press('Enter');
  await expect(page.getByText('New start 00:12')).toBeVisible();

  // make negative delay
  await page.getByTestId('delay-input').fill('-2m');
  await page.getByTestId('delay-input').press('Enter');
  await expect(page.getByText('New start 00:08')).toBeVisible();

  // apply delay
  await page.getByRole('button', { name: 'Make permanent' }).click();
  await expect(page.getByTestId('rundown').getByTestId('time-input-timeStart')).toHaveText('00:08:00');

  // add new delay
  await page.getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^1$/ }).click();
  await page.getByRole('button', { name: 'Insert above' }).click();
  await page.getByRole('menuitem', { name: 'Delay' }).click();
  await page.getByTestId('delay-input').click();
  await page.getByTestId('delay-input').fill('10m');
  await page.getByTestId('delay-input').press('Enter');
  await expect(page.getByText('New start 00:18')).toBeVisible();

  // cancel delay
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByTestId('rundown').getByTestId('time-input-timeStart')).toHaveText('00:08:00');
  await expect(page.getByText('New start 00:18')).toHaveCount(0);
});

test('delays are shown in the editor, cuesheet and backstage', async ({ page }) => {
  await page.goto('editor');

  // add a test event
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Create event' }).click();

  await page.getByTestId('rundown').getByTestId('time-input-timeStart').click();
  await page.getByTestId('rundown').getByTestId('time-input-timeStart').fill('10');
  await page.getByTestId('rundown').getByTestId('time-input-timeStart').press('Enter');
  await page.getByTestId('rundown').getByTestId('time-input-duration').click();
  await page.getByTestId('rundown').getByTestId('time-input-duration').fill('10');
  await page.getByTestId('rundown').getByTestId('time-input-duration').press('Enter');
  await page.getByTestId('entry__title').click();
  await page.getByTestId('entry__title').fill('test');
  await page.getByTestId('entry__title').press('Enter');
  await expect(page.getByTestId('entry-1').locator('#entry-status')).toHaveAttribute('data-timerType', 'count-down');

  // add a delay
  await page.getByRole('button', { name: 'Insert above' }).click();
  await page.getByRole('menuitem', { name: 'Delay' }).click();
  await page.getByTestId('delay-input').click();
  await page.getByTestId('delay-input').fill('1');
  await page.getByTestId('delay-input').press('Enter');

  // delay is shown in the editor
  await expect(page.getByText('New start 00:11')).toBeVisible();

  // delay is shown in the cuesheet
  await page.goto('cuesheet');
  await expect(page.getByTestId('cuesheet-delay').getByRole('cell', { name: '+1m', exact: true })).toBeVisible();

  // delay is shown in the backstage view
  await page.goto('backstage');
  await expect(page.getByText('00:11→00:21')).toBeVisible();
});

test('a delay can be announced, changed and removed in Run', async ({ page }) => {
  await page.goto('editor');
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Create event' }).click();
  await page.getByTestId('rundown').getByPlaceholder('Start').fill('1h');
  await page.getByTestId('rundown').getByPlaceholder('Start').press('Enter');
  await page.getByRole('button', { name: 'Run', exact: true }).click();

  // announce it from the event
  await page.getByTestId('rundown-event').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Delay from here' }).click();
  await expect(page.getByTestId('delay-input')).toBeFocused();
  await page.keyboard.type('10');
  await page.keyboard.press('Enter');
  await expect(page.getByText('New start 01:10')).toBeVisible();

  // change it in its row
  await page.getByTestId('delay-value').click();
  await page.getByTestId('delay-input').fill('-5');
  await page.getByTestId('delay-input').press('Enter');
  await expect(page.getByText('New start 00:55')).toBeVisible();

  // the schedule only changes in Edit
  await expect(page.getByRole('button', { name: 'Make permanent' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByTestId('rundown-delay')).toHaveCount(0);
});

test('a delay shows the new start while typing, and is typed again from its event', async ({ page }) => {
  await page.goto('editor');
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Create event' }).click();
  await page.getByTestId('rundown').getByPlaceholder('Duration').fill('10m');
  await page.getByTestId('rundown').getByPlaceholder('Duration').press('Enter');

  // a second event, 5 minutes after the end of the first
  await page.getByTestId('quick-add-buttons').last().getByRole('button', { name: 'Event' }).click();
  const second = page.getByTestId('entry-2');
  await second.getByPlaceholder('Start').fill('15m');
  await second.getByPlaceholder('Start').press('Enter');
  await expect(second.getByPlaceholder('Start')).toHaveValue('00:15:00');

  const delay = page.getByTestId('rundown-delay');
  const delayFromSecond = async () => {
    await second.getByTestId('rundown-event').click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Delay from here' }).click();
    await expect(page.getByTestId('delay-input')).toBeFocused();
  };
  await delayFromSecond();

  // the gap absorbs 5 minutes, and nothing is announced yet
  await page.keyboard.type('5');
  await expect(delay).toContainText('On plan at 00:15:00');
  await page.getByTestId('delay-input').fill('10');
  await expect(delay).toContainText('New start 00:20:00');
  await expect(second.getByText('New start')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(second.getByText('New start 00:20')).toBeVisible();
  await expect(delay).not.toContainText('New start');
});

test('a delay without a value goes away with Enter or Escape', async ({ page }) => {
  await page.goto('editor');
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Create event' }).click();
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page.getByTestId('rundown-event').click();

  const delay = page.getByTestId('rundown-delay');
  const input = page.getByTestId('delay-input');
  await page.keyboard.press('Alt+Shift+D');
  await expect(input).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(delay).toHaveCount(0);

  // the cursor is back on the event
  await page.keyboard.press('Alt+Shift+D');
  await expect(input).toBeFocused();
  await page.keyboard.type('10');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('delay-value')).toContainText('+10m');

  // Escape keeps the value
  await input.fill('0');
  await input.press('Escape');
  await expect(page.getByTestId('delay-value')).toContainText('+10m');
  await input.fill('0');
  await input.press('Enter');
  await expect(delay).toHaveCount(0);
});

test('a delay is typed in the list, not beside the table', async ({ page }) => {
  await page.goto('editor');
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Create event' }).click();
  await page.getByTestId('entry__title').fill('Keynote');
  await page.getByTestId('entry__title').press('Enter');
  const title = page.getByRole('list', { name: 'Titles' }).getByText('Keynote');
  const delayFromHere = page.getByRole('menuitem', { name: 'Delay from here' });

  await title.click({ button: 'right' });
  await expect(delayFromHere).toBeEnabled();
  await page.keyboard.press('Escape');

  await page.getByText('Table', { exact: true }).click();
  await title.click({ button: 'right' });
  await expect(delayFromHere).toBeDisabled();
  await page.getByRole('menuitem', { name: 'Insert below' }).click();
  await expect(page.getByRole('menuitem', { name: 'Milestone' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Delay', exact: true })).toHaveCount(0);
});

test('making a delay permanent names the events which lose their announced start', async ({ page }) => {
  await page.goto('editor');
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Create event' }).click();
  await page.getByTestId('rundown').getByPlaceholder('Start').fill('1h');
  await page.getByTestId('rundown').getByPlaceholder('Start').press('Enter');
  await page.getByTestId('rundown').getByPlaceholder('Duration').fill('10m');
  await page.getByTestId('rundown').getByPlaceholder('Duration').press('Enter');
  await page.getByTestId('quick-add-buttons').last().getByRole('button', { name: 'Event' }).click();

  // announced before the start of the event above it, which cannot be planned
  await page.getByTestId('entry-2').getByTestId('rundown-event').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Delay from here' }).click();
  await page.getByTestId('delay-input').fill('-15');
  await page.getByTestId('delay-input').press('Enter');
  await expect(page.getByText('New start 00:55')).toBeVisible();

  await page.getByTestId('rundown-delay').click();
  await page.getByRole('button', { name: 'Make permanent' }).click();
  const notice = page.getByRole('dialog');
  await expect(notice).toContainText('Announced start changed');
  await expect(notice).toContainText('00:55:00 → 01:10:00');
  await notice.getByRole('button', { name: 'Close' }).last().click();
  await expect(page.getByTestId('rundown-delay')).toHaveCount(0);
});
