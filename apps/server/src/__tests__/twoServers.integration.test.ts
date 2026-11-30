import { setTimeout as delay } from 'node:timers/promises';

import type { OntimeEvent, Rundown, SessionStats } from 'ontime-types';

import { type TestServer, createDataDir, loadFixtureProject, startTestServer } from './testServer.js';

async function nodeId(server: TestServer): Promise<string> {
  const stats: SessionStats = await (await server.get('/data/session')).json();
  return stats.nodeId;
}

async function currentRundown(server: TestServer): Promise<Rundown> {
  return (await server.get('/data/rundowns/current')).json();
}

/** handles keeping the process alive, counted by type */
function activeResources(): Map<string, number> {
  const counts = new Map<string, number>();
  for (const type of process.getActiveResourcesInfo()) counts.set(type, (counts.get(type) ?? 0) + 1);
  return counts;
}

/**
 * Resolves once no more handles are open than before, a closed socket takes a moment to release
 * Polls without vi.waitFor, whose own timers would count as open handles
 */
async function expectNoHandlesBeyond(before: Map<string, number>, timeout = 5000) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const extra = [...activeResources()].filter(([type, count]) => count > (before.get(type) ?? 0));
    if (extra.length === 0 || Date.now() > deadline) {
      expect(Object.fromEntries(extra)).toEqual({});
      return;
    }
    await delay(50);
  }
}

// each start loads the full server module graph, which takes a few seconds on slower machines
test('two servers in one process keep their own identity and project', { timeout: 30_000 }, async () => {
  const before = activeResources();
  const a = await startTestServer();
  onTestFinished(() => a.stop());
  const b = await startTestServer({ dataDir: await createDataDir() });
  onTestFinished(() => b.stop());

  expect(await nodeId(a)).not.toBe(await nodeId(b));

  await loadFixtureProject(a, 'threeEvents');
  expect((await currentRundown(a)).id).toBe('main');
  expect((await currentRundown(b)).id).not.toBe('main');

  await loadFixtureProject(b, 'threeEvents');
  const [eventId] = (await currentRundown(a)).flatOrder;
  expect((await a.send('PUT', '/data/rundowns/main/entry', { id: eventId, title: 'Edited on A' })).status).toBe(200);
  expect(((await currentRundown(a)).entries[eventId] as OntimeEvent).title).toBe('Edited on A');
  expect(((await currentRundown(b)).entries[eventId] as OntimeEvent).title).not.toBe('Edited on A');

  await a.stop();
  expect((await currentRundown(b)).id).toBe('main');
  await b.stop();
  await expectNoHandlesBeyond(before);
});
