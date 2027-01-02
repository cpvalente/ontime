import { expect, test } from '../fixtures/override';

test('Copy-paste', async ({ page }) => {
  await page.goto('rundown');
  await page.getByRole('button', { name: 'Edit' }).click();

  // clear rundown
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();

  // create event
  await page.getByRole('button', { name: 'Create event' }).click();
  await page.getByTestId('entry-1').click();
  await page.getByLabel('Cue', { exact: true }).click();
  await page.getByLabel('Cue', { exact: true }).fill('4');
  await page.getByLabel('Cue', { exact: true }).press('Enter');
  await page.getByTestId('entry-1').click();
  await page.getByTestId('entry__title').click();
  await page.getByTestId('entry__title').fill('test');
  await page.getByTestId('entry__title').press('Enter');

  // copy paste below
  await page.getByTestId('rundown-event').locator('div').filter({ hasText: '4' }).click();
  await page.getByTestId('rundown-event').locator('div').filter({ hasText: '4' }).press('ControlOrMeta+c');
  await page.getByTestId('rundown-event').locator('div').filter({ hasText: '4' }).press('ControlOrMeta+v');

  // assert
  await expect(page.getByTestId('entry-2')).toBeVisible();
  await expect(page.getByTestId('entry-2')).toContainText('test');
  await expect(
    page.getByTestId('entry-2').getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^4$/ }),
  ).toBeVisible();
});

test('Cut-paste', async ({ page }) => {
  await page.goto('rundown');
  await page.getByRole('button', { name: 'Edit' }).click();

  // clear rundown
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();

  // create events
  await page.getByRole('button', { name: 'Create event' }).click();
  await page.getByTestId('entry-1').getByTestId('entry__title').click();
  await page.getByTestId('entry-1').getByTestId('entry__title').fill('first');
  await page.getByTestId('entry-1').getByTestId('entry__title').press('Enter');

  await page.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();
  await page.getByTestId('entry-2').getByTestId('entry__title').click();
  await page.getByTestId('entry-2').getByTestId('entry__title').fill('second');
  await page.getByTestId('entry-2').getByTestId('entry__title').press('Enter');

  // cut first event, paste below second
  await page
    .getByTestId('entry-1')
    .getByTestId('rundown-event')
    .getByTestId('entry__cue')
    .filter({ hasText: /^1$/ })
    .click();
  await page
    .getByTestId('entry-1')
    .getByTestId('rundown-event')
    .getByTestId('entry__cue')
    .filter({ hasText: /^1$/ })
    .press('ControlOrMeta+x');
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
    .press('ControlOrMeta+v');

  // we can verify that the entries have swapped places
  await expect(page.getByTestId('rundown').locator('[data-field="title"]')).toHaveText(['second', 'first']);
});

test('Move', async ({ page }) => {
  await page.goto('rundown');
  await page.getByRole('button', { name: 'Edit' }).click();

  // clear rundown
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(0);

  // create events
  await page.getByRole('button', { name: 'Create event' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(1);
  await page.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(2);
  await page.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(3);

  // copy move down
  await page
    .getByTestId('entry-1')
    .getByTestId('rundown-event')
    .getByTestId('entry__cue')
    .filter({ hasText: /^1$/ })
    .click();
  await page
    .getByTestId('entry-1')
    .getByTestId('rundown-event')
    .getByTestId('entry__cue')
    .filter({ hasText: /^1$/ })
    .press('Alt+Control+ArrowDown');
  await expect(
    page.getByTestId('entry-2').getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^1$/ }),
  ).toBeVisible();

  // move entry three up twice, faster than the server replies: both moves apply
  await page
    .getByTestId('entry-3')
    .getByTestId('rundown-event')
    .getByTestId('entry__cue')
    .filter({ hasText: /^3$/ })
    .click();
  await page.keyboard.press('Alt+ControlOrMeta+ArrowUp');
  await page.keyboard.press('Alt+ControlOrMeta+ArrowUp');
  await expect(
    page.getByTestId('entry-1').getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^3$/ }),
  ).toBeVisible();
  await expect(
    page.getByTestId('entry-2').getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^2$/ }),
  ).toBeVisible();
});

test('Add group', async ({ page }) => {
  await page.goto('rundown');
  await page.getByRole('button', { name: 'Edit' }).click();

  // clear rundown
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(0);
  await expect(page.getByTestId('rundown-group')).toHaveCount(0);

  // create events
  await page.getByRole('button', { name: 'Create event' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(1);
  await expect(page.getByTestId('rundown-group')).toHaveCount(0);
  await page.getByPlaceholder(/event title/i).fill('test');
  await page.getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^1$/ }).click();

  // add group below
  await page.getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^1$/ }).press('Alt+G');
  await expect(page.getByTestId('rundown-event')).toHaveCount(1);
  await expect(page.getByTestId('rundown-group')).toHaveCount(1);
  await page.getByTestId('rundown-group').getByTestId('entry__title').click();
  await page.getByTestId('rundown-group').getByTestId('entry__title').fill('group below');

  // add group above
  await page.getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^1$/ }).click();
  await page.getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^1$/ }).press('Alt+Shift+G');
  await expect(page.getByTestId('rundown-event')).toHaveCount(1);
  await expect(page.getByTestId('rundown-group')).toHaveCount(2);
  await page.getByTestId('entry__title').first().click();
  await page.getByTestId('entry__title').first().fill('group above');
  await page.getByTestId('entry__title').first().press('Enter');

  await expect(page.getByTestId('rundown').locator('[data-field="title"]')).toHaveText([
    'group above',
    'test',
    'group below',
  ]);
});

