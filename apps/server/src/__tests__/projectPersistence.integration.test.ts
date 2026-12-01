import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { DatabaseModel, Rundown, SupportedEntry } from 'ontime-types';

import { type TestServer, startTestServer } from './testServer.js';

const projectsDir = () => join(process.env.ONTIME_DATA!, 'projects');
const corruptDir = () => join(process.env.ONTIME_DATA!, 'corrupt files');

async function loadedProject(server: TestServer): Promise<string> {
  const { lastLoadedProject } = await (await server.get('/data/db/all')).json();
  return lastLoadedProject;
}

/** stops the server, and sets aside a file of the same name as its project, as an earlier failed load would */
async function stopWithEarlierBackup(server: TestServer): Promise<string> {
  const project = await loadedProject(server);
  await server.stop();
  await mkdir(corruptDir(), { recursive: true });
  await writeFile(join(corruptDir(), `${project}.json`), '{ set aside earlier');
  return project;
}

// each start loads the full server module graph, which takes a few seconds on slower machines
describe('project persistence', { timeout: 15_000 }, () => {
  test('rundown edits are saved to the project file and restored after a restart', async () => {
    const firstRun = await startTestServer();
    onTestFinished(() => firstRun.stop());
    const rundown: Rundown = await (await firstRun.get('/data/rundowns/current')).json();
    const eventId = rundown.flatOrder.find((id) => rundown.entries[id].type === SupportedEntry.Event);
    expect(eventId).toBeDefined();

    const response = await firstRun.send('PUT', `/data/rundowns/${rundown.id}/entry`, {
      id: eventId,
      title: 'Edited before restart',
    });
    expect(response.status).toBe(200);
    const edited: Rundown = await (await firstRun.get('/data/rundowns/current')).json();
    await firstRun.stop();

    const projectFile = join(process.env.ONTIME_DATA!, 'projects', 'demo project.json');
    const saved: DatabaseModel = JSON.parse(await readFile(projectFile, 'utf-8'));
    const savedEvent = saved.rundowns[rundown.id].entries[eventId!];
    expect(savedEvent).toMatchObject({ title: 'Edited before restart' });
    // the file stores only user input, loading derives the rest
    expect(saved.rundowns[rundown.id]).not.toHaveProperty('flatOrder');
    for (const derived of ['parent', 'delay', 'gap', 'dayOffset']) {
      expect(savedEvent).not.toHaveProperty(derived);
    }

    const secondRun = await startTestServer();
    onTestFinished(() => secondRun.stop());
    const restored: Rundown = await (await secondRun.get('/data/rundowns/current')).json();
    expect(restored).toStrictEqual(edited);
  });

  test('a project which fails to load is set aside, keeping a file of the same name set aside earlier', async () => {
    const firstRun = await startTestServer();
    onTestFinished(() => firstRun.stop());
    const project = await stopWithEarlierBackup(firstRun);
    await writeFile(join(projectsDir(), `${project}.json`), '{ not json');

    const secondRun = await startTestServer();
    onTestFinished(() => secondRun.stop());

    expect(await readdir(projectsDir())).not.toContain(`${project}.json`);
    expect(await readFile(join(corruptDir(), `${project}.json`), 'utf-8')).toBe('{ set aside earlier');
    expect(await readFile(join(corruptDir(), `${project} (1).json`), 'utf-8')).toBe('{ not json');
  });

  test('a project which loads with errors is backed up, keeping a file of the same name backed up earlier', async () => {
    const firstRun = await startTestServer();
    onTestFinished(() => firstRun.stop());
    const project = await stopWithEarlierBackup(firstRun);
    // without custom fields the file parses, but fails validation
    const projectFile = join(projectsDir(), `${project}.json`);
    const { customFields: _, ...withoutCustomFields } = JSON.parse(await readFile(projectFile, 'utf-8'));
    await writeFile(projectFile, JSON.stringify(withoutCustomFields));

    const secondRun = await startTestServer();
    onTestFinished(() => secondRun.stop());

    expect(await loadedProject(secondRun)).toBe(`${project} (recovered)`);
    expect(await readFile(join(corruptDir(), `${project}.json`), 'utf-8')).toBe('{ set aside earlier');
    expect(await readdir(corruptDir())).toContain(`${project} (1).json`);
  });

  test('an imported project which fails to load is not kept', async () => {
    const server = await startTestServer();
    onTestFinished(() => server.stop());
    const body = new FormData();
    body.append('project', new Blob(['{ not json'], { type: 'application/json' }), 'broken import.json');

    const response = await server.request('/data/db/upload', { method: 'POST', body });

    expect(response.status).toBe(400);
    expect(await readdir(projectsDir())).not.toContain('broken import.json');
  });

  test('an imported project which the parser repairs is set aside and loaded recovered, logging the repair', async () => {
    const server = await startTestServer();
    onTestFinished(() => server.stop());
    const project = await loadedProject(server);
    const data: DatabaseModel = JSON.parse(await readFile(join(projectsDir(), `${project}.json`), 'utf-8'));
    const rundown = Object.values(data.rundowns)[0];
    rundown.entries.orphan = { ...rundown.entries[rundown.order[0]], id: 'orphan' };
    const body = new FormData();
    body.append('project', new Blob([JSON.stringify(data)], { type: 'application/json' }), 'repaired import.json');

    const response = await server.request('/data/db/upload', { method: 'POST', body });

    expect(response.status).toBe(201);
    expect(await loadedProject(server)).toBe('repaired import (recovered)');
    expect(await readdir(corruptDir())).toContain('repaired import.json');
    const logs: { text: string }[] = await (await server.get('/data/logs/entries')).json();
    expect(logs.map(({ text }) => text)).toContain(
      'Project parse failed section=Rundowns error="Entry is not reachable from the rundown order, skipping: orphan"',
    );
  });
});
