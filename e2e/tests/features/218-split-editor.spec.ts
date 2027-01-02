import { expect, test } from '../fixtures/override';

test('the split pastes into the loaded rundown and keeps the reference as it is', async ({ page, baseURL }) => {
  const title = `Reference ${Date.now()}`;
  const response = await page.request.post(`${baseURL}data/rundowns`, { data: { title } });
  const { rundowns } = await response.json();
  const reference = rundowns.find((rundown: { title: string }) => rundown.title === title);
  await page.request.post(`${baseURL}data/rundowns/${reference.id}/entry`, {
    data: { type: 'event', title: 'from the reference' },
  });

  await page.goto(`editor?layout=planning&split=${reference.id}`);
  const left = page.getByTestId('panel-rundown').first();
  const right = page.getByTestId('panel-rundown').last();
  const copied = right.getByTestId('rundown-event').getByTestId('entry__cue').filter({ hasText: /^1$/ });
  await expect(copied).toBeVisible();

  // before any click the shortcuts belong to the loaded rundown
  await expect(left).toHaveAttribute('data-keyboard', 'active');

  await copied.click();
  await expect(right).toHaveAttribute('data-keyboard', 'active');
  await page.keyboard.press('ControlOrMeta+c');

  const leftEvents = left.getByTestId('rundown-event');
  await leftEvents.first().click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('ControlOrMeta+v');
  await expect(leftEvents.filter({ hasText: 'from the reference' })).toHaveCount(1);
  await expect(right.getByTestId('rundown-event')).toHaveCount(1);

  // a shortcut does not reach the rundown behind the edit modal
  await copied.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Edit in modal' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Alt+Backspace');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(right.getByTestId('rundown-event')).toHaveCount(1);

  await page.request.delete(`${baseURL}data/rundowns/${reference.id}`);
});
