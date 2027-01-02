import type { APIRequestContext, BrowserContext, Page } from '@playwright/test';

import { expect, test } from '../fixtures/override';

const remoteUrl = 'teleprompter?role=remote';
/** the speed the shared transport and a view playing on its own start at */
const startSpeed = 25;
const firstScriptLine = 'Line 1 of event 2';

/**
 * Restores the demo project, with scripts long enough to scroll from its second to its fifth event,
 * and a paused transport at the top, event by event, which the transport outlives
 */
async function resetTeleprompter(request: APIRequestContext) {
  expect((await request.post('data/projects/demo')).ok()).toBe(true);
  const { id: rundownId, entries, flatOrder } = await (await request.get('data/rundowns/current')).json();
  const eventIds: string[] = flatOrder.filter((id: string) => entries[id].type === 'event');
  for (const [index, id] of eventIds.slice(1, 5).entries()) {
    const Script = Array.from({ length: 7 }, (_, line) => `Line ${line + 1} of event ${index + 2}`).join('\n\n');
    const response = await request.put(`data/rundowns/${rundownId}/entry`, { data: { id, custom: { Script } } });
    expect(response.ok()).toBe(true);
  }
  for (const command of ['pause', `speed/${startSpeed}`, 'mode/event', 'top', 'blackout/off']) {
    expect((await request.get(`api/teleprompter/${command}`)).ok()).toBe(true);
  }
}

/** The row at the reading line, as a fraction between rows */
function readingRow(page: Page) {
  return page.getByTestId('teleprompter-scroller').evaluate((scroller) => {
    const content = scroller.querySelector<HTMLElement>('.teleprompter__content');
    const rows = scroller.querySelector<HTMLElement>('.teleprompter__rows');
    const row = scroller.querySelector('.teleprompter__row');
    if (!content || !rows || !row) throw new Error('No rows rendered');
    // the content moves to the position, and the rows ease a command there
    const offset = (element: HTMLElement) => new DOMMatrix(getComputedStyle(element).transform).m42;
    return -(offset(content) + offset(rows)) / Number.parseFloat(getComputedStyle(row).height);
  });
}

/** The reading row once a jump has finished animating there */
async function settledRow(page: Page) {
  let last = Number.NaN;
  await expect
    .poll(async () => {
      const now = await readingRow(page);
      const isStill = Math.abs(now - last) < 0.001;
      last = now;
      return isStill;
    })
    .toBe(true);
  return last;
}

/** Turns the wheel for a while, so the user keeps scrolling */
function spinWheel(page: Page) {
  return page.getByTestId('teleprompter-scroller').evaluate(
    (scroller) =>
      new Promise<void>((resolve) => {
        let turns = 0;
        const timer = setInterval(() => {
          scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: 40, bubbles: true }));
          if (++turns === 30) {
            clearInterval(timer);
            resolve();
          }
        }, 50);
      }),
  );
}

function rowHeightOf(page: Page) {
  return page
    .locator('.teleprompter__row')
    .first()
    .evaluate((row) => row.getBoundingClientRect().height);
}

/** A finger moves up the screen by a number of rows */
async function dragUp(context: BrowserContext, page: Page, rows: number) {
  const touch = await context.newCDPSession(page);
  const fromY = 600;
  const toY = fromY - rows * (await rowHeightOf(page));
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 640, y: fromY }] });
  for (let step = 1; step <= 10; step++) {
    const y = fromY + ((toY - fromY) * step) / 10;
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 640, y }] });
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

function rowTexts(page: Page) {
  return page.locator('.teleprompter__row').allTextContents();
}

test.beforeEach(async ({ request }) => {
  await resetTeleprompter(request);
});

test.afterEach(async ({ request }) => {
  await resetTeleprompter(request);
});

