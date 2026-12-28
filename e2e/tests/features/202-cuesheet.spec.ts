import { expect, test } from '../fixtures/override';

test('cuesheet displays events', async ({ page }) => {
  await page.goto('cuesheet');
  await expect(page.getByTestId('cuesheet')).toBeVisible();
  await expect(page.getByTestId('cuesheet-event').first()).toBeVisible();
});

test('cuesheet persists column visibility', async ({ page }) => {
  await page.goto('cuesheet');

  const noteHeader = page.getByRole('columnheader', { name: 'Note', exact: true });
  const noteCell = page.getByTestId('cuesheet-event').first().getByTestId('cuesheet-cell-note');
  await expect(noteHeader).toBeVisible();
  await expect(noteCell).toBeVisible();

  await page.getByRole('button', { name: 'Table options' }).click();
  await page.getByRole('checkbox', { name: 'Note', exact: true }).click();

  await expect(noteHeader).toBeHidden();
  await expect(noteCell).toBeHidden();

  await page.reload();
  await expect(noteHeader).toBeHidden();
  await expect(noteCell).toBeHidden();
});

test('cuesheet datagrid saves a typed time on tab-out and cancels it on escape', async ({ page }) => {
  await page.goto('cuesheet');

  const firstEvent = page.getByTestId('cuesheet-event').first();
  await expect(firstEvent).toBeVisible();

  const durationCell = firstEvent.getByTestId('cuesheet-cell-duration');
  const durationInput = durationCell.locator('input');
  await durationCell.click();
  await expect(durationInput).toBeFocused();
  const originalDuration = await durationInput.inputValue();

  // leaving an untouched time keeps it, and so does text which is not a time
  await durationInput.press('Tab');
  await expect(durationInput).toBeHidden();
  await durationCell.click();
  await expect(durationInput).toHaveValue(originalDuration);
  await durationInput.fill('abc');
  await durationInput.press('Tab');
  await durationCell.click();
  await expect(durationInput).toHaveValue(originalDuration);

  // escape cancels
  await durationInput.fill('02:00:00');
  await durationInput.press('Escape');
  await expect(durationInput).toBeHidden();
  await expect(durationCell).toBeFocused();
  await durationCell.click();
  await expect(durationInput).toHaveValue(originalDuration);

  // tab saves
  await durationInput.fill('01:23:00');
  await durationInput.press('Tab');
  await expect(durationInput).toBeHidden();
  await expect(durationCell).toContainText('1h23m');

  // leave the time as it was
  await durationCell.click();
  await durationInput.fill(originalDuration);
  await durationInput.press('Enter');
  await expect(durationCell).not.toContainText('1h23m');
});

test('cuesheet datagrid moves between cells with tab and opens them by typing', async ({ page }) => {
  await page.goto('cuesheet');

  const firstEvent = page.getByTestId('cuesheet-event').first();
  const start = firstEvent.getByTestId('cuesheet-cell-timeStart');
  const end = firstEvent.getByTestId('cuesheet-cell-timeEnd');
  const duration = firstEvent.getByTestId('cuesheet-cell-duration');
  const title = firstEvent.getByTestId('cuesheet-cell-title');

  // tab goes through the cells without opening them
  await start.click();
  const originalStart = await start.locator('input').inputValue();
  await page.keyboard.press('Tab');
  await expect(end).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(duration).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(end).toBeFocused();
  await expect(page.getByTestId('cuesheet').locator('input:focus')).toHaveCount(0);

  // enter and F2 open a cell, and escape goes back to it
  for (const key of ['Enter', 'F2']) {
    await page.keyboard.press(key);
    await expect(end.locator('input')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(end).toBeFocused();
  }

  // typing replaces a time or a text
  await page.keyboard.type('12');
  await expect(end.locator('input')).toHaveValue('12');
  await page.keyboard.press('Escape');
  await title.locator('input').click();
  await page.keyboard.press('Escape');
  await title.focus();
  await page.keyboard.type('Typed over');
  await expect(title.locator('input')).toHaveValue('Typed over');
  await page.keyboard.press('Escape');

  // passing through changed nothing
  await start.click();
  await expect(start.locator('input')).toHaveValue(originalStart);
});

test('cuesheet datagrid keeps keyboard focus flow while editing text cells', async ({ page }) => {
  await page.goto('cuesheet');

  const firstEvent = page.getByTestId('cuesheet-event').first();
  await expect(firstEvent).toBeVisible();

  const cueEditor = firstEvent.getByTestId('cuesheet-editor-cue');
  const titleEditor = firstEvent.getByTestId('cuesheet-editor-title');
  const noteEditor = firstEvent.getByTestId('cuesheet-editor-note');

  /**
   * 1. focus a cell in the datagrid single line text
   * submitting the data returns the focus to the parent
   */
  await titleEditor.click();
  await expect(titleEditor).toBeFocused();
  const updatedTitle = `focus-title-${Date.now()}`;
  await titleEditor.fill(updatedTitle);
  await titleEditor.press('Enter');
  await expect(titleEditor).not.toBeFocused();
  await expect(titleEditor).toHaveValue(updatedTitle);

  /**
   * 2. navigate and modify multiline text cell
   * submitting works with ctrl/cmd + enter and the focus returns to the parent
   */
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(noteEditor).toBeFocused();
  const updatedNote = `focus-note-${Date.now()}`;
  await noteEditor.fill(updatedNote);
  await noteEditor.press('ControlOrMeta+Enter');
  await expect(noteEditor).not.toBeFocused();
  await expect(noteEditor).toHaveValue(updatedNote);

  /**
   * 3. click from an editing cell into another, the new cell keeps focus
   * pressing escape cancels the edit and the focus returns to the parent
   */
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(titleEditor).toBeFocused();
  const cueBeforeCancel = await cueEditor.inputValue();
  await cueEditor.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' temporary');
  await expect(cueEditor).toHaveValue(`${cueBeforeCancel} temporary`);
  await page.keyboard.press('Escape');
  await expect(cueEditor).not.toBeFocused();
  await expect(cueEditor).toHaveValue(cueBeforeCancel);
});

