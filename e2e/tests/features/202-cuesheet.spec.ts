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
  await expect(durationCell).toContainText('1h 23m');

  // leave the time as it was
  await durationCell.click();
  await durationInput.fill(originalDuration);
  await durationInput.press('Enter');
  await expect(durationCell).not.toContainText('1h 23m');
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

test('"Edit in cuesheet" opens in Edit, and a rundown which is not loaded can also be read', async ({ page }) => {
  const editing = page.getByRole('button', { name: 'Editing', exact: true });
  await page.goto('cuesheet');
  await editing.click();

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

  await editing.click();
  await expect(page.getByRole('button', { name: 'Entry menu' })).toBeHidden();
  await expect(page.getByTestId('cuesheet-event')).toBeVisible();
});

test.describe('going to the editor and back', () => {
  let day2: { id: string; title: string };

  test.beforeEach(async ({ request }) => {
    const title = `Day 2 ${Date.now()}`;
    const { rundowns } = await (await request.post('data/rundowns', { data: { title } })).json();
    day2 = rundowns.find((rundown) => rundown.title === title);
  });

  test.afterEach(async ({ request }) => {
    await request.delete(`data/rundowns/${day2.id}`);
  });

  test('the cuesheet is still on the picked rundown', async ({ page }) => {
    const picker = page.getByRole('combobox', { name: 'Rundown:' });

    await page.goto('cuesheet');
    await picker.click();
    await page.getByRole('option', { name: day2.title }).click();
    await expect(picker).toHaveText(day2.title);

    await page.getByRole('button', { name: 'Toggle navigation' }).click();
    await page.getByRole('button', { name: 'Editor' }).click();
    await expect(page.getByTestId('panel-rundown')).toBeVisible();

    await page.getByRole('button', { name: 'Toggle navigation' }).click();
    await page.getByRole('button', { name: 'Cuesheet' }).click();
    await expect(picker).toHaveText(day2.title);
  });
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

test('a right click on a cell opens the menu of its entry, and that of the browser while typing', async ({ page }) => {
  await page.goto('cuesheet');

  const row = page.getByTestId('cuesheet-event').nth(1);
  const start = row.getByTestId('cuesheet-cell-timeStart');
  const title = row.getByTestId('cuesheet-cell-title');
  const menu = page.getByRole('menu');

  // it selects the entry, does not open the field, and gives the focus back to the cell
  for (const cell of [start, title]) {
    await cell.click({ button: 'right' });
    await expect(menu.getByRole('menuitem', { name: 'Edit in modal' })).toBeVisible();
    await expect(row).toHaveAttribute('data-cursor', 'true');
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(cell).toBeFocused();
  }

  // the show is run from the editor
  await start.click({ button: 'right' });
  await expect(menu.getByRole('menuitem', { name: 'Start' })).toHaveCount(0);
  await expect(menu.getByRole('menuitem', { name: 'Skip' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  // a field which is being typed in keeps the menu of the browser
  await title.locator('input').click();
  await title.locator('input').click({ button: 'right' });
  await expect(title.locator('input')).toBeFocused();
  await expect(menu).toBeHidden();
});

test('an entry inserted from the menu stays selected once the menu gives the focus back', async ({ page }) => {
  await page.goto('cuesheet');

  const events = page.getByTestId('cuesheet-event');
  const first = events.first();
  await first.getByTestId('cuesheet-cell-title').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Insert below' }).click();
  await page.getByRole('menuitem', { name: 'Event', exact: true }).click();

  const inserted = events.nth(1);
  await expect(inserted.locator('input').nth(1)).toHaveValue('');
  await expect(inserted).toHaveAttribute('data-cursor', 'true');
  await expect(first.getByTestId('cuesheet-cell-title')).toBeFocused();
  await expect(inserted).toHaveAttribute('data-cursor', 'true');

  await inserted.getByTestId('cuesheet-cell-title').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Delete' }).click();
});

test('the cell the user is in selects its entry', async ({ page }) => {
  await page.goto('cuesheet');

  const rows = page.locator('tr[data-entry-id]');
  const event = page.getByTestId('cuesheet-event').first();
  await event.getByTestId('cuesheet-cell-duration').click();
  await expect(event).toHaveAttribute('data-cursor', 'true');

  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowDown');
  await expect(event).toHaveAttribute('data-cursor', 'false');
  await expect(rows.filter({ has: page.locator('td:focus') })).toHaveAttribute('data-cursor', 'true');
});

test('turning Edit off keeps columns and rows in place, and nothing can be selected or changed from a row', async ({
  page,
}) => {
  await page.goto('cuesheet');
  const title = page.getByRole('columnheader', { name: 'Title', exact: true });
  const longRow = page.getByTestId('cuesheet-event').first();
  const titleEditor = longRow.getByTestId('cuesheet-editor-title');
  await titleEditor.fill('A very long title which does not fit. '.repeat(8));
  await titleEditor.press('Enter');
  const whileEditing = await title.boundingBox();
  const rowWhileEditing = await longRow.boundingBox();
  await page.getByRole('button', { name: 'Editing', exact: true }).click();
  expect(await title.boundingBox()).toStrictEqual(whileEditing);
  expect(await longRow.boundingBox()).toStrictEqual(rowWhileEditing);

  const event = page.getByTestId('cuesheet-event').nth(1);
  await event.getByTestId('cuesheet-cell-title').click({ button: 'right' });
  await expect(page.getByRole('menu')).toBeHidden();
  await event.getByTestId('cuesheet-cell-title').click();
  await expect(event).toHaveAttribute('data-cursor', 'false');
});

test('the menu of a column moves and hides it, also while Edit is off', async ({ page }) => {
  await page.goto('cuesheet');

  const headers = page.getByRole('columnheader');
  const names = async () => (await headers.allTextContents()).filter((name) => name === 'Title' || name === 'Note');
  const openMenu = (name: string, button: 'left' | 'right' = 'left') =>
    page.getByRole('columnheader', { name, exact: true }).getByRole('button').click({ button });
  await expect.poll(names).toStrictEqual(['Title', 'Note']);

  await openMenu('Title');
  await expect(page.getByRole('menuitem', { name: 'Reset width' })).toBeDisabled();
  await page.getByRole('menuitem', { name: 'Move right' }).click();
  await expect.poll(names).toStrictEqual(['Note', 'Title']);

  await page.getByRole('button', { name: 'Editing', exact: true }).click();
  await openMenu('Title', 'right');
  await page.getByRole('menuitem', { name: 'Hide column' }).click();
  await expect.poll(names).toStrictEqual(['Note']);

  await page.reload();
  await expect.poll(names).toStrictEqual(['Note']);
});

test('columns are shown and hidden from the header, also when none is left', async ({ page }) => {
  await page.goto('cuesheet');

  const title = page.getByRole('columnheader', { name: 'Title', exact: true });
  const note = page.getByRole('columnheader', { name: 'Note', exact: true });

  await title.getByRole('button').click();
  await page.getByRole('menuitem', { name: 'Columns' }).click();
  const columns = page.getByRole('menuitemcheckbox');
  await page.getByRole('menuitemcheckbox', { name: 'Note', exact: true }).click();
  await expect(note).toBeHidden();

  // the menu stays open to change more of them
  for (const column of await columns.filter({ hasNotText: 'Hide seconds' }).all()) {
    if ((await column.getAttribute('aria-checked')) === 'true') await column.click();
  }
  await expect(title).toBeHidden();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Table menu' }).click();
  await page.getByRole('menuitem', { name: 'Columns' }).click();
  await page.getByRole('menuitem', { name: 'Show all columns' }).click();
  await expect(title).toBeVisible();
  await expect(note).toBeVisible();
});

test('columns are dragged by their header and resized by its edge', async ({ page }) => {
  await page.goto('cuesheet');

  const header = (name: string) => page.getByRole('columnheader', { name, exact: true });
  const box = async (name: string) => (await header(name).boundingBox())!;

  const cue = await box('Cue');
  const title = await box('Title');
  await page.mouse.move(title.x + 30, title.y + 15);
  await page.mouse.down();
  await page.mouse.move(cue.x + 10, cue.y + 15, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => (await box('Title')).x < (await box('Cue')).x).toBe(true);
  await expect(page.getByRole('menu')).toBeHidden();

  const before = await box('Title');
  await page.mouse.move(before.x + before.width - 3, before.y + 15);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width + 77, before.y + 15, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await box('Title')).width - before.width)).toBe(80);
});

test('columns are resized by touch', async ({ page }) => {
  await page.goto('cuesheet');

  const header = page.getByRole('columnheader', { name: 'Title', exact: true });
  const before = (await header.boundingBox())!;
  const edge = { x: before.x + before.width - 1, y: before.y + 15 };
  // the handle has a width while the header is hovered, as it is after a tap
  await page.mouse.move(edge.x - 10, edge.y);

  const client = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: edge.y }] });
  await touch('touchStart', edge.x - 2);
  for (const step of [20, 40, 60]) await touch('touchMove', edge.x - 2 + step);
  await touch('touchEnd');

  await expect.poll(async () => Math.round((await header.boundingBox())!.width - before.width)).toBe(60);
});