test('a following screen has no control bar and answers only to ?', async ({ page, request }) => {
  await page.goto(remoteUrl);
  await expect(page.getByText(firstScriptLine, { exact: true })).toBeVisible();
  await page.mouse.move(960, 900);
  await expect(page.getByTestId('teleprompter-controls')).toHaveCount(0);
  // the screen glides onto the position when it connects, so the keys are tried once it rests there
  const before = await settledRow(page);

  for (const key of ['Space', 'ArrowDown', 'ArrowRight', 'PageDown', 'Shift+ArrowDown']) {
    await page.keyboard.press(key);
  }
  await expect(page.getByTestId('teleprompter-controls')).toHaveCount(0);
  expect(await readingRow(page)).toBe(before);
  expect((await (await request.get('api/poll')).json()).payload.teleprompter).toMatchObject({
    playback: 'pause',
    speed: startSpeed,
  });

  // the navigation menu leaves Space to the view
  await expect(page.getByRole('dialog')).toBeHidden();

  await page.keyboard.press('?');
  await expect(page.getByTestId('teleprompter-help')).toBeVisible();

  // a click beside the list closes it, a click in it does not
  await page.getByTestId('teleprompter-help').click();
  await expect(page.getByTestId('teleprompter-help')).toBeVisible();
  await page.mouse.click(10, 500);
  await expect(page.getByTestId('teleprompter-help')).toBeHidden();
});

test('a screen which connects late, or reloads, lands on the line the others show', async ({
  page,
  context,
  request,
}) => {
  await page.goto(remoteUrl);
  await expect(page.locator('.teleprompter__row').first()).toBeAttached();

  const start = await readingRow(page);
  await request.get('api/teleprompter/speed/20');
  await request.get('api/teleprompter/play');
  await page.waitForTimeout(1500);

  const late = await context.newPage();
  await late.goto(remoteUrl);
  await expect(late.locator('.teleprompter__row').first()).toBeAttached();
  await expect.poll(() => readingRow(late)).toBeGreaterThan(start);

  await expect
    .poll(async () => {
      const [first, second] = await Promise.all([readingRow(page), readingRow(late)]);
      return Math.abs(first - second);
    })
    .toBeLessThan(0.05);

  await late.reload();
  await expect(late.locator('.teleprompter__row').first()).toBeAttached();
  await expect
    .poll(async () => {
      const [first, second] = await Promise.all([readingRow(page), readingRow(late)]);
      return Math.abs(first - second);
    })
    .toBeLessThan(0.05);

  await request.get('api/teleprompter/pause');
  await expect.poll(async () => Math.abs((await readingRow(page)) - (await readingRow(late)))).toBeLessThan(0.001);
});

test('every screen shows the same lines, each sized to fit the text width', async ({ page }) => {
  const linesOn = async (width: number, height: number) => {
    await page.setViewportSize({ width, height });
    await page.goto(remoteUrl);
    await expect(page.locator('.teleprompter__row--text').first()).toBeVisible();
    // the text is sized again once the web font loads
    await page.evaluate(() => document.fonts.ready);
    const fit = () =>
      page.locator('.teleprompter__content').evaluate((content) => {
        const rows = [...content.querySelectorAll<HTMLElement>('.teleprompter__row--text')];
        return {
          overflowing: rows.filter((row) => row.scrollWidth > row.clientWidth + 1).length,
          widest: Math.max(...rows.map((row) => row.scrollWidth)) / content.clientWidth,
        };
      });
    await expect.poll(async () => (await fit()).overflowing).toBe(0);
    expect((await fit()).widest).toBeGreaterThan(0.85);
    return rowTexts(page);
  };

  const onDesktop = await linesOn(1920, 1080);
  const onPhone = await linesOn(390, 844);
  expect(onPhone).toEqual(onDesktop);
});

