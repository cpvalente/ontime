import type { APIRequestContext, Locator, Page } from '@playwright/test';

import { expect, test } from '../fixtures/override';

let created: string[] = [];
let loadedBefore: string;

test.beforeEach(async ({ request }) => {
  loadedBefore = (await (await request.get('data/rundowns')).json()).loaded;
});

test.afterEach(async ({ request }) => {
  await request.get('api/stop');
  await request.post(`data/rundowns/${loadedBefore}/load`);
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

test('dragging between the sides of a split moves an entry, or clones it with Alt', async ({ page }) => {
  const left = await createRundown(page.request, `Left ${Date.now()}`, ['one', 'two']);
  const right = await createRundown(page.request, `Right ${Date.now()}`, []);
  await page.request.post(`data/rundowns/${left}/load`);
  await page.goto(`editor?layout=planning&split=${right}`);
  const leftPanel = page.getByTestId('panel-rundown').first();
  const rightPanel = page.getByTestId('panel-rundown').last();
  await expect(titlesOf(leftPanel)).toHaveText(['one', 'two']);

  // into an empty rundown
  await dragOver(page, rowOf(leftPanel, 'one'), rightPanel.getByText('This rundown is empty'), 'lower');
  await page.mouse.up();
  await expect(titlesOf(rightPanel)).toHaveText(['one']);
  await expect(titlesOf(leftPanel)).toHaveText(['two']);

  // letting go over the playback controls changes nothing
  await dragOver(page, rowOf(rightPanel, 'one'), page.getByTestId('panel-timer-control'), 'lower');
  await expect(page.getByText('Drop entries on a rundown')).toBeVisible();
  await page.mouse.up();

  // taking away the loaded event would stop the timer
  await page.request.get('api/load/index/1');
  await dragOver(page, rowOf(leftPanel, 'two'), rowOf(rightPanel, 'one'), 'lower');
  await expect(page.getByText('The loaded event stays in its rundown')).toBeVisible();
  await page.mouse.up();

  // the clone is the only change since the first drop
  await dragOver(page, rowOf(leftPanel, 'two'), rowOf(rightPanel, 'one'), 'upper');
  await page.keyboard.down('Alt');
  await page.mouse.up();
  await page.keyboard.up('Alt');
  await expect(titlesOf(rightPanel)).toHaveText(['two', 'one']);
  await expect(titlesOf(leftPanel)).toHaveText(['two']);

  // a cut of the loaded event does not move it either
  const besideText = { position: { x: 5, y: 5 } };
  await rowOf(leftPanel, 'two').click(besideText);
  await page.keyboard.press('ControlOrMeta+x');
  await rowOf(rightPanel, 'one').click(besideText);
  await page.keyboard.press('ControlOrMeta+v');
  await page.getByRole('button', { name: 'Paste a copy' }).click();
  await expect(titlesOf(rightPanel)).toHaveText(['two', 'one', 'two']);
  await expect(titlesOf(leftPanel)).toHaveText(['two']);
});
