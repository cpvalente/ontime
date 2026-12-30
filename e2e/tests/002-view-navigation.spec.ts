import type { Page } from '@playwright/test';

import { expect, test } from './fixtures/override';

test.describe('test view navigation feature', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('data-testid=timer-view')).toBeVisible();
  });

  test('Timeline', async ({ page }) => {
    await openNavigationMenu(page);
    await page.getByRole('button', { name: 'Timeline' }).click();
    page.locator('data-testid=timeline-view');
    await expect(page).toHaveURL('timeline');
  });

  test('Backstage', async ({ page }) => {
    await openNavigationMenu(page);
    await page.getByRole('button', { name: 'Backstage' }).click();
    page.locator('data-testid=backstage-view');
    await expect(page).toHaveURL('backstage');
  });

  test('Studio clock', async ({ page }) => {
    await openNavigationMenu(page);
    await page.getByRole('button', { name: 'Studio clock' }).click();
    page.locator('data-testid=studio-view');
    await expect(page).toHaveURL('studio');
  });

  test('Countdown', async ({ page }) => {
    await openNavigationMenu(page);
    await page.getByRole('button', { name: 'Countdown' }).click();
    page.locator('data-testid=countdown-view');
    await expect(page).toHaveURL('countdown');
  });

  test('Project info', async ({ page }) => {
    await openNavigationMenu(page);
    await page.getByRole('button', { name: 'Project info' }).click();
    page.locator('data-testid=project-view');
    await expect(page).toHaveURL('info');
  });

  test('Timer', async ({ page }) => {
    await openNavigationMenu(page);
    await page.getByRole('button', { name: 'Timer', exact: true }).click();
    page.locator('data-testid=timer-view');
    await expect(page).toHaveURL('timer');
  });

  test('Teleprompter', async ({ page }) => {
    await openNavigationMenu(page);
    await page.getByRole('button', { name: 'Teleprompter' }).click();
    await expect(page.getByTestId('teleprompter-view')).toBeVisible();
    await expect(page).toHaveURL('teleprompter');
  });

  test('shows the frame of the editor while its code loads', async ({ page }) => {
    const release = await holdCode(page, 'ProtectedEditor');
    await openNavigationMenu(page);
    await page.getByRole('button', { name: 'Editor', exact: true }).click();

    await expect(page.getByTestId('editor-shell')).toBeVisible();
    await expect(page.getByTestId('timer-view')).toBeHidden();

    release();
    await expect(page.getByTestId('event-editor')).toBeVisible();
    await expect(page.getByTestId('editor-shell')).toBeHidden();
  });

  test.describe('on a large screen', () => {
    test.use({ viewport: { width: 1920, height: 1080 } });

    test('leaves the previous view while the code of the next one loads', async ({ page }) => {
      const release = await holdCode(page, 'OperatorExport');
      await openNavigationMenu(page);
      await page.getByRole('button', { name: 'Operator' }).click();

      await expect(page.getByLabel('Loading Ontime')).toBeVisible();
      await expect(page.getByTestId('timer-view')).toBeHidden();

      release();
      await expect(page.getByTestId('operator-view')).toBeVisible();
      // the menu stays open between views
      await expect(page.getByRole('dialog')).toBeVisible();
    });
  });

  /**
   * The shortcut has to read the current open state, not the one captured when it was
   * registered, otherwise it only ever opens the menu.
   */
  test('Space closes the menu as well as opening it', async ({ page }) => {
    const menu = page.getByRole('dialog');
    await expect(menu).toBeHidden();

    await openNavigationMenu(page);
    await expect(menu).toBeVisible();

    await page.keyboard.press('Space');
    await expect(menu).toBeHidden();
  });

  test('Space closes a menu opened with the button', async ({ page }) => {
    await page.mouse.move(Math.random() * 100, Math.random() * 100);
    await page.getByTestId('navigation__toggle-menu').click();

    const menu = page.getByRole('dialog');
    await expect(menu).toBeVisible();

    await page.keyboard.press('Space');
    await expect(menu).toBeHidden();
  });

  test('Space toggles a focused menu switch without closing the menu', async ({ page }) => {
    await openNavigationMenu(page);

    const menu = page.getByRole('dialog');
    const flipScreen = page.getByRole('switch', { name: 'Flip screen' });
    await expect(menu).toBeVisible();

    const initiallyChecked = await flipScreen.getAttribute('aria-checked');
    await flipScreen.focus();
    await page.keyboard.press('Space');

    await expect(flipScreen).toHaveAttribute('aria-checked', initiallyChecked === 'true' ? 'false' : 'true');
    await expect(menu).toBeVisible();
  });

  test('not-found', async ({ page }) => {
    await page.goto('not-found');

    await expect(page).toHaveTitle(/ontime/i);
    await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible();

    await page.goto('preset/not-found');

    await expect(page).toHaveTitle(/ontime/i);
    await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible();
  });
});

async function openNavigationMenu(page: Page) {
  await page.keyboard.press('Space');
}

/** Keeps the code of a view from loading until the returned function is called */
async function holdCode(page: Page, chunk: string) {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(new RegExp(`/${chunk}[^/]*\\.(js|tsx)`), async (route) => {
    await released;
    await route.continue();
  });
  return release;
}