test('a screen keeps the line it shows after its window changes size', async ({ page, request }) => {
  /** the row drawn at the reading line, against the row its position counts */
  const shownAndCounted = async () => {
    const shown = await page.getByTestId('teleprompter-reading-line').evaluate((line) => {
      const box = line.getBoundingClientRect();
      const middle = box.top + box.height / 2;
      const rows = [...document.querySelectorAll('.teleprompter__row')];
      return rows.findIndex((row) => {
        const { top, bottom } = row.getBoundingClientRect();
        return top <= middle && bottom > middle;
      });
    });
    return { shown, counted: Math.round(await settledRow(page)) };
  };

  await page.setViewportSize({ width: 1000, height: 700 });
  await page.goto(remoteUrl);
  await expect(page.locator('.teleprompter__row--text').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  // reading past the first event draws it, then leaves it out of view
  for (let step = 0; step < 6; step++) {
    expect((await request.get('api/teleprompter/scroll/10')).ok()).toBe(true);
    await settledRow(page);
  }
  const before = await shownAndCounted();
  expect(before.shown).toBe(before.counted);

  const rowHeight = () => rowHeightOf(page);
  const heightBefore = await rowHeight();
  await page.setViewportSize({ width: 700, height: 500 });
  // the text is sized for the new width before the rows are compared
  await expect.poll(rowHeight).toBeLessThan(heightBefore);

  // the frame after new rows render moves them to the new row height
  await expect.poll(shownAndCounted).toEqual(before);
});

test('a controller drives every remote screen with its keys, wheel and buttons', async ({ page, context, request }) => {
  const transport = async () => (await (await request.get('api/poll')).json()).payload.teleprompter;

  await page.goto('teleprompter?role=controller');
  await expect(page.getByTestId('teleprompter-badge')).toBeVisible();
  const remote = await context.newPage();
  await remote.goto(remoteUrl);
  await expect(remote.locator('.teleprompter__row--text').first()).toBeVisible();
  await expect(page.locator('.teleprompter__row--text').first()).toBeVisible();

  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await transport()).speed).toBe(startSpeed + 1);
  await page.getByTestId('teleprompter-faster').click();
  await expect.poll(async () => (await transport()).speed).toBe(startSpeed + 2);

  const top = await readingRow(remote);
  await page.keyboard.press('Shift+ArrowDown');
  await expect.poll(() => readingRow(remote)).toBeGreaterThan(top);
  const secondEvent = (await transport()).event?.id;
  await page.getByTestId('teleprompter-next').click();
  await expect.poll(async () => (await transport()).event?.id).not.toBe(secondEvent);
  await page.getByTestId('teleprompter-previous').click();
  await expect.poll(async () => (await transport()).event?.id).toBe(secondEvent);

  const beforeWheel = await settledRow(remote);
  await page.mouse.move(960, 500);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => readingRow(remote)).toBeGreaterThan(beforeWheel + 1);

  expect((await request.get('api/load/index/3')).ok()).toBe(true);
  const loaded = (await transport()).event?.id;
  await page.keyboard.press('Home');
  await expect.poll(async () => (await transport()).event?.id).not.toEqual(loaded);
  await page.getByTestId('teleprompter-loaded').click();
  await expect.poll(async () => (await transport()).event?.id).toEqual(loaded);

  await page.getByTestId('teleprompter-play').click();
  await expect.poll(async () => (await transport()).playback).toBe('play');
  await page.keyboard.press('Space');
  await expect.poll(async () => (await transport()).playback).toBe('pause');

  await request.get('api/stop');
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true });

  test('a controller drags the script with a finger, which remote screens follow', async ({ page, context }) => {
    await page.goto('teleprompter?role=controller');
    const remote = await context.newPage();
    await remote.goto(remoteUrl);
    await expect(remote.locator('.teleprompter__row--text').first()).toBeVisible();
    await expect(page.locator('.teleprompter__row--text').first()).toBeVisible();
    const before = await settledRow(remote);

    await dragUp(context, page, 4);

    await expect.poll(async () => (await settledRow(remote)) - before).toBeCloseTo(4, 1);
    await expect.poll(async () => Math.abs((await settledRow(page)) - (await settledRow(remote)))).toBeLessThan(0.001);
  });

  test('the script follows the finger on a screen flipped upside down', async ({ page, context }) => {
    await page.goto('teleprompter?flipV=true');
    await expect(page.locator('.teleprompter__row--text').first()).toBeVisible();
    await page.keyboard.press('Shift+ArrowDown');
    const before = await settledRow(page);

    await dragUp(context, page, 2);

    await expect.poll(async () => before - (await settledRow(page))).toBeCloseTo(2, 1);
  });
});

test('a pinch on a trackpad neither zooms the page nor scrolls the script', async ({ page }) => {
  await page.goto('teleprompter');
  await expect(page.locator('.teleprompter__row--text').first()).toBeVisible();
  const start = await settledRow(page);

  const isPrevented = await page.getByTestId('teleprompter-scroller').evaluate((scroller) => {
    const pinch = new WheelEvent('wheel', { deltaY: 200, ctrlKey: true, bubbles: true, cancelable: true });
    scroller.dispatchEvent(pinch);
    return pinch.defaultPrevented;
  });

  expect(isPrevented).toBe(true);
  await page.waitForTimeout(300);
  expect(await readingRow(page)).toBeCloseTo(start, 2);
});

