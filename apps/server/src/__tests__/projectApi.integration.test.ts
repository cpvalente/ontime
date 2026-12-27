import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { type DatabaseModel, type ProjectListResponse, type ProjectRef, RefetchKey } from 'ontime-types';

import { makeNewProject, makeProjectId } from '../models/dataModel.js';
import { type TestServer, appDataDir, createDataDir, loadedProject, startTestServer } from './testServer.js';

async function startWithDataDir() {
  const dataDir = await createDataDir();
  const server = await startTestServer({ dataDir });
  onTestFinished(() => server.stop());
  return { server, dataDir, projectsDir: join(appDataDir(dataDir), 'projects') };
}

const list = async (server: TestServer): Promise<ProjectListResponse> => (await server.get('/data/projects')).json();

/** collects what the server tells a connected client to refetch */
async function connectClient(server: TestServer) {
  const received: RefetchKey[] = [];
  const socket = new WebSocket(server.socketUrl);
  socket.addEventListener('message', (event) => {
    const { tag, payload } = JSON.parse(String(event.data));
    if (tag === 'refetch') received.push(payload.target);
  });
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  onTestFinished(() => socket.close());

  return {
    async expectRefetch(write: () => Promise<Response>, expected: RefetchKey) {
      received.length = 0;
      const response = await write();
      expect(response.ok, await response.clone().text()).toBe(true);
      await vi.waitFor(() => expect(received).toContain(expected));
    },
  };
}

