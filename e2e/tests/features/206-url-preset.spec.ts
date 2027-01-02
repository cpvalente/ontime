import type { Page } from '@playwright/test';

import { expect, test } from '../fixtures/override';

const aliasName = 'testing';
const aliasUrl =
  'www.getontime.no/team/timer/?hideTimerSeconds=true&showLeadingZeros=true&freezeOvertime=true&hidePhase=true&hideClock=true&hideCards=true&hideProgress=true&hideMessage=true&hideSecondary=true&hideLogo=true';

test.describe('URL Preset', () => {
  test('Unwrapping a preset from a view', async ({ page }) => {
    await page.goto('editor');

    // Create the preset that will be used by other tests
    await page.getByRole('button', { name: 'Toggle settings' }).click();
    await page.getByRole('button', { name: 'URL presets' }).click();

    await page.getByRole('heading', { name: 'URL presets New' }).getByRole('button').scrollIntoViewIfNeeded();
    await page.getByRole('heading', { name: 'URL presets New' }).getByRole('button').click();

    await page.locator('input[name="alias"]').click();
    await page.locator('input[name="alias"]').fill(aliasName);

    await page.getByRole('textbox', { name: 'Paste URL' }).click();
    await page.getByRole('textbox', { name: 'Paste URL' }).fill(aliasUrl);
    await page.getByRole('button', { name: 'Generate' }).click();

    await page.getByRole('combobox').filter({ hasText: 'Timer' });
    // leaving the page before the request completes would drop the preset
    const saved = page.waitForResponse((r) => r.url().endsWith('/url-presets') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Save' }).click();
    await saved;

    await page.goto('timer');

    // 1. the URL points to the view
    expect(page.url().includes('hideTimerSeconds=true')).not.toBeTruthy();
    expect(page.url().includes('alias=testing')).not.toBeTruthy();

    // open settings
    await page.getByRole('button', { name: 'Toggle settings' }).click();
    await page.getByRole('button', { name: aliasName, exact: true }).click();
    await expect(page.getByRole('button', { name: aliasName, exact: true })).toHaveAttribute('aria-current', 'true');

    // 2. the URL contains the preset
    expect(page.url().includes('hideTimerSeconds=true')).toBeTruthy();
    expect(page.url().includes('alias=testing')).toBeTruthy();
  });

  test('Sharing a link to an unwrapped preset', async ({ page }) => {
    await page.goto('editor');

    // open settings
    await page.getByRole('button', { name: 'Toggle settings' }).click();
    await page.getByRole('button', { name: 'Share view', exact: true }).click();

    // select options
    await page.getByRole('combobox').filter({ hasText: 'Timer' }).click();
    await page.getByText('URL preset: testing').click();

    // create and verify link
    await page.getByRole('button', { name: 'Create share link' }).click();
    await expect(page.getByTestId('copy-link')).toContainText('testing');
    await expect(page.getByTestId('copy-link')).not.toContainText('n=1');

    // verify the preset
    const generatedUrl = await page.getByTestId('copy-link').textContent();
    await page.goto(generatedUrl);

    // make sure preset works in mask mode
    await expect(page.getByTestId('timer-view')).toBeVisible();
    // the url unwraps the preset
    expect(page.url().includes('hideTimerSeconds=true')).toBeTruthy();
    expect(page.url().includes('alias=testing')).toBeTruthy();
    expect(page.url().includes('/preset/testing')).not.toBeTruthy();

    // the menus work
    await expect(page.getByTestId('navigation__toggle-settings')).toBeVisible();
  });

  test('Sharing a link to a masked preset', async ({ page }) => {
    await page.goto('editor');

    // open settings
    await page.getByRole('button', { name: 'Toggle settings' }).click();
    await page.getByRole('button', { name: 'Share view', exact: true }).click();

    // select options
    await page.getByRole('combobox').filter({ hasText: 'Timer' }).click();
    await page.getByText('URL preset: testing').click();
    await page.getByTestId('lockNav').click();
    await page.getByTestId('lockConfig').click();

    // create and verify link
    await page.getByRole('button', { name: 'Create share link' }).click();
    await expect(page.getByTestId('copy-link')).toContainText('/preset/testing');
    await expect(page.getByTestId('copy-link')).toContainText('/preset/testing');
    await expect(page.getByTestId('copy-link')).toContainText('n=1');

    // verify the preset
    const generatedUrl = await page.getByTestId('copy-link').textContent();
    await page.goto(generatedUrl);

    // make sure preset works in mask mode
    await expect(page.getByTestId('timer-view')).toBeVisible();
    // the url masks the preset
    expect(page.url().includes('hideTimerSeconds=true')).not.toBeTruthy();
    expect(page.url().includes('alias=testing')).not.toBeTruthy();
    expect(page.url().includes('/preset/testing')).toBeTruthy();
  });
});

test.describe('Sharing from cuesheet', () => {
  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto('editor');
    await page.getByRole('button', { name: 'Edit' }).click();

    // we create some elements to test with
    await page.getByRole('button', { name: 'Rundown menu' }).click();
    await page.getByRole('menuitem', { name: 'Clear rundown' }).click();
    await page.getByRole('button', { name: 'Clear rundown' }).click();
    await page.getByRole('button', { name: 'Create event' }).click();
    await page.getByTestId('entry-1').getByTestId('entry__title').click();
    await page.getByTestId('entry-1').getByTestId('entry__title').fill('title 1');
    // closing the page before the request completes would drop the title
    const saved = page.waitForResponse((r) => r.url().endsWith('/entry') && r.request().method() === 'PUT');
    await page.getByTestId('entry-1').getByTestId('entry__title').press('Enter');
    await saved;

    await page.close();
  });

  test('Sharing a link with readonly permissions', async ({ page }, testInfo) => {
    const alias = `cuesheet-read-test-${testInfo.retry}-${Date.now()}`;

    await page.goto('cuesheet');
    await expect(page.getByTestId('cuesheet')).toBeVisible();

    await page.getByRole('button', { name: 'Share...' }).click();

    // configure share for readonly
    await page.locator('input[name="alias"]').fill(alias);
    await page.getByText('Custom write').click();
    await page.getByText('Custom read').click();
    await page.getByTestId('lockNav').click();
    await page.getByTestId('write-flag').click();
    await page.getByTestId('write-cue').click();
    await page.getByTestId('write-title').click();
    await page.getByTestId('write-timeStart').click();
    await page.getByTestId('write-timeEnd').click();
    await page.getByTestId('write-duration').click();
    await page.getByTestId('write-note').click();

    // disable any custom write permissions if they exist
    const customWriteSwitches = page.locator('[data-testid^="write-custom-"]');
    const customWriteSwitchCount = await customWriteSwitches.count();
    for (let i = 0; i < customWriteSwitchCount; i++) {
      await customWriteSwitches.nth(i).click();
    }

    // create and verify link
    await page.getByRole('button', { name: 'Create share link' }).click();
    await expect(page.getByTestId('copy-link')).toContainText(`preset/${alias}`);
    await expect(page.getByTestId('copy-link')).toContainText('n=1');
    await expect(page.getByTestId('copy-link')).not.toContainText('rundown=');

    // verify the preset
    const generatedUrl = await page.getByTestId('copy-link').textContent();
    await page.goto(generatedUrl);

    // the menu is locked and we cant make shares
    await expect(page.getByTestId('cuesheet')).toBeVisible();
    await expect(page.getByTestId('navigation__toggle-settings')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Share...' })).toBeHidden();

    await expect(page.getByRole('button', { name: /^Edit(ing)?$/ })).toHaveCount(0);

    // Verify that the title is visible but not editable
    await expect(page.getByTestId('cuesheet-event').getByText('title 1')).toBeVisible();
    await expect(page.getByTestId('cuesheet-event').locator('input')).toBeHidden();

    // other elements are still there
    await expect(page.getByTestId('cuesheet-cell-duration')).toBeVisible();
  });

  test('Sharing a link with scoped read-write permissions', async ({ page }, testInfo) => {
    const alias = `cuesheet-scope-test-${testInfo.retry}-${Date.now()}`;

    await page.goto('cuesheet');
    await expect(page.getByTestId('cuesheet')).toBeVisible();

    await page.getByRole('button', { name: 'Share...' }).click();

    // configure share for readonly
    await page.locator('input[name="alias"]').fill(alias);
    await page.getByText('Custom write').click();
    await page.getByText('Custom read').click();
    await page.getByTestId('lockNav').click();
    await page.getByTestId('write-flag').click();
    await page.getByTestId('write-cue').click();
    await page.getByTestId('write-timeStart').click();
    await page.getByTestId('write-timeEnd').click();
    await page.getByTestId('write-duration').click();
    await page.getByTestId('write-note').click();
    await page.getByTestId('read-flag').click();
    await page.getByTestId('read-cue').click();
    await page.getByTestId('read-timeStart').click();
    await page.getByTestId('read-timeEnd').click();
    await page.getByTestId('read-duration').click();
    await page.getByTestId('read-note').click();

    // create and verify link
    await page.getByRole('button', { name: 'Create share link' }).click();
    await expect(page.getByTestId('copy-link')).toContainText(`preset/${alias}`);
    await expect(page.getByTestId('copy-link')).toContainText('n=1');

    // verify the preset
    const generatedUrl = await page.getByTestId('copy-link').textContent();
    await page.goto(generatedUrl);

    // the menu is locked and we cant make shares
    await expect(page.getByTestId('cuesheet')).toBeVisible();
    await expect(page.getByTestId('navigation__toggle-settings')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Share...' })).toBeHidden();

    await page.getByRole('button', { name: 'Edit', exact: true }).click();

    // Verify that the title is visible and editable
    await expect(page.getByTestId('cuesheet-event').getByRole('cell', { name: 'title' })).toBeVisible();
    const titleEditor = page.getByTestId('cuesheet-event').getByTestId('cuesheet-editor-title');
    await titleEditor.click();
    await expect(titleEditor).toBeEditable();

    // other elements are not there
    await expect(page.getByRole('cell', { name: 'Duration' })).toBeHidden();
  });
});

test.describe('A link to a rundown in the cuesheet', () => {
  let day2: { id: string; title: string };
  let loadedTitle: string;
  let alias: string;

  test.beforeEach(async ({ request }) => {
    alias = `cuesheet-rundown-${Date.now()}`;
    const title = `Day 2 ${Date.now()}`;
    const { loaded, rundowns } = await (await request.post('data/rundowns', { data: { title } })).json();
    day2 = rundowns.find((rundown) => rundown.title === title);
    loadedTitle = rundowns.find((rundown) => rundown.id === loaded).title;
    // more rows on screen than the loaded one has, so that picking the loaded one goes to a shorter rundown
    for (let i = 0; i < 40; i++) {
      await request.post(`data/rundowns/${day2.id}/entry`, { data: { type: 'event' } });
    }
  });

  test.afterEach(async ({ request }) => {
    await request.delete(`data/url-presets/${alias}`);
    await request.delete(`data/rundowns/${day2.id}`);
  });

  const getPicker = (page: Page) => page.getByRole('combobox', { name: 'Rundown:' });

  test('a read only link opens on its rundown, and the reader can pick the loaded one', async ({ page, request }) => {
    const options = { read: 'full', write: '-' };
    await request.post('data/url-presets', {
      data: { target: 'cuesheet', enabled: true, alias, search: '', displayInNav: false, options },
    });
    const { loadedProjectId } = await (await request.get('data/projects')).json();

    await page.setViewportSize({ width: 1600, height: 1080 });
    await page.goto(`preset/${alias}?rundown=${loadedProjectId}.${day2.id}`);
    await expect(getPicker(page)).toHaveText(day2.title);
    await expect(page.getByTestId('cuesheet-event').last()).toBeVisible();
    await expect(page.getByRole('button', { name: /^Edit(ing)?$/ })).toHaveCount(0);

    await getPicker(page).click();
    await page.getByRole('option', { name: `${loadedTitle} (loaded)` }).click();
    await expect(getPicker(page)).toHaveText(loadedTitle);
    await expect(page.getByTestId('cuesheet-event').first()).toBeVisible();
  });

  test('a link opens on the rundown it was shared from', async ({ page }) => {
    await page.goto('cuesheet');
    await getPicker(page).click();
    await page.getByRole('option', { name: day2.title }).click();
    await page.getByRole('button', { name: 'Share...' }).click();
    await page.locator('input[name="alias"]').fill(alias);
    await page.getByRole('button', { name: 'Create share link' }).click();
    await expect(page.getByRole('button', { name: 'Link created' })).toBeVisible();

    await page.goto(await page.getByTestId('copy-link').innerText());
    await expect(page).toHaveURL(new RegExp(`preset/${alias}`));
    await expect(getPicker(page)).toHaveText(day2.title);
  });
});