test('a controller pauses the shared playback while its user scrolls, and plays it again once they let go', async ({
  page,
  request,
}) => {
  const playback = async () => (await (await request.get('api/poll')).json()).payload.teleprompter.playback;
  await page.goto('teleprompter?role=controller');
  await expect(page.locator('.teleprompter__row--text').first()).toBeVisible();
  await page.keyboard.press('Space');
  await expect.poll(playback).toBe('play');

  const spinning = spinWheel(page);
  await expect.poll(playback).toBe('pause');
  await spinning;
  await expect.poll(playback).toBe('play');

  // scrolling a paused script leaves it paused
  await page.keyboard.press('Space');
  await expect.poll(playback).toBe('pause');
  await spinWheel(page);
  await page.waitForTimeout(500);
  expect(await playback()).toBe('pause');
});

test('a controller changes the shared playback mode', async ({ page, request }) => {
  const transport = async () => (await (await request.get('api/poll')).json()).payload.teleprompter;

  await page.goto('teleprompter?role=controller');
  const mode = page.getByRole('combobox', { name: 'Playback mode' });
  await expect(mode).toBeVisible();
  await mode.focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('listbox')).toBeVisible();
  // Arrow keys navigate the open menu rather than changing the shared transport speed.
  await page.keyboard.press('ArrowRight');
  expect(await transport()).toMatchObject({ speed: startSpeed, playback: 'pause' });
  await page.getByRole('option', { name: 'Whole script', exact: true }).click();
  await expect.poll(async () => (await transport()).mode).toBe('script');
  // a menu closed with the pointer leaves the keys to the teleprompter
  await expect(page.getByRole('listbox')).toBeHidden();
  await page.keyboard.press('m');
  await expect.poll(async () => (await transport()).mode).toBe('event');
  await page.keyboard.press('m');
  await expect.poll(async () => (await transport()).mode).toBe('script');

  await page.reload();
  await expect(page.getByTestId('teleprompter-playback-mode')).toHaveText('Whole script');
  await page.keyboard.press('m');
  await expect.poll(async () => (await transport()).mode).toBe('event');
});

test('a controller blacks out the following screens, which keep reading underneath', async ({
  page,
  context,
  request,
}) => {
  const transport = async () => (await (await request.get('api/poll')).json()).payload.teleprompter;
  const remote = await context.newPage();
  await remote.goto(remoteUrl);
  await expect(remote.getByText(firstScriptLine, { exact: true })).toBeVisible();
  await page.goto('teleprompter?role=controller');
  const toggle = page.getByTestId('teleprompter-blackout-toggle');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(remote.getByTestId('teleprompter-blackout')).toBeHidden();
  await expect(page.getByTestId('teleprompter-blackout-chip')).toBeHidden();

  await toggle.click();
  await expect(remote.getByTestId('teleprompter-blackout')).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('teleprompter-blackout-chip')).toHaveText('Blackout', { ignoreCase: true });
  await expect(page.getByTestId('teleprompter-blackout')).toHaveCount(0);

  expect((await request.get('api/teleprompter/play')).ok()).toBe(true);
  expect(await transport()).toMatchObject({ playback: 'play', blackout: 'on' });

  await page.keyboard.press('b');
  await expect(remote.getByTestId('teleprompter-blackout')).toBeHidden();
  await expect(page.getByTestId('teleprompter-blackout-chip')).toBeHidden();
  expect(await transport()).toMatchObject({ playback: 'play', blackout: 'off' });
});

test('a pinned control bar stays visible while the user is idle', async ({ page }) => {
  await page.clock.install();
  await page.goto('teleprompter');
  const controls = page.getByTestId('teleprompter-controls');
  const pin = page.getByTestId('teleprompter-pin');
  await expect(controls).toBeVisible();

  await pin.click();
  await expect(pin).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(10, 10);
  await page.clock.fastForward(5000);
  await expect(controls).not.toHaveClass(/teleprompter__controls--idle/);

  await pin.click();
  await expect(pin).toHaveAttribute('aria-pressed', 'false');
  await page.mouse.move(10, 10);
  await page.clock.fastForward(5000);
  await expect(controls).toHaveClass(/teleprompter__controls--idle/);
});