test('the table stays in place while editing, and goes to the live event when Edit is turned off', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 500 });
  await page.goto('cuesheet');
  await page.request.get('api/load/index/1');
  const event = page.getByTestId('cuesheet-event').first();
  await expect(event).toHaveClass(/loaded/);
  const nextId = await page.getByTestId('cuesheet-event').nth(1).getAttribute('data-entry-id');
  const nextEvent = page.locator(`[data-entry-id="${nextId}"]`);
  const nextTitle = await nextEvent.getByTestId('cuesheet-editor-title').inputValue();

  await event.hover();
  await page.mouse.wheel(0, 2000);
  await expect(nextEvent).not.toBeInViewport();
  await page.request.get('api/load/index/2');
  await expect(page.getByRole('banner')).toContainText(nextTitle);
  await expect(nextEvent).not.toBeInViewport();
  await page.getByRole('button', { name: 'Editing', exact: true }).click();
  await expect(nextEvent).toBeInViewport();

  await page.request.get('api/stop');
});

test('a cuesheet which opens for reading is on the live event', async ({ page, request }) => {
  const title = `Long ${Date.now()}`;
  const { loaded, rundowns } = await (await request.post('data/rundowns', { data: { title } })).json();
  const { id } = rundowns.find((rundown) => rundown.title === title);
  for (let i = 0; i < 40; i++) {
    await request.post(`data/rundowns/${id}/entry`, { data: { type: 'event' } });
  }
  await request.post(`data/rundowns/${id}/load`);
  await request.get('api/load/index/20');

  await page.goto('cuesheet');
  await page.getByRole('button', { name: 'Editing', exact: true }).click();
  await page.reload();
  await expect(page.locator('[data-testid="cuesheet-event"][class*="loaded"]')).toBeInViewport();

  await request.get('api/stop');
  await request.post(`data/rundowns/${loaded}/load`);
  await request.delete(`data/rundowns/${id}`);
});

test('the table of the editor runs the show from its rows, and Run goes back to the live event', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 500 });
  await page.goto('editor');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page.getByRole('button', { name: 'Table', exact: true }).click();

  const event = page.getByTestId('cuesheet-event').first();
  await event.getByTestId('cuesheet-cell-title').click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'Skip' })).toBeVisible();
  // the rundown is arranged in Edit
  await expect(page.getByRole('menuitem', { name: 'Delete' })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Load' }).click();
  await expect(event).toHaveClass(/loaded/);

  const follow = page.getByRole('button', { name: 'Follow' });
  await expect(follow).toBeHidden();
  await event.hover();
  await page.mouse.wheel(0, 2000);
  await follow.click();
  await expect(event).toBeInViewport();
  await expect(follow).toBeHidden();

  // the keyboard also leaves the live event
  await event.getByTestId('cuesheet-cell-title').click();
  await page.keyboard.press('ArrowDown');
  await expect(follow).toBeVisible();

  // leave the show as it was
  await page.keyboard.press('Escape');
  await page
    .getByRole('button', { name: /unload|stop/i })
    .first()
    .click();
  await expect(event).not.toHaveClass(/loaded/);
});
