import type { APIRequestContext, Locator, Page } from '@playwright/test';

import { expect, test } from '../fixtures/override';

let created: string[] = [];

test.afterEach(async ({ request }) => {
  for (const id of created) await request.delete(`data/rundowns/${id}`);
  created = [];
});

async function createRundown(request: APIRequestContext, title: string, titles: string[]): Promise<string> {
  const response = await request.post('data/rundowns', { data: { title } });
  const { rundowns } = await response.json();
  const { id } = rundowns.find((rundown: { title: string }) => rundown.title === title);
  created.push(id);
  let after: string | undefined;
  for (const entryTitle of titles) {
    const entry = await request.post(`data/rundowns/${id}/entry`, {
      data: { type: 'event', title: entryTitle, after },
    });
    after = (await entry.json()).id;
  }
  return id;
}

const rowOf = (panel: Locator, title: string) => panel.getByTestId('rundown-event').filter({ hasText: title });
const titlesOf = (panel: Locator) => panel.getByTestId('rundown').locator('[data-field="title"]');

/** Takes a row by its handle and holds it over the lower or upper part of another */
async function dragOver(page: Page, from: Locator, to: Locator, part: 'upper' | 'lower') {
  const source = (await from.boundingBox())!;
  const target = (await to.boundingBox())!;
  const x = target.x + 20;
  const y = target.y + target.height * (part === 'upper' ? 0.2 : 0.8);
  await page.mouse.move(source.x + 20, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(source.x + 20, source.y + source.height / 2 + 15, { steps: 3 });
  await page.mouse.move(x, y, { steps: 10 });
}

test('dragging moves an entry, and clones it while Alt is held', async ({ page }) => {
  const id = await createRundown(page.request, `Drag ${Date.now()}`, ['one', 'two', 'three']);
  await page.goto(`editor?layout=planning&split=${id}`);
  const panel = page.getByTestId('panel-rundown').last();
  await expect(titlesOf(panel)).toHaveText(['one', 'two', 'three']);

  await dragOver(page, rowOf(panel, 'one'), rowOf(panel, 'two'), 'lower');
  await page.mouse.up();
  await expect(titlesOf(panel)).toHaveText(['two', 'one', 'three']);

  // the key counts when the entry is dropped, not when the drag starts
  await dragOver(page, rowOf(panel, 'two'), rowOf(panel, 'three'), 'lower');
  await page.keyboard.down('Alt');
  await expect(page.getByText('Clone', { exact: true })).toBeVisible();
  await page.mouse.up();
  await page.keyboard.up('Alt');
  await expect(titlesOf(panel)).toHaveText(['two', 'one', 'three', 'two']);
});