test('a local view has no blackout', async ({ page, request }) => {
  await page.goto('teleprompter');
  await expect(page.getByTestId('teleprompter-controls')).toBeAttached();
  await expect(page.getByTestId('teleprompter-blackout-toggle')).toHaveCount(0);
  expect((await request.get('api/teleprompter/blackout/on')).ok()).toBe(true);
  await expect(page.getByTestId('teleprompter-blackout')).toHaveCount(0);
});

test('a local view runs its own transport over the same script', async ({ page, context, request }) => {
  const transport = async () => (await (await request.get('api/poll')).json()).payload.teleprompter;
  const remote = await context.newPage();
  await remote.goto(remoteUrl);
  await expect(remote.locator('.teleprompter__row--text').first()).toBeVisible();

  await page.goto('teleprompter');
  await expect(page.getByTestId('teleprompter-controls')).toBeVisible();
  await expect(page.getByTestId('teleprompter-badge')).toHaveCount(0);
  await expect(page.locator('.teleprompter__row--text').first()).toBeVisible();
  expect(await rowTexts(page)).toEqual(await rowTexts(remote));

  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('teleprompter-speed')).toHaveText(`${startSpeed + 1}lpm`);
  await expect(page).not.toHaveURL(/speed=/);
  const top = await readingRow(page);
  await page.keyboard.press('Shift+ArrowDown');
  await expect.poll(() => readingRow(page)).toBeGreaterThan(top);

  const beforeScroll = await readingRow(page);
  await page.mouse.move(960, 500);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => readingRow(page)).toBeGreaterThan(beforeScroll + 2);
  await page.waitForTimeout(500);
  const scrolledTo = await readingRow(page);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('teleprompter-play')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => readingRow(page)).toBeGreaterThan(scrolledTo);
  expect(await readingRow(page)).toBeLessThan(scrolledTo + 1);
  await page.keyboard.press('Space');

  expect(await transport()).toMatchObject({ playback: 'pause', speed: startSpeed });
  await expect.poll(async () => (await transport()).playback).toBe('pause');
});

test('a local view moves its rows rather than scroll the page, so only its position moves them', async ({ page }) => {
  await page.goto('teleprompter');
  await expect(page.locator('.teleprompter__row--text').first()).toBeVisible();
  const scroller = page.getByTestId('teleprompter-scroller');
  const start = await settledRow(page);

  await page.mouse.move(960, 500);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => readingRow(page)).toBeGreaterThan(start + 2);
  const scrolledTo = await settledRow(page);
  expect(await scroller.evaluate((element) => element.scrollTop)).toBe(0);

  // find in page or a focus scroll the element, which never moves the rows
  await scroller.evaluate((element) => {
    element.scrollTop = 500;
  });
  expect(await scroller.evaluate((element) => element.scrollTop)).toBe(0);
  expect(await readingRow(page)).toBeCloseTo(scrolledTo, 1);
});

test('a local view eases a jump to the next event, and lands on a whole row', async ({ page }) => {
  await page.goto('teleprompter');
  await expect(page.locator('.teleprompter__row--text').first()).toBeVisible();
  const start = await settledRow(page);

  // the offsets the rows ease through, frame by frame, from before the jump until after it
  const offsets = page.locator('.teleprompter__rows').evaluate(
    (rows) =>
      new Promise<number[]>((resolve) => {
        const seen: number[] = [];
        const from = performance.now();
        (function sample() {
          seen.push(new DOMMatrix(getComputedStyle(rows).transform).m42);
          if (performance.now() - from < 600) requestAnimationFrame(sample);
          else resolve(seen);
        })();
      }),
  );
  await page.keyboard.press('Shift+ArrowDown');
  const eased = await offsets;

  expect(Math.max(...eased)).toBeGreaterThan(0);
  expect(eased.at(-1)).toBe(0);
  const landed = await settledRow(page);
  expect(landed).toBeGreaterThan(start);
  expect(landed).toBeCloseTo(Math.round(landed), 2);
});