test('Add delay', async ({ page }) => {
  await page.goto('rundown');
  await page.getByRole('button', { name: 'Edit' }).click();

  // clear rundown
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(0);
  await expect(page.getByTestId('rundown-delay')).toHaveCount(0);

  // create events
  await page.getByRole('button', { name: 'Create event' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(1);
  await expect(page.getByTestId('rundown-delay')).toHaveCount(0);
  await page.getByTestId('entry-1').click();
  await page.getByTestId('entry__title').press('Escape');

  // add delay below
  await page.getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^1$/ }).press('Alt+D');
  await expect(page.getByTestId('rundown-event')).toHaveCount(1);
  await expect(page.getByTestId('rundown-delay')).toHaveCount(1);
  await expect(page.getByTestId('delay-input')).toBeVisible();

  // the new delay is selected, so Enter types in it
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('delay-input')).toBeFocused();
  // left at 0m it would go away
  await page.keyboard.type('5');
  await page.keyboard.press('Enter');

  // in an event Enter types in the title
  await page.getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^1$/ }).click();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('entry__title')).toBeFocused();
  await page.keyboard.press('Escape');

  // add delay above
  await page.getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^1$/ }).press('Alt+Shift+D');
  await expect(page.getByTestId('rundown-event')).toHaveCount(1);
  await expect(page.getByTestId('rundown-delay')).toHaveCount(2);
  await expect(page.getByTestId('entry-0').getByTestId('rundown-delay')).toBeVisible();
});

test('Add event', async ({ page }) => {
  await page.goto('rundown');
  await page.getByRole('button', { name: 'Edit' }).click();

  // clear rundown
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(0);

  // create events
  await page.getByRole('button', { name: 'Create event' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(1);
  await page.getByTestId('entry-1').click();
  await page.getByTestId('entry__title').press('Escape');

  // add event below
  await page.getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^1$/ }).press('Alt+E');
  await expect(page.getByTestId('rundown-event')).toHaveCount(2);
  await expect(
    page.getByTestId('entry-2').getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^2$/ }),
  ).toBeVisible();

  // add event above
  await page.getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^1$/ }).press('Alt+Shift+E');
  await expect(page.getByTestId('rundown-event')).toHaveCount(3);
  await expect(
    page.getByTestId('entry-1').getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^1$/ }),
  ).toBeVisible();
});

test('Delete event', async ({ page }) => {
  await page.goto('rundown');
  await page.getByRole('button', { name: 'Edit' }).click();

  // clear rundown
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(0);

  // create event
  await page.getByRole('button', { name: 'Create event' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(1);

  // delete event
  await page.getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^1$/ }).click();
  await page.getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^1$/ }).press('Alt+Backspace');
  await expect(page.getByTestId('rundown-event')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Create event' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create group' })).toBeVisible();
});

test('Finder searches the rundown and reveals a result', async ({ page }) => {
  await page.goto('rundown');
  await page.getByRole('button', { name: 'Edit' }).click();

  // clear rundown
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(0);

  // two events, where the one we are looking for is identified only by its note
  await page.getByRole('button', { name: 'Create event' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(1);
  await page.getByTestId('entry-1').click();
  await page.getByTestId('entry__title').press('Escape');
  await page.getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^1$/ }).press('Alt+E');
  await expect(page.getByTestId('rundown-event')).toHaveCount(2);

  await page.getByTestId('entry-1').getByTestId('entry__title').click();
  await page.getByTestId('entry-1').getByTestId('entry__title').fill('opening');
  await page.getByTestId('entry-1').getByTestId('entry__title').press('Enter');
  await page.getByTestId('entry-2').getByTestId('entry__title').click();
  await page.getByTestId('entry-2').getByTestId('entry__title').fill('closing');
  await page.getByTestId('entry-2').getByTestId('entry__title').press('Enter');

  await page.getByTestId('entry-2').click();
  await page.getByLabel('Note', { exact: true }).fill('remember the zebrafish');
  await page.getByLabel('Note', { exact: true }).press('Tab');

  // the shortcut has to work from a focused field, which is where it is usually reached for
  await page.getByTestId('entry-2').getByTestId('entry__title').click();
  await page.keyboard.press('ControlOrMeta+f');
  await expect(page.getByPlaceholder('Search...')).toBeFocused();

  // a bare query reaches the note, and the result names the field it matched
  await page.getByPlaceholder('Search...').fill('zebrafish');
  await expect(page.getByTestId('finder-result')).toHaveCount(1);
  await expect(page.getByTestId('finder-result-match')).toContainText('Note');

  // a badge scopes the search to one field, without putting syntax in the input
  const titleFilter = page.getByTestId('finder-filters').getByRole('button', { name: 'Title', exact: true });
  await titleFilter.click();
  await expect(page.getByPlaceholder('Search...')).toHaveValue('zebrafish');
  await expect(page.getByTestId('finder-result')).toHaveCount(0);

  // pressing it again searches every field once more
  await titleFilter.click();
  await expect(page.getByTestId('finder-result')).toHaveCount(1);

  // choosing a result closes the finder and selects the entry in the rundown
  await page.getByPlaceholder('Search...').press('Enter');
  await expect(page.getByPlaceholder('Search...')).toBeHidden();
  await expect(page.getByTestId('entry-2').getByTestId('rundown-event')).toHaveAttribute('data-selected', 'true');
});

