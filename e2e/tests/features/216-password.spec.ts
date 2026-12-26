import { expect, test } from '../fixtures/override';

// this server is started with a password in playwright.config.ts
const protectedURL = 'http://localhost:4002';
const password = 'e2e-password';

test('a password protected server requires login and returns to the requested view', async ({ page }) => {
  // data cannot be read without logging in
  const unauthorised = await page.request.get(`${protectedURL}/data/settings`);
  expect(unauthorised.status()).toBe(401);

  // views redirect to the login page, remembering where we were going
  await page.goto(`${protectedURL}/timer`);
  await expect(page).toHaveURL(`${protectedURL}/login?redirect=%2Ftimer`);

  // a wrong password is rejected
  await page.getByPlaceholder('Password').fill('not-the-password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByText('Unauthorized')).toBeVisible();

  // the right password lands on the requested view
  await page.goto(`${protectedURL}/timer`);
  await page.getByPlaceholder('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(new RegExp(`^${protectedURL}/timer/?$`));
  await expect(page.getByTestId('timer-view')).toBeVisible();

  // the session is kept for data requests
  const authorised = await page.request.get(`${protectedURL}/data/settings`);
  expect(authorised.status()).toBe(200);
});

test('the views connect with the rights of the login', async ({ page }) => {
  await page.goto(`${protectedURL}/timer`);
  await page.getByPlaceholder('Password').fill(password);

  // the server sends its state in a socket only once it accepts it
  const connects = () =>
    page
      .waitForEvent('websocket', (socket) => socket.url().includes('/ws?token='))
      .then(async (socket) => {
        await socket.waitForEvent('framereceived');
      });

  let connected = connects();
  await page.getByRole('button', { name: 'Log in' }).click();
  await connected;

  for (const view of ['timer-legacy', 'external/demo/']) {
    connected = connects();
    await page.goto(`${protectedURL}/${view}`);
    await connected;
    // the address of a view can be shown on a screen or copied, so it has no token
    expect(page.url()).toBe(`${protectedURL}/${view}`);
  }
});