test('a local view pauses while its user scrolls, and plays again once they let go', async ({ page }) => {
  const play = page.getByTestId('teleprompter-play');
  await page.goto('teleprompter');
  await expect(page.locator('.teleprompter__row--text').first()).toBeVisible();
  await page.keyboard.press('Space');
  await expect(play).toHaveAttribute('aria-pressed', 'true');

  const spinning = spinWheel(page);
  await expect(play).toHaveAttribute('aria-pressed', 'false');
  await spinning;
  await expect(play).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Space');
});

test('event by event, loading an event brings every remote screen to its first line', async ({ page, request }) => {
  await page.goto(remoteUrl);
  await expect(page.locator('.teleprompter__row--text').first()).toBeVisible();

  expect((await request.get('api/load/index/3')).ok()).toBe(true);
  const firstLine = page.locator('.teleprompter__row--text[data-loaded]').first();
  await expect(firstLine).toBeAttached();
  const row = await firstLine.evaluate((element) =>
    [...element.closest('.teleprompter__content')!.querySelectorAll('.teleprompter__row')].indexOf(element),
  );
  await expect.poll(() => readingRow(page)).toBeCloseTo(row, 1);

  await request.get('api/stop');
});

test('Space plays and pauses, and never presses a focused button or opens a menu', async ({ page, request }) => {
  const playing = async () => (await (await request.get('api/poll')).json()).payload.teleprompter.playback === 'play';
  await page.goto('teleprompter?role=controller');
  await expect(page.locator('.teleprompter__row--text').first()).toBeVisible();

  // closing the view options leaves their button focused
  await page.mouse.move(20, 20);
  await page.getByTestId('navigation__toggle-settings').click();
  await expect(page.getByTestId('apply-view-params')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('apply-view-params')).toHaveCount(0);

  await page.keyboard.press('Space');
  await expect.poll(playing).toBe(true);
  await expect(page.getByTestId('apply-view-params')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toBeHidden();

  await page.keyboard.press('Space');
  await expect.poll(playing).toBe(false);
});

test('the view options choose a playback role, keeping the independent options while another is chosen', async ({
  page,
}) => {
  await page.goto('teleprompter?speed=30');
  await expect(page.getByTestId('teleprompter-speed')).toHaveText('30lpm');

  await page.mouse.move(20, 20);
  await page.getByTestId('navigation__toggle-settings').click();
  await expect(page.getByRole('radio', { name: 'Independent' })).toBeChecked();
  await page.getByRole('radio', { name: 'Follower' }).click();
  await expect(page.getByText('Not applied yet', { exact: false })).toBeVisible();
  await page.getByTestId('apply-view-params').click();

  await expect(page).toHaveURL(/role=remote/);
  await expect(page).toHaveURL(/speed=30/);
  await expect(page.getByTestId('teleprompter-controls')).toHaveCount(0);
});

test('the end of an event shows on the reading line', async ({ page, request }) => {
  await page.goto(remoteUrl);
  await expect(page.locator('.teleprompter__row--text').first()).toBeVisible();
  // start a few rows before the end of the first event, so playback reaches it quickly
  const firstEventRows = await page
    .locator('.teleprompter__row')
    .evaluateAll((rows) => rows.findIndex((row, index) => index > 0 && row.matches('.teleprompter__row--heading')));
  expect((await request.get(`api/teleprompter/scroll/${firstEventRows - 4}`)).ok()).toBe(true);

  await request.get('api/teleprompter/speed/40');
  await request.get('api/teleprompter/play');
  await expect(page.getByTestId('teleprompter-end')).toBeVisible({ timeout: 10_000 });

  await request.get('api/teleprompter/play');
  await expect(page.getByTestId('teleprompter-end')).toHaveCount(0);
});

test('a view showing only the loaded event keeps its keyboard controls while waiting for one', async ({
  page,
  request,
}) => {
  await request.get('api/stop');
  await page.goto('teleprompter?onlyLoaded=true');
  const waiting = page.getByText('Waiting for an event to load', { exact: false });
  await expect(waiting).toBeVisible();

  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('teleprompter-speed')).toHaveText(`${startSpeed + 1}lpm`);

  expect((await request.get('api/load/index/2')).ok()).toBe(true);
  await expect(page.locator('.teleprompter__row--text').first()).toBeVisible();
  await expect(page.locator('.teleprompter__row:not([data-loaded])')).toHaveCount(0);

  await request.get('api/stop');
  await expect(waiting).toBeVisible();
});

