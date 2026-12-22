import { chmod, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { ProjectFileListResponse } from 'ontime-types';

import { fixtureProjectId } from './fixtures/projects/fixtureProject.js';
import { fixtureProjects } from './fixtures/projects/index.js';
import { type TestServer, appDataDir, createDataDir, loadedProject, startTestServer } from './testServer.js';

const seedProject = {
  ...fixtureProjects.threeEvents,
  project: { ...fixtureProjects.threeEvents.project, title: 'Seed' },
};

/** a data folder with these files in the import folder */
async function dataDirWithSeed(files: Record<string, string | object>) {
  const dataDir = await createDataDir();
  const importDir = join(appDataDir(dataDir), 'import');
  await mkdir(importDir, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    await writeFile(join(importDir, name), typeof content === 'string' ? content : JSON.stringify(content));
  }
  return { dataDir, importDir };
}

async function startSeeded(dataDir: string) {
  const server = await startTestServer({ dataDir });
  onTestFinished(() => server.stop());
  return server;
}

async function listProjects(server: TestServer): Promise<ProjectFileListResponse> {
  return (await server.get('/data/db/all')).json();
}

// each start loads the full server module graph, which takes a few seconds on slower machines
describe('project seed', { timeout: 15_000 }, () => {
  test('a project in the import folder is imported, loaded in place of the demo and removed', async () => {
    const { dataDir, importDir } = await dataDirWithSeed({ 'seed.json': seedProject });

    const server = await startSeeded(dataDir);

    const list = await listProjects(server);
    expect(list.files).toEqual([expect.objectContaining({ id: fixtureProjectId, name: 'seed', title: 'Seed' })]);
    expect(list.loadedProjectId).toBe(fixtureProjectId);
    expect(await readdir(importDir)).toEqual([]);
  });

  test('without a project in the import folder the server starts as usual', async () => {
    const server = await startSeeded(await createDataDir());

    expect((await loadedProject(server)).name).toBe('demo project');
  });

  test('a seed already in the store is skipped and left in place, and the project resumes with the edits made since', async () => {
    const { dataDir, importDir } = await dataDirWithSeed({ 'seed.json': seedProject });
    const first = await startSeeded(dataDir);
    await first.send('PATCH', '/data/db', { project: { title: 'Edited since' } });
    await first.stop();
    // the seed may stay mounted, and hold edits made elsewhere
    const seed = JSON.stringify({ ...seedProject, revision: 99 });
    await writeFile(join(importDir, 'seed.json'), seed);

    const second = await startSeeded(dataDir);

    const list = await listProjects(second);
    expect(list.files).toEqual([expect.objectContaining({ id: fixtureProjectId, title: 'Edited since' })]);
    expect(list.loadedProjectId).toBe(fixtureProjectId);
    expect(await readFile(join(importDir, 'seed.json'), 'utf-8')).toBe(seed);
  });

  test('a seed is imported as a new project when the one in the store is damaged, which is left as it is', async () => {
    const { dataDir, importDir } = await dataDirWithSeed({ 'seed.json': seedProject });
    const first = await startSeeded(dataDir);
    await first.stop();
    const damaged = join(appDataDir(dataDir), 'projects', fixtureProjectId, 'project.json');
    await writeFile(damaged, '{ not json');
    await writeFile(join(importDir, 'seed.json'), JSON.stringify(seedProject));

    const second = await startSeeded(dataDir);

    const list = await listProjects(second);
    expect(list.files.find((file) => file.id === list.loadedProjectId)).toMatchObject({ title: 'Seed' });
    expect(list.loadedProjectId).not.toBe(fixtureProjectId);
    expect(await readFile(damaged, 'utf-8')).toBe('{ not json');
  });

  test('a seed which is put back does not bring back a project deleted in the app', async () => {
    const { dataDir, importDir } = await dataDirWithSeed({ 'seed.json': seedProject });
    const first = await startSeeded(dataDir);
    const created = await (await first.send('POST', '/data/db/new', { name: 'mine' })).json();
    await first.send('DELETE', `/data/db/${fixtureProjectId}`);
    await first.stop();
    await writeFile(join(importDir, 'seed.json'), JSON.stringify(seedProject));

    const second = await startSeeded(dataDir);

    const list = await listProjects(second);
    expect(list.files.map((file) => file.name)).toEqual(['mine']);
    expect(list.loadedProjectId).toBe(created.id);
  });

  test('a seed imported in place of a damaged project is not imported again at the next start', async () => {
    const { dataDir, importDir } = await dataDirWithSeed({ 'seed.json': seedProject });
    const first = await startSeeded(dataDir);
    await first.stop();
    await writeFile(join(appDataDir(dataDir), 'projects', fixtureProjectId, 'project.json'), '{ not json');
    await writeFile(join(importDir, 'seed.json'), JSON.stringify(seedProject));
    const second = await startSeeded(dataDir);
    await second.send('PATCH', '/data/db', { project: { title: 'Edited since' } });
    const { loadedProjectId } = await listProjects(second);
    await second.stop();
    await writeFile(join(importDir, 'seed.json'), JSON.stringify(seedProject));

    const third = await startSeeded(dataDir);

    const list = await listProjects(third);
    expect(list.files).toHaveLength(2);
    expect(list.loadedProjectId).toBe(loadedProjectId);
    expect(list.files.find((file) => file.id === loadedProjectId)?.title).toBe('Edited since');
  });

  test('a seed with a new id is imported and loaded in place of the project which was loaded', async () => {
    const { dataDir, importDir } = await dataDirWithSeed({ 'seed.json': seedProject });
    const first = await startSeeded(dataDir);
    await first.stop();
    const replacementId = 'f2f2f2f2-0000-4000-8000-000000000002';
    await writeFile(
      join(importDir, 'replacement.json'),
      JSON.stringify({ ...seedProject, projectId: replacementId, project: { ...seedProject.project, title: 'New' } }),
    );

    const second = await startSeeded(dataDir);

    const list = await listProjects(second);
    expect(list.files.map((file) => file.id).sort()).toEqual([fixtureProjectId, replacementId]);
    expect(list.loadedProjectId).toBe(replacementId);
  });

  test.each([
    ['more than one project', { 'a.json': seedProject, 'b.json': seedProject }, /found 2/],
    ['a project without an id', { 'seed.json': { ...seedProject, projectId: undefined } }, /no valid projectId/],
    ['a file which is not JSON', { 'seed.json': '{ not json' }, /cannot be read/],
    ['a file which is not a project', { 'seed.json': { projectId: fixtureProjectId } }, /not an Ontime project/],
  ])('the server does not start with %s in the import folder', async (_name, files, message) => {
    const { dataDir } = await dataDirWithSeed(files);

    await expect(startTestServer({ dataDir })).rejects.toThrow(message);
  });

  // root can remove a file from any folder
  test.skipIf(process.getuid?.() === 0)('a seed which cannot be removed only logs a warning', async () => {
    const { dataDir, importDir } = await dataDirWithSeed({ 'seed.json': seedProject });
    // a folder which cannot be written to cannot lose a file
    await chmod(importDir, 0o555);
    onTestFinished(() => chmod(importDir, 0o755));

    const server = await startSeeded(dataDir);

    expect((await listProjects(server)).loadedProjectId).toBe(fixtureProjectId);
    expect(await readFile(join(importDir, 'seed.json'), 'utf-8')).toBeTruthy();
    const logs: { text: string }[] = await (await server.get('/data/logs/entries')).json();
    expect(logs.map(({ text }) => text).some((text) => text.startsWith('File delete failed'))).toBe(true);
  });
});