test('cuesheet background edit from empty state', async ({ page }) => {
  // create an empty rundown
  await page.goto('editor');
  await page.getByRole('button', { name: 'Toggle settings' }).click();
  await page.getByRole('button', { name: 'Rundowns', exact: true }).click();
  await page.getByRole('heading', { name: 'Rundowns' }).getByRole('button', { name: 'New' }).click();
  const emptyName = `empty-${Date.now()}`;
  await page.getByRole('textbox', { name: 'Rundown title' }).fill(emptyName);
  await page.getByRole('button', { name: 'Create rundown' }).click();

  // edit it in the cuesheet
  await page.getByRole('row', { name: '0 empty-' }).getByTestId('rundown_menu').click();
  await page.getByText('Edit in cuesheet').click();

  // expect to see and empty screen
  await expect(page.getByRole('button', { name: 'Create event' })).toBeVisible();

  // create 1 event
  await page.getByRole('button', { name: 'Create event' }).click();

  // and expect to find it
  await expect(page.getByTestId('cuesheet-event')).toBeVisible();
});

test('the menu of a cuesheet row changes the rundown on screen, also when it is not the loaded one', async ({
  page,
  request,
}) => {
  const getLoadedOrder = async () => (await (await request.get('data/rundowns/current')).json()).flatOrder;
  const loadedOrder = await getLoadedOrder();

  await page.goto('editor');
  await page.getByRole('button', { name: 'Toggle settings' }).click();
  await page.getByRole('button', { name: 'Rundowns', exact: true }).click();
  await page.getByRole('heading', { name: 'Rundowns' }).getByRole('button', { name: 'New' }).click();
  const title = `menu-${Date.now()}`;
  await page.getByRole('textbox', { name: 'Rundown title' }).fill(title);
  await page.getByRole('button', { name: 'Create rundown' }).click();
  await page.getByRole('row', { name: title }).getByTestId('rundown_menu').click();
  await page.getByText('Edit in cuesheet').click();
  await page.getByRole('button', { name: 'Create event' }).click();

  const events = page.getByTestId('cuesheet-event');
  const openMenu = (row: typeof events) => row.getByRole('button', { name: 'Entry menu' }).click();

  await openMenu(events);
  await page.getByRole('menuitem', { name: 'Insert below' }).click();
  await page.getByRole('menuitem', { name: 'Event', exact: true }).click();
  await expect(events).toHaveCount(2);

  const ids = () => events.evaluateAll((rows) => rows.map((row) => row.getAttribute('data-entry-id')));
  const [first, second] = await ids();
  await openMenu(events.first());
  await expect(page.getByRole('menuitem', { name: 'Move up' })).toBeDisabled();
  await page.getByRole('menuitem', { name: 'Move down' }).click();
  await expect.poll(ids).toStrictEqual([second, first]);

  await openMenu(events.last());
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(events).toHaveCount(1);

  expect(await getLoadedOrder()).toStrictEqual(loadedOrder);
});
