import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { DatabaseModel, ProjectFileListResponse } from 'ontime-types';

import { makeProjectId } from '../models/dataModel.js';
import { type TestServer, appDataDir, createDataDir, editorWelcome, startTestServer } from './testServer.js';

async function startWithDataDir() {
  const dataDir = await createDataDir();
  const server = await startTestServer({ dataDir });
  onTestFinished(() => server.stop());
  return { server, dataDir, projectsDir: join(appDataDir(dataDir), 'projects') };
}

async function listProjects(server: TestServer): Promise<ProjectFileListResponse> {
  return (await server.get('/data/db/all')).json();
}

const patchProject = (server: TestServer, project: { title?: string; description?: string }) =>
  server.send('PATCH', '/data/db', { project });
const setTitle = (server: TestServer, title: string) => patchProject(server, { title });

describe('project store', { timeout: 15_000 }, () => {
  test('renaming the loaded project keeps it loaded, saves its edits and resumes by id after a restart', async () => {
    const { server, dataDir, projectsDir } = await startWithDataDir();
    const { id } = (await listProjects(server)).files[0];

    // the first edit is still waiting for the delayed save when the project moves
    await patchProject(server, { description: 'Edited before rename' });
    const renamed = await server.send('PUT', `/data/db/${id}/rename`, { name: 'renamed' });
    expect(renamed.status).toBe(201);
    await setTitle(server, 'Edited after rename');
    await server.stop();

    expect(await readFile(join(projectsDir, id, 'name.txt'), 'utf-8')).toBe('renamed');
    const saved: DatabaseModel = JSON.parse(await readFile(join(projectsDir, id, 'project.json'), 'utf-8'));
    expect(saved.projectId).toBe(id);
    expect(saved.project.description).toBe('Edited before rename');
    expect(saved.project.title).toBe('Edited after rename');

    // a name in the app state is ignored: the resume goes by id, whatever name the state holds
    const appStateFile = join(appDataDir(dataDir), 'app-state.json');
    const appState = JSON.parse(await readFile(appStateFile, 'utf-8'));
    expect(appState.projectId).toBe(id);
    await writeFile(appStateFile, JSON.stringify({ ...appState, projectName: 'stale name.json' }));

    const second = await startTestServer({ dataDir });
    onTestFinished(() => second.stop());
    const after = await listProjects(second);
    expect(after.loadedProjectId).toBe(id);
    expect(after.files).toEqual([expect.objectContaining({ id, name: 'renamed', title: 'Edited after rename' })]);
  });

  test('the list shows the edits of the loaded project, and of a project once it is unloaded', async () => {
    const { server } = await startWithDataDir();
    const [original] = (await listProjects(server)).files;

    await setTitle(server, 'Edited in session');
    const loaded = (await listProjects(server)).files.find((file) => file.id === original.id);
    expect(loaded?.title).toBe('Edited in session');

    const quick = await server.send('POST', '/data/db/quick', { project: { title: 'Other' } });
    expect(quick.status).toBe(200);
    const unloaded = (await listProjects(server)).files.find((file) => file.id === original.id);
    expect(unloaded).toMatchObject({ title: 'Edited in session' });
    expect(unloaded!.revision).toBeGreaterThan(original.revision);
  });

  test('the list has the projects added to the folder outside the app, whatever id their file holds, and counts what it skips', async () => {
    const { server, projectsDir } = await startWithDataDir();
    const [demo] = (await listProjects(server)).files;
    const copy = await readFile(join(projectsDir, demo.id, 'project.json'), 'utf-8');
    // a folder copied in a file manager holds the id of the original, the folder names the project
    const copied = makeProjectId();
    await mkdir(join(projectsDir, copied));
    await writeFile(join(projectsDir, copied, 'project.json'), copy);
    await writeFile(join(projectsDir, copied, 'name.txt'), 'demo project copy');
    // a file left by an alpha build is not a project
    await writeFile(join(projectsDir, 'alpha.json'), copy);

    const list = await listProjects(server);

    expect(list.files.map((file) => file.name).sort()).toEqual(['demo project', 'demo project copy']);
    expect(list.files.find((file) => file.name === 'demo project copy')?.id).toBe(copied);
    expect(list.skipped).toBe(1);
    expect(await readFile(join(projectsDir, 'alpha.json'), 'utf-8')).toBe(copy);
  });

  test('an app state with a project name and no id resumes nothing, and the demo starts', async () => {
    const { server, dataDir } = await startWithDataDir();
    await server.stop();
    const appStateFile = join(appDataDir(dataDir), 'app-state.json');
    const { projectId: _, ...nameOnly } = JSON.parse(await readFile(appStateFile, 'utf-8'));
    await writeFile(appStateFile, JSON.stringify({ ...nameOnly, projectName: 'demo project.json' }));

    const second = await startTestServer({ dataDir });
    onTestFinished(() => second.stop());

    expect(await editorWelcome(second)).toMatchObject({ reason: 'first-run' });
  });
});
