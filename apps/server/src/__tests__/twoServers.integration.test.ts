import { setTimeout as delay } from 'node:timers/promises';

import type { OntimeEvent, SessionStats } from 'ontime-types';
import xlsx from 'xlsx';

import { type TestServer, createDataDir, currentRundown, loadFixtureProject, startTestServer } from './testServer.js';

async function nodeId(server: TestServer): Promise<string> {
  const stats: SessionStats = await (await server.get('/data/session')).json();
  return stats.nodeId;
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
  // the MCP library, loaded with each server, opens stdin once for the life of the process
  void process.stdin;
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

/** the project title as the MCP tool reports it, a single stateless request */
async function mcpProjectTitle(server: TestServer): Promise<string> {
  const response = await server.request('/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'ontime_get_project_info' },
    }),
  });
  const { result } = await response.json();
  return JSON.parse(result.content[0].text).title;
}

// the routes loaded on first request must use the modules of the server they were requested from
test('routes loaded on first request answer from their own server', { timeout: 30_000 }, async () => {
  const a = await startTestServer({ dataDir: await createDataDir() });
  onTestFinished(() => a.stop());
  await loadFixtureProject(a, 'threeEvents');
  const b = await startTestServer({ dataDir: await createDataDir() });
  onTestFinished(() => b.stop());

  const exported = await a.get('/data/excel/export');
  const workbook = xlsx.read(Buffer.from(await exported.arrayBuffer()), { type: 'buffer' });
  expect(workbook.SheetNames).toEqual(['Main']);
  expect(await mcpProjectTitle(a)).toBe('Three events');
  expect(await mcpProjectTitle(b)).not.toBe('Three events');
});
