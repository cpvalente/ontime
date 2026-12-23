import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DatabaseModel, Rundown, SupportedEntry } from 'ontime-types';

import { makeProjectId } from '../models/dataModel.js';
import { type TestServer, appDataDir, createDataDir, loadedProject, startTestServer } from './testServer.js';

const v4Fixture = fileURLToPath(
  new URL('../api-data/projects/migration/__tests__/fixtures/v4.15.json', import.meta.url),
);
const loadedName = async (server: TestServer) => (await loadedProject(server)).name;
const projectsDir = (dataDir?: string) => join(appDataDir(dataDir), 'projects');
const projectFile = (id: string, dataDir?: string) => join(projectsDir(dataDir), id, 'project.json');
const backupsDir = (id: string) => join(projectsDir(), id, 'backups');

/** stops the server, and leaves a backup of the same name as its project, as an earlier repair would */
async function stopWithEarlierBackup(server: TestServer): Promise<{ id: string; project: string }> {
  const { id, name: project } = await loadedProject(server);
  await server.stop();
  await mkdir(backupsDir(id), { recursive: true });
  await writeFile(join(backupsDir(id), 'project.json'), '{ backed up earlier');
  return { id, project };
}

// each start loads the full server module graph, which takes a few seconds on slower machines
describe('project persistence', { timeout: 15_000 }, () => {
  test('rundown edits are saved to the project file and restored after a restart', async () => {
    const firstRun = await startTestServer();
    onTestFinished(() => firstRun.stop());
    const { id } = await loadedProject(firstRun);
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

    const saved: DatabaseModel = JSON.parse(await readFile(projectFile(id), 'utf-8'));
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

  test('a project file which cannot be read is left as it is, and the start goes on with a new project', async () => {
    const firstRun = await startTestServer();
    onTestFinished(() => firstRun.stop());
    const { id, name: project } = await loadedProject(firstRun);
    await firstRun.stop();
    await writeFile(projectFile(id), '{ not json');

    const secondRun = await startTestServer();
    onTestFinished(() => secondRun.stop());

    expect(await loadedName(secondRun)).not.toBe(project);
    expect(await readFile(projectFile(id), 'utf-8')).toBe('{ not json');
    const { files } = await (await secondRun.get('/data/projects')).json();
    expect(files).toContainEqual(expect.objectContaining({ id, name: project }));
  });

  test('a project which loads with errors is backed up in its own folder, keeping a backup of the same name made earlier', async () => {
    const firstRun = await startTestServer();
    onTestFinished(() => firstRun.stop());
    const { id, project } = await stopWithEarlierBackup(firstRun);
    // without custom fields the file parses, but fails validation
    const { customFields: _, ...withoutCustomFields } = JSON.parse(await readFile(projectFile(id), 'utf-8'));
    await writeFile(projectFile(id), JSON.stringify(withoutCustomFields));

    const secondRun = await startTestServer();
    onTestFinished(() => secondRun.stop());

    expect(await loadedName(secondRun)).toBe(`${project} (recovered)`);
    expect(await readFile(join(backupsDir(id), 'project.json'), 'utf-8')).toBe('{ backed up earlier');
    const backup = JSON.parse(await readFile(join(backupsDir(id), 'project (1).json'), 'utf-8'));
    // the backup is the file as it was before the repair
    expect(backup).not.toHaveProperty('customFields');
  });

  test('a recovered project which loads with errors again keeps its "(recovered)" name', async () => {
    const dataDir = await createDataDir();
    const dropCustomFields = async (id: string) => {
      const { customFields: _, ...withoutCustomFields } = JSON.parse(await readFile(projectFile(id, dataDir), 'utf-8'));
      await writeFile(projectFile(id, dataDir), JSON.stringify(withoutCustomFields));
    };
    const firstRun = await startTestServer({ dataDir });
    onTestFinished(() => firstRun.stop());
    const { id, name: project } = await loadedProject(firstRun);
    await firstRun.stop();
    await dropCustomFields(id);

    const secondRun = await startTestServer({ dataDir });
    onTestFinished(() => secondRun.stop());
    expect(await loadedName(secondRun)).toBe(`${project} (recovered)`);
    await secondRun.stop();
    await dropCustomFields(id);

    const thirdRun = await startTestServer({ dataDir });
    onTestFinished(() => thirdRun.stop());
    expect(await loadedName(thirdRun)).toBe(`${project} (recovered)`);
  });

  test('an imported file which is not a project is refused with 422 and not kept', async () => {
    const server = await startTestServer();
    onTestFinished(() => server.stop());
    const before = (await readdir(projectsDir())).sort();
    const body = new FormData();
    body.append('project', new Blob(['{ not json'], { type: 'application/json' }), 'broken import.json');

    const response = await server.request('/data/projects/from-json', { method: 'POST', body });

    expect(response.status).toBe(422);
    expect((await readdir(projectsDir())).sort()).toEqual(before);
  });

  test('an imported project which the parser repairs is stored repaired and loaded, logging the repair', async () => {
    const server = await startTestServer();
    onTestFinished(() => server.stop());
    const { id: startedWith } = await loadedProject(server);
    const data: DatabaseModel = JSON.parse(await readFile(projectFile(startedWith), 'utf-8'));
    const rundown = Object.values(data.rundowns)[0];
    rundown.entries.orphan = { ...rundown.entries[rundown.order[0]], id: 'orphan' };
    const body = new FormData();
    body.append('project', new Blob([JSON.stringify(data)], { type: 'application/json' }), 'repaired import.json');

    const response = await server.request('/data/projects/from-json', { method: 'POST', body });

    expect(response.status).toBe(201);
    expect(await loadedName(server)).toBe('repaired import (recovered)');
    const stored: DatabaseModel = JSON.parse(await readFile(projectFile((await loadedProject(server)).id), 'utf-8'));
    expect(Object.values(stored.rundowns)[0].entries).not.toHaveProperty('orphan');
    const logs: { text: string }[] = await (await server.get('/data/logs/entries')).json();
    const repairLine =
      'Project parse failed section=Rundowns error="Entry is not reachable from the rundown order, skipping: orphan"';
    expect(logs.filter(({ text }) => text === repairLine)).toHaveLength(1);
  });

  test('starting a new project from a v4 file converts it, and the file is not kept', async () => {
    const server = await startTestServer();
    onTestFinished(() => server.stop());
    const v4 = await readFile(v4Fixture, 'utf-8');
    const body = new FormData();
    body.append('project', new Blob([v4], { type: 'application/json' }), 'from v4.json');

    const response = await server.request('/data/projects/from-json', { method: 'POST', body });

    expect(response.status).toBe(201);
    expect(await loadedName(server)).toBe('from v4');
    const { id } = await loadedProject(server);
    const stored: DatabaseModel = JSON.parse(await readFile(projectFile(id), 'utf-8'));
    expect(Array.isArray(stored.customFields)).toBe(true);
    expect(stored.settings).not.toHaveProperty('serverPort');
    expect(existsSync(backupsDir(id))).toBe(false);
  });

  test('a v4 project in the store is refused with 422, and left as it is', async () => {
    const server = await startTestServer();
    onTestFinished(() => server.stop());
    const before = await loadedProject(server);
    const id = makeProjectId();
    const v4 = JSON.stringify({ ...JSON.parse(await readFile(v4Fixture, 'utf-8')), projectId: id });
    await mkdir(join(projectsDir(), id));
    await writeFile(projectFile(id), v4);
    // the list finds what was put in the folder
    await server.get('/data/projects');

    const response = await server.send('POST', `/data/projects/${id}/load`);

    expect(response.status).toBe(422);
    expect((await response.json()).message).toContain('older version of Ontime');
    expect(await loadedProject(server)).toEqual(before);
    expect(await readFile(projectFile(id), 'utf-8')).toBe(v4);
  });
});