test('Open settings', async ({ page }) => {
  await page.goto('editor');
  await expect(page.getByTestId('panel-rundown')).toBeVisible();

  await page.keyboard.press('ControlOrMeta+,');
  await expect(page.getByRole('button', { name: 'Close settings' })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Close settings' })).toBeHidden();
});

test('Type titles and times from the keyboard', async ({ page }) => {
  await page.goto('editor');
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('button', { name: 'Rundown menu' }).click();
  await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Clear rundown' }).click();
  await page.getByRole('button', { name: 'Create event' }).click();
  await expect(page.getByTestId('rundown-event')).toHaveCount(1);
  for (const count of [2, 3]) {
    await page.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();
    await expect(page.getByTestId('rundown-event')).toHaveCount(count);
  }

  const title = (index: number) => page.getByTestId(`entry-${index}`).getByTestId('entry__title');
  const start = (index: number) => page.getByTestId(`entry-${index}`).getByTestId('time-input-timeStart');
  const end = (index: number) => page.getByTestId(`entry-${index}`).getByTestId('time-input-timeEnd');
  const duration = (index: number) => page.getByTestId(`entry-${index}`).getByTestId('time-input-duration');

  // Enter types in the selected entry
  await page.keyboard.press('Escape');
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expect(title(1)).toBeFocused();

  // down saves and stays in the same field
  await page.keyboard.type('One');
  await page.keyboard.press('ArrowDown');
  await expect(title(2)).toBeFocused();
  await page.keyboard.type('Two');

  // Tab goes through the times, past the link and the locks
  await page.keyboard.press('Tab');
  await expect(start(2)).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(duration(2)).toBeFocused();
  await page.keyboard.type('5m');
  await page.keyboard.press('Tab');
  await expect(title(3)).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(duration(2)).toBeFocused();
  await expect(duration(2)).toHaveValue('00:05:00');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.type('7m');

  // Enter saves, and once more types in the title
  await page.keyboard.press('Enter');
  await expect(duration(1)).not.toBeFocused();
  await expect(duration(1)).toHaveValue('00:07:00');
  await page.keyboard.press('Enter');
  await expect(title(1)).toBeFocused();

  await page.keyboard.press('ArrowDown');
  await expect(title(1)).toHaveText('One');
  await expect(title(2)).toHaveValue('Two');

  // the first Tab after a click on a row goes to its title
  await page
    .getByTestId('entry-3')
    .getByTestId('rundown-event')
    .getByTestId('entry__cue')
    .filter({ hasText: /^3$/ })
    .click();
  await page.keyboard.press('Tab');
  await expect(title(3)).toBeFocused();
  await page.keyboard.press('Shift+Tab');

  // passing through leaves the times as they are, typing one sets it
  const row = page.getByTestId('entry-2');
  await expect(row.getByLabel('Link start to previous end')).toHaveAttribute('aria-pressed', 'true');
  await expect(row.getByLabel('Lock duration')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Shift+Tab');
  await expect(end(2)).toBeFocused();
  await page.keyboard.type('20m');
  await page.keyboard.press('Enter');
  await expect(row.getByLabel('Lock end')).toHaveAttribute('aria-pressed', 'true');
  await expect(duration(2)).toHaveValue('00:13:00');
  await expect(row.getByLabel('Link start to previous end')).toHaveAttribute('aria-pressed', 'true');

  // Enter leaves an untouched time as it is, its button locks it, and clearing one releases it
  await duration(2).click();
  await page.keyboard.press('Enter');
  await expect(row.getByLabel('Lock end')).toHaveAttribute('aria-pressed', 'true');
  await row.getByLabel('Lock duration').click();
  await expect(row.getByLabel('Lock duration')).toHaveAttribute('aria-pressed', 'true');
  await duration(2).fill('');
  await page.keyboard.press('Enter');
  await expect(row.getByLabel('Lock end')).toHaveAttribute('aria-pressed', 'true');
  await expect(duration(2)).toHaveValue('00:13:00');
});