// each start loads the full server module graph, which takes a few seconds on slower machines
describe('project api', { timeout: 20_000 }, () => {
  test('routes which create or load a project answer with its id and name', async () => {
    const { server } = await startWithDataDir();

    const created = await server.send('POST', '/data/projects', { name: 'made', title: 'Made' });
    expect(created.status).toBe(200);
    const made: ProjectRef = await created.json();
    expect(made).toEqual({ id: (await loadedProject(server)).id, name: 'made' });

    const quick: ProjectRef = await (
      await server.send('POST', '/data/projects/quick', { project: { title: 'Quick' } })
    ).json();
    expect(quick).toEqual({ id: (await loadedProject(server)).id, name: 'Quick' });

    const duplicate = await server.send('POST', `/data/projects/${made.id}/duplicate`, { name: 'made copy' });
    expect(duplicate.status).toBe(201);
    const copy: ProjectRef = await duplicate.json();
    expect(copy.name).toBe('made copy');
    expect(copy.id).not.toBe(made.id);
    expect((await list(server)).files.map((file) => file.id)).toContain(copy.id);

    const loaded: ProjectRef = await (await server.send('POST', `/data/projects/${made.id}/load`)).json();
    expect(loaded).toEqual(made);

    const demo: ProjectRef = await (await server.send('POST', '/data/projects/demo')).json();
    expect(demo).toEqual({ id: (await loadedProject(server)).id, name: expect.stringContaining('demo project') });

    const body = new FormData();
    body.append('project', new Blob([JSON.stringify(makeNewProject())], { type: 'application/json' }), 'sent.json');
    const upload = await server.request('/data/projects/from-json', { method: 'POST', body });
    expect(upload.status).toBe(201);
    expect(await upload.json()).toEqual({ id: (await loadedProject(server)).id, name: 'sent', leftOut: [] });
  });

  test('a quick project names its first rundown, and keeps the default name without one', async () => {
    const { server } = await startWithDataDir();
    const rundownTitles = async () => {
      const { rundowns }: DatabaseModel = await (await server.request('/data/projects/current')).json();
      return Object.values(rundowns).map(({ title }) => title);
    };

    await server.send('POST', '/data/projects/quick', {
      project: { title: 'Summit' },
      rundown: { title: ' Main stage ' },
    });
    expect(await rundownTitles()).toEqual(['Main stage']);

    await server.send('POST', '/data/projects/quick', { project: { title: 'Gala' }, rundown: { title: '' } });
    expect(await rundownTitles()).toEqual(['Default']);
  });

  test('an upload named with stray spaces, while that name is taken, gets a unique clean name', async () => {
    const { server } = await startWithDataDir();
    await server.send('POST', '/data/projects', { name: 'show' });

    const body = new FormData();
    body.append('project', new Blob([JSON.stringify(makeNewProject())], { type: 'application/json' }), ' show .json');
    const upload = await server.request('/data/projects/from-json', { method: 'POST', body });

    expect(upload.status).toBe(201);
    expect((await upload.json()).name).toBe('show (1)');
  });

  test('an upload whose id matches a folder the scan could not read gets a new id, and that folder is left as it is', async () => {
    const { server, projectsDir } = await startWithDataDir();
    const id = makeProjectId();
    await mkdir(join(projectsDir, id));
    await writeFile(join(projectsDir, id, 'project.json'), '{ not json');
    await list(server);

    const body = new FormData();
    const data = { ...makeNewProject(), projectId: id };
    body.append('project', new Blob([JSON.stringify(data)], { type: 'application/json' }), 'clash.json');
    const upload = await server.request('/data/projects/from-json', { method: 'POST', body });

    expect(upload.status).toBe(201);
    expect((await upload.json()).id).not.toBe(id);
    expect(await readFile(join(projectsDir, id, 'project.json'), 'utf-8')).toBe('{ not json');
  });

  test('clients are told the project list changed after create, quick, upload, duplicate, rename and delete', async () => {
    const { server } = await startWithDataDir();
    const client = await connectClient(server);
    const other: ProjectRef = await (await server.send('POST', '/data/projects', { name: 'other' })).json();
    await server.send('POST', '/data/projects', { name: 'loaded' });

    await client.expectRefetch(() => server.send('POST', '/data/projects', { name: 'again' }), RefetchKey.ProjectList);
    await client.expectRefetch(
      () => server.send('POST', '/data/projects/quick', { project: { title: 'Quick' } }),
      RefetchKey.ProjectList,
    );
    await client.expectRefetch(() => {
      const body = new FormData();
      body.append('project', new Blob([JSON.stringify(makeNewProject())], { type: 'application/json' }), 'up.json');
      return server.request('/data/projects/from-json', { method: 'POST', body });
    }, RefetchKey.ProjectList);
    await client.expectRefetch(
      () => server.send('POST', `/data/projects/${other.id}/duplicate`, { name: 'other copy' }),
      RefetchKey.ProjectList,
    );
    await client.expectRefetch(
      () => server.send('PUT', `/data/projects/${other.id}/rename`, { name: 'other renamed' }),
      RefetchKey.ProjectList,
    );
    await client.expectRefetch(() => server.send('DELETE', `/data/projects/${other.id}`), RefetchKey.ProjectList);
  });

  test('errors say what happened to the project and keep ids out of the message', async () => {
    const { server } = await startWithDataDir();
    const first: ProjectRef = await (await server.send('POST', '/data/projects', { name: 'first' })).json();
    await server.send('POST', '/data/projects', { name: 'second' });

    const missing = await server.send('POST', `/data/projects/${makeProjectId()}/load`);
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ message: 'This project is no longer in the projects folder' });

    const taken = await server.send('POST', `/data/projects/${first.id}/duplicate`, { name: 'second' });
    expect(taken.status).toBe(409);
    expect(await taken.json()).toEqual({ message: 'A project named "second" already exists' });
    const renameTaken = await server.send('PUT', `/data/projects/${first.id}/rename`, { name: 'Second' });
    expect(renameTaken.status).toBe(409);
    expect(await renameTaken.json()).toEqual({ message: 'A project named "Second" already exists' });
  });

  test('the loaded project can be renamed to the same name in another case', async () => {
    const { server, projectsDir } = await startWithDataDir();
    const created: ProjectRef = await (await server.send('POST', '/data/projects', { name: 'show' })).json();

    const response = await server.send('PUT', `/data/projects/${created.id}/rename`, { name: 'Show' });

    expect(response.status).toBe(201);
    expect(await readFile(join(projectsDir, created.id, 'name.txt'), 'utf-8')).toBe('Show');
    expect(await loadedProject(server)).toEqual({ id: created.id, name: 'Show' });
  });

  test('a rename writes only the name file, and the project file keeps its bytes and the edits of the loaded project', async () => {
    const { server, projectsDir } = await startWithDataDir();
    const created: ProjectRef = await (await server.send('POST', '/data/projects', { name: 'show' })).json();
    const file = join(projectsDir, created.id, 'project.json');
    const before = await readFile(file);
    // the edit waits in memory for the delayed save
    await server.send('POST', '/data/project-data', { title: 'Edited before rename' });

    const response = await server.send('PUT', `/data/projects/${created.id}/rename`, { name: 'renamed' });

    expect(response.status).toBe(201);
    expect((await readFile(file)).equals(before)).toBe(true);
    expect(await readFile(join(projectsDir, created.id, 'name.txt'), 'utf-8')).toBe('renamed');
    // the edit is kept, saved to the same file
    const read = await server.get('/data/projects/current');
    expect((await read.json()).project.title).toBe('Edited before rename');
    expect(JSON.parse(await readFile(file, 'utf-8')).project.title).toBe('Edited before rename');
    expect((await readdir(join(projectsDir, created.id))).sort()).toEqual(['name.txt', 'project.json']);
  });

  test('names are unique whatever the case: a taken name gets a number, and a taken name sent exactly is 409', async () => {
    const { server } = await startWithDataDir();
    const first: ProjectRef = await (await server.send('POST', '/data/projects', { name: 'show' })).json();

    const numbered: ProjectRef = await (await server.send('POST', '/data/projects', { name: 'SHOW' })).json();
    expect(numbered.name).toBe('SHOW (1)');

    const refused = await server.send('POST', `/data/projects/${first.id}/duplicate`, { name: 'Show' });
    expect(refused.status).toBe(409);
    expect((await list(server)).files.map((entry) => entry.name)).toEqual(expect.arrayContaining(['SHOW (1)', 'show']));
  });

  test('a name which is empty or too long is refused', async () => {
    const { server } = await startWithDataDir();
    const created: ProjectRef = await (await server.send('POST', '/data/projects', { name: 'show' })).json();

    expect((await server.send('PUT', `/data/projects/${created.id}/rename`, { name: '   ' })).status).toBe(422);
    expect((await server.send('PUT', `/data/projects/${created.id}/rename`, { name: 'x'.repeat(101) })).status).toBe(
      422,
    );
    expect((await server.send('PUT', `/data/projects/${created.id}/rename`, { filename: 'old.json' })).status).toBe(
      422,
    );
  });

  test('a partial merge never changes the logo of the loaded project', async () => {
    const { server } = await startWithDataDir();
    const body = new FormData();
    body.append('image', new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }), 'logo.png');
    const { logoFilename } = await (await server.request('/data/project-data/upload', { method: 'POST', body })).json();
    expect((await server.send('POST', '/data/project-data', { logo: logoFilename })).status).toBe(200);

    const merged = await server.send('PATCH', '/data/projects/current', {
      project: { title: 'Merged', logo: 'from-another-project.png' },
    });

    expect(merged.status).toBe(200);
    const { project } = await merged.json();
    expect(project).toMatchObject({ title: 'Merged', logo: logoFilename });
  });

  test('a patch cannot change the version a project was written by', async () => {
    const { server } = await startWithDataDir();
    const created: ProjectRef = await (await server.send('POST', '/data/projects', { name: 'show' })).json();

    await server.send('PATCH', '/data/projects/current', { settings: { version: '99.0.0' } });

    expect((await server.send('POST', `/data/projects/${created.id}/load`)).status).toBe(201);
  });
});