test('scrolling a local view which shows only the loaded event keeps the reader in that event', async ({
  page,
  request,
}) => {
  // give the second event enough script to scroll through
  const rundown = await (await request.get('data/rundowns/current')).json();
  const [, second] = rundown.flatOrder.filter((id: string) => rundown.entries[id].type === 'event');
  const note = Array.from({ length: 12 }, (_, line) => `Line ${line + 1} of the second event`).join('\n');
  expect((await request.put(`data/rundowns/${rundown.id}/entry`, { data: { id: second, note } })).ok()).toBe(true);
  expect((await request.get('api/load/index/2')).ok()).toBe(true);

  await page.goto('teleprompter?onlyLoaded=true&source=note');
  await expect(page.getByText('Line 1 of the second event')).toBeVisible();
  const start = await readingRow(page);

  await page.mouse.move(960, 500);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => readingRow(page)).toBeGreaterThan(start + 2);
  const scrolledTo = await readingRow(page);
  await page.waitForTimeout(500);
  expect(await readingRow(page)).toBeCloseTo(scrolledTo, 1);

  // past the end of the event, the rows stop at its end and stay there once the user lets go
  await page.mouse.wheel(0, 4000);
  await expect.poll(() => readingRow(page)).toBeGreaterThan(scrolledTo);
  const atEnd = await readingRow(page);
  await page.waitForTimeout(500);
  expect(await readingRow(page)).toBeCloseTo(atEnd, 1);

  await request.get('api/stop');
});

test('a local view keeps its place when a smaller window shrinks the text', async ({ page }) => {
  const rowHeight = () => rowHeightOf(page);
  const frames = () =>
    page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        ),
    );

  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('teleprompter?mode=script');
  await expect(page.locator('.teleprompter__row--text').first()).toBeVisible();

  // a reader a few screens down the script
  for (let press = 0; press < 3; press++) await page.keyboard.press('PageDown');
  const before = await settledRow(page);
  expect(before).toBeGreaterThan(0);
  const largeRows = await rowHeight();

  await page.setViewportSize({ width: 800, height: 900 });
  await expect.poll(rowHeight).toBeLessThan(largeRows * 0.75);
  await frames();
  expect(await readingRow(page)).toBeCloseTo(before, 0);
});

test('a view playing on its own reads the field it names, while the shared playback keeps the project field', async ({
  page,
  context,
}) => {
  await page.goto('teleprompter?source=title');
  // the demo project's headings are titles, so each event's script is its own heading
  const heading = page.locator('.teleprompter__row--heading').first();
  await expect(heading).toBeVisible();
  await expect(page.locator('.teleprompter__row--text').first()).toHaveText((await heading.textContent()) ?? '');

  const remote = await context.newPage();
  await remote.goto(`${remoteUrl}&source=title`);
  await expect(remote.getByText(firstScriptLine, { exact: true })).toBeVisible();
});

test('heading visibility preserves sync and script text stays readable outside the loaded event', async ({
  page,
  context,
  request,
}) => {
  await request.get('api/load/index/2');
  await request.get('api/teleprompter/goto/index/3');
  await page.goto(remoteUrl);
  const hidden = await context.newPage();
  await hidden.goto(`${remoteUrl}&hideHeadings=true`);

  await expect(page.locator('.teleprompter__row--heading').first()).toBeVisible();
  await expect(hidden.locator('.teleprompter__row--text').first()).toBeAttached();
  await expect(hidden.locator('.teleprompter__row--heading').first()).toHaveCSS('visibility', 'hidden');
  expect(await rowTexts(hidden)).toEqual(await rowTexts(page));
  // the heading of the event being read, as rows far from the reading line are not laid out until the screen reaches it
  await settledRow(hidden);
  const headingHeight = await hidden
    .locator('.teleprompter__row--heading')
    .nth(2)
    .evaluate((row) => row.getBoundingClientRect().height);
  expect(headingHeight).toBeGreaterThan(0);
  await expect.poll(async () => Math.abs((await readingRow(page)) - (await readingRow(hidden)))).toBeLessThan(0.01);
  await expect(page.locator('.teleprompter__row--text:not([data-loaded])').first()).toHaveCSS('opacity', '1');
  await request.get('api/stop');
});
