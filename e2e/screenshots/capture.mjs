/* oxlint-disable no-await-in-loop -- Playback history and captures share one server clock and must run in order. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { chromium, expect } from '@playwright/test';

const root = fileURLToPath(new URL('../../', import.meta.url));
const output = join(root, process.env.CAPTURE_OUTPUT || 'automated-screenshots/demo');
const viewport = {
  width: Number(process.env.CAPTURE_WIDTH || 1920),
  height: Number(process.env.CAPTURE_HEIGHT || 1080),
};
const scale = Number(process.env.CAPTURE_SCALE || 1);
const data = await mkdtemp(join(tmpdir(), 'ontime-screenshots-'));
const clockPath = join(data, 'clock.txt');
const frozen = Date.parse('2026-10-17T09:52:30+02:00');
const setClock = async (at) => {
  await writeFile(`${clockPath}.tmp`, String(at));
  await rename(`${clockPath}.tmp`, clockPath);
};
await mkdir(output, { recursive: true });
// the demo show starts at the next half hour, 09:00
await setClock(Date.parse('2026-10-17T08:45:00+02:00'));

// Reserve a free port rather than connecting to an existing Ontime instance.
const reservation = createServer();
reservation.listen(0, '127.0.0.1');
await once(reservation, 'listening');
const port = reservation.address().port;
await new Promise((resolve) => reservation.close(resolve));
const base = `http://127.0.0.1:${port}`;
const serverRequire = createRequire(join(root, 'apps/server/package.json'));
const server = spawn(
  process.execPath,
  [
    '--import',
    fileURLToPath(new URL('./clock.mjs', import.meta.url)),
    '--import',
    serverRequire.resolve('tsx'),
    'apps/server/src/index.ts',
  ],
  {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: 'development',
      PORT: String(port),
      ONTIME_DATA: data,
      ONTIME_SCREENSHOT_CLOCK: clockPath,
      TSX_TSCONFIG_PATH: 'apps/server/tsconfig.app.json',
      TZ: 'Europe/Oslo',
      IS_TEST: '',
      IS_CLOUD: '',
      ROUTER_PREFIX: '',
      SESSION_PASSWORD: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  },
);
let serverLog = '';
server.stdout.on('data', (chunk) => {
  serverLog += chunk;
});
server.stderr.on('data', (chunk) => {
  serverLog += chunk;
});
let browser;

async function request(path, method = 'GET') {
  const response = await fetch(base + path, { method });
  assert.ok(response.ok, `${path}: ${response.status} ${await response.clone().text()}`);
  return response.json();
}

/** The Script field holds whole presenter scripts, which would stretch every table row */
async function hideScriptColumn(page) {
  await expect(page.getByRole('columnheader', { name: 'Video', exact: true })).toBeVisible();
  const script = page.getByRole('columnheader', { name: 'Script', exact: true });
  // the browser remembers the columns of each table, so a later capture finds it hidden
  if ((await script.count()) === 0) return;
  await script.getByRole('button').click();
  await page.getByRole('menuitem', { name: 'Hide column' }).click();
  await expect(script).toHaveCount(0);
  // the rows changed height: the table opens at the live event again
  await page.reload();
  await expect(page.getByRole('columnheader', { name: 'Video', exact: true })).toBeVisible();
}

async function poll() {
  return (await request('/api/poll')).payload;
}

try {
  await expect
    .poll(
      async () => {
        assert.equal(server.exitCode, null, serverLog);
        try {
          return (await fetch(base + '/api')).ok;
        } catch {
          return false;
        }
      },
      { timeout: 30000, message: 'Screenshot server did not start' },
    )
    .toBe(true);
  await request('/data/projects/demo', 'POST');
  const demo = await request('/data/projects/current');
  const { order, entries } = demo.rundowns.default;
  const events = order
    .map((id) => entries[id])
    .flatMap((entry) => (entry.type === 'group' ? entry.entries.map((id) => entries[id]) : entry))
    .filter((entry) => entry.type === 'event' && !entry.skip);
  const current = events.find((event) => event.cue === '2.3');
  assert.ok(current, 'Demo must include the keynote at cue 2.3');
  const upcoming = events.filter((event) => event.timeStart > current.timeStart);
  const nextFlag = upcoming.find((event) => event.flag);
  assert.ok(nextFlag, 'Demo needs an upcoming flagged event');

  // Stage real playback history without changing any of the demo project or rundown data.
  for (const event of events.slice(0, events.indexOf(current) + 1)) {
    await setClock(Date.parse('2026-10-17T00:00:00+02:00') + event.timeStart);
    // the event which ends is reported with the clock of the last tick
    await expect.poll(async () => (await poll()).clock).toBe(event.timeStart);
    await request(`/api/start/id/${event.id}`);
  }
  const message = new URLSearchParams({
    text: '',
    visible: 'false',
    secondarySource: 'secondary',
  });
  await request(`/api/message/timer?${message}`);
  await request(`/api/message/secondary/${encodeURI('Please slow down')}`);
  for (const [index, duration] of [
    [1, 1800000],
    [2, 900000],
    [3, 300000],
  ]) {
    await request(`/api/auxtimer/${index}/duration/${duration}`);
    if (index === 1) await request(`/api/auxtimer/${index}/start`);
  }
  await setClock(frozen);
  await expect.poll(async () => (await poll()).clock).toBe(35550000);
  await expect.poll(async () => (await poll()).auxtimer1.current).toBe(1050000);
  // The shared teleprompter reader starts at the loaded event once the script is first built: build it here
  await request('/data/teleprompter/script');
  const before = await poll();
  assert.equal(before.eventFlag?.id, nextFlag.id);
  assert.deepEqual(
    [before.auxtimer1.playback, before.auxtimer2.playback, before.auxtimer3.playback],
    ['start', 'stop', 'stop'],
  );
  assert.equal(before.message.timer.visible, false);
  assert.equal(before.message.timer.text, '');

  const coffee = events.find((event) => event.cue === '3.1');
  assert.ok(coffee, 'Demo must include the coffee break at cue 3.1');
  const countdown = new URLSearchParams({ 'secondary-src': 'note' });
  for (const event of upcoming) countdown.append('sub', event.id);
  const views = [
    ['Editor — Run', '/editor?mode=run'],
    ['Editor — Edit', '/editor?mode=edit'],
    ['Editor — Run table', '/editor?mode=run'],
    ['Cuesheet', '/cuesheet'],
    ['Operator', '/op?secondary-src=note&subscribe=Video&showStart=true'],
    ['Timer', '/timer'],
    ['Backstage', '/backstage'],
    ['Timeline', '/timeline?fixedSize=true&secondary-src=note'],
    ['Studio Clock', '/studio'],
    ['Countdown', `/countdown?${countdown}`],
    ['Project Info', '/info'],
    ['Cuesheet — Video department', '/cuesheet'],
    ['Editor — Run delayed', '/editor?mode=run'],
    ['Teleprompter', '/teleprompter?onlyLoaded=true'],
    ['Countdown — single event', `/countdown?sub=${coffee.id}`],
  ];
  browser = await chromium.launch();
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: scale,
    timezoneId: 'Europe/Oslo',
    locale: 'en-GB',
    colorScheme: 'dark',
  });
  const errors = [];
  const captures = [];
  for (const [index, [label, path]] of views.entries()) {
    const name = `${String(index + 1).padStart(2, '0')}-${label.toLowerCase().replace(/[^a-z]+/g, '-')}`;
    const delayed = label === 'Editor — Run delayed';
    const table = delayed || label === 'Editor — Run table';
    const department = label === 'Cuesheet — Video department';
    if (delayed) {
      await request('/api/addtime/add/300000');
      await expect.poll(async () => (await poll()).timer.addedTime).toBe(before.timer.addedTime + 300000);
    }
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', (error) => errors.push({ label, message: error.message }));
    await page.clock.setFixedTime(frozen);
    // The client shows the server clock as a measured offset plus performance.now(), which keeps running
    // while setFixedTime only fixes Date. Freeze it for the app, so the clock and animated progress never drift.
    // React's scheduler lives in the entry chunk and needs real time: a frozen one stalls Suspense, such as the
    // Backstage QR code. Register after setFixedTime and per page: an earlier or context-level script freezes
    // the page clock's own timers too, and the app never leaves its loading spinner.
    await page.addInitScript(() => {
      const realNow = performance.now.bind(performance);
      const frozenNow = realNow();
      Object.defineProperty(performance, 'now', {
        configurable: true,
        value: () =>
          /\/assets\/index-[^/]*\.js/.test(new Error().stack?.split('\n')[2] ?? '') ? realNow() : frozenNow,
      });
    });
    await page.goto(base + path);
    if (label === 'Project Info') {
      await expect(page.getByTestId('project-view')).toContainText(demo.project.description);
      await expect(page.locator('.info__image')).toBeVisible();
    } else if (label.startsWith('Countdown')) {
      await expect(page.getByText(coffee.title).first()).toBeVisible();
    } else if (label.startsWith('Cuesheet')) {
      await expect(page.getByText(demo.rundowns.default.title, { exact: true }).first()).toBeVisible();
    } else if (!path.startsWith('/editor')) {
      await expect(page.locator('body')).toContainText(current.title);
    }
    if (label === 'Teleprompter') {
      // the script comes from the demo's Script field, set as the project's teleprompter source
      await expect(page.getByTestId('teleprompter-view')).toBeVisible();
      await expect(page.getByTestId('teleprompter-view')).toContainText(current.title);
    }
    if (label === 'Backstage') await expect(page.locator('.info-card svg')).toBeVisible();
    if (label === 'Timeline') await expect(page.getByText(current.note, { exact: true }).first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    if (path.startsWith('/editor')) {
      await expect(page.getByTestId('rundown-event').first()).toBeVisible();
      const welcome = page.getByRole('button', { name: 'Close welcome screen' });
      if (await welcome.isVisible()) await welcome.click();
      if (table) {
        await page.getByRole('button', { name: 'Table', exact: true }).click();
        await hideScriptColumn(page);
      }
      // the titles count down to the next flag
      await expect(page.getByRole('listitem').filter({ hasText: nextFlag.title }).first()).toContainText(/\d+m/);
    }
    if (label.startsWith('Cuesheet')) {
      // turning Edit off scrolls to the live event, so the rows get their final height first
      await hideScriptColumn(page);
      if (!department) await page.getByRole('button', { name: 'Editing', exact: true }).click();
      if (department) {
        await page.getByRole('button', { name: 'Table options' }).click();
        for (const column of ['Audio', 'Slide']) {
          await page.getByRole('checkbox', { name: column, exact: true }).uncheck();
        }
        await page.keyboard.press('Escape');
        await expect(page.getByRole('columnheader', { name: 'Video', exact: true })).toBeVisible();
        await expect(page.getByRole('columnheader', { name: 'Audio', exact: true })).toHaveCount(0);
        for (const [column, extraWidth] of [
          ['Title', 200],
          ['Note', 200],
          ['Video', 300],
        ]) {
          const header = page.getByRole('columnheader', { name: column, exact: true });
          await header.hover();
          const initialWidth = (await header.boundingBox()).width;
          await expect
            .poll(async () => (await header.locator('[class*="resizer"]').boundingBox()).width)
            .toBeGreaterThan(0);
          const handle = await header.locator('[class*="resizer"]').boundingBox();
          assert.ok(handle, `Missing resize handle for ${column}`);
          await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
          await page.mouse.down();
          await page.mouse.move(handle.x + handle.width / 2 + extraWidth, handle.y + handle.height / 2, { steps: 5 });
          await page.mouse.up();
          await expect
            .poll(async () => (await header.boundingBox()).width)
            .toBeGreaterThan(initialWidth + extraWidth - 2);
        }
      }
    }
    if (delayed) {
      await expect(page.getByTestId('panel-timer-control')).toContainText('+5:00');
    }
    if (path.startsWith('/editor')) {
      const currentRow = table
        ? page.locator(`[data-testid="cuesheet-event"][data-entry-id="${current.id}"]`)
        : page.getByTestId(`entry-${events.indexOf(current) + 1}`).getByTestId('rundown-event');
      if (path.includes('mode=edit')) {
        await page
          .getByRole('listitem')
          .filter({ has: page.getByText(current.title, { exact: true }) })
          .click();
        // navigation leaves a row which is already in view where it is, so the list is scrolled to bring it near the top
        const { y } = await currentRow.boundingBox();
        await currentRow.hover();
        await page.mouse.wheel(0, y - 250);
      }
      await expect.poll(async () => (await currentRow.boundingBox())?.y ?? Infinity).toBeLessThan(320);
      // The scroll is animated: wait until the row stops moving, not just until it passes the threshold
      let previousY;
      await expect
        .poll(
          async () => {
            const y = (await currentRow.boundingBox())?.y;
            const settled = y === previousY;
            previousY = y;
            return settled;
          },
          { intervals: [150] },
        )
        .toBe(true);
      await expect(page.getByRole('button', { name: 'Follow' })).toHaveCount(0);
      if (!path.includes('mode=edit')) {
        await expect(page.getByRole('listitem').filter({ hasText: events[0].title }).first()).toContainText('On time');
      }
    }
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      window.getSelection()?.removeAllRanges();
    });
    await expect(page.locator(':focus')).toHaveCount(0);
    await page.mouse.move(viewport.width - 1, viewport.height - 1);
    // Let the real navigation controls fade out, without changing product styles.
    const navigation = page.locator('#fadeable-navigation');
    if (await navigation.count()) await expect(navigation).toHaveCSS('opacity', '0', { timeout: 10000 });
    await expect
      .poll(() =>
        page.locator('img').evaluateAll((images) =>
          images.every((image) => {
            const { top, bottom, left, right } = image.getBoundingClientRect();
            const offscreen = bottom <= 0 || top >= innerHeight || right <= 0 || left >= innerWidth;
            return offscreen || (image.complete && image.naturalWidth > 0);
          }),
        ),
      )
      .toBe(true);
    await expect.poll(async () => (await poll()).clock).toBe(35550000);
    if (!['Project Info', 'Teleprompter'].includes(label))
      await expect(page.getByText('09:52:30', { exact: true }).first()).toBeVisible();
    await expect.poll(async () => (await poll()).auxtimer1.current).toBe(before.auxtimer1.current);
    if (['Editor — Run', 'Editor — Run table', 'Studio Clock'].includes(label)) {
      const auxTimer = label === 'Studio Clock' ? '17:30' : '00:17:30';
      await expect(page.getByText(auxTimer, { exact: true }).first()).toBeVisible();
    }
    // Closing a menu can restore focus after its transition; clear it after all waits.
    if (department || delayed) await page.getByText('09:52:30', { exact: true }).first().click();
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      window.getSelection()?.removeAllRanges();
    });
    await expect(page.locator(':focus')).toHaveCount(0);
    await page.mouse.move(viewport.width - 1, viewport.height - 1);
    const runtime = await poll();
    if (delayed) {
      assert.equal(runtime.offset.absolute, before.offset.absolute + 300000);
      assert.equal(runtime.timer.expectedFinish, before.timer.expectedFinish + 300000);
    } else {
      assert.deepEqual(runtime, before, `Runtime changed before ${label}`);
    }
    // Signage comparison: wait for the refreshed clock to paint before capturing.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.screenshot({ path: join(output, `${name}.png`), animations: 'disabled' });
    captures.push({
      name,
      label,
      path,
      scenario: delayed ? 'delayed' : department ? 'department' : 'standard',
      runtime,
      metrics: await page
        .locator(
          '.backstage, .project-header, .clock-container, .schedule-container, .timer, .event, .title-card__title, .title-card__label, .time-entry__value, .info-card, .entry',
        )
        .evaluateAll((elements) =>
          elements.map((element) => {
            const r = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            return {
              selector: element.className,
              text: element.textContent,
              fontSize: style.fontSize,
              zoom: style.zoom,
              x: r.x,
              y: r.y,
              width: r.width,
              height: r.height,
              scrollWidth: element.scrollWidth,
              clientWidth: element.clientWidth,
            };
          }),
        ),
      text: await page.locator('body').innerText(),
    });
    if (delayed) {
      await request('/api/addtime/remove/300000');
      await expect.poll(async () => (await poll()).timer.addedTime).toBe(before.timer.addedTime);
    }
    await page.close();
    console.log(`Captured ${label}`);
  }
  const after = await poll();
  assert.deepEqual(after, before, 'Runtime changed across screenshots');
  assert.deepEqual(errors, [], 'Uncaught browser errors');
  assert.deepEqual(await request('/data/projects/current'), demo, 'Capture changed the demo project');
  await writeFile(
    join(output, 'capture-report.json'),
    JSON.stringify(
      {
        viewport: `${viewport.width}x${viewport.height}`,
        scale,
        frozen: '2026-10-17 09:52:30 Europe/Oslo',
        before,
        after,
        errors,
        captures,
      },
      null,
      2,
    ),
  );
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Ontime demo screenshots</title><style>body{margin:24px;background:#101114;color:#eee;font:16px system-ui}h1{font-size:24px}main{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}a{color:inherit;text-decoration:none;background:#1b1c20}img{display:block;width:100%}p{margin:12px}</style><h1>Ontime demo · ${viewport.width} × ${viewport.height} · 09:52:30</h1><main>${captures.map(({ name, label }) => `<a href="${name}.png"><img src="${name}.png" alt="${label}"><p>${label}</p></a>`).join('')}</main></html>`;
  await writeFile(join(output, 'index.html'), html);
  const gallery = await context.newPage();
  await gallery.setViewportSize({ width: 1680, height: 1200 });
  await gallery.goto(pathToFileURL(join(output, 'index.html')).href);
  await gallery.locator('img').evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
  await gallery.screenshot({ path: join(output, 'overview.png'), fullPage: true });
  console.log(`Saved ${captures.length} screenshots and gallery to ${output}`);
} catch (error) {
  const page = browser?.contexts()[0]?.pages().at(-1);
  if (page) {
    await page.screenshot({ path: join(output, 'failure.png') });
    console.error(await page.locator('body').innerText());
  }
  console.error(serverLog);
  throw error;
} finally {
  await browser?.close();
  if (server.exitCode === null && server.signalCode === null) {
    server.kill('SIGTERM');
    await once(server, 'exit');
  }
  await rm(data, { recursive: true, force: true });
}
