import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { DatabaseModel, ProjectListResponse } from 'ontime-types';

import { makeProjectId } from '../models/dataModel.js';
import { hashPassword } from '../utils/hash.js';
import { type TestServer, appDataDir, createDataDir, loadedProject, startTestServer } from './testServer.js';

async function startWithDataDir() {
  const dataDir = await createDataDir();
  const server = await startTestServer({ dataDir });
  onTestFinished(() => server.stop());
  return { server, dataDir, projectsDir: join(appDataDir(dataDir), 'projects') };
}

async function listProjects(server: TestServer): Promise<ProjectListResponse> {
  return (await server.get('/data/projects')).json();
}

/** the demo project, which is loaded, and another project, which is not */
async function withTwoProjects() {
  const started = await startWithDataDir();
  const { server } = started;
  const { id: demoId } = await loadedProject(server);
  expect((await server.send('POST', '/data/projects/quick', { project: { title: 'Other' } })).status).toBe(200);
  const { id: otherId } = await loadedProject(server);
  // the other project is loaded, the demo is not
  return { ...started, demoId, otherId };
}

async function writeAssets(projectsDir: string, id: string) {
  const assets = join(projectsDir, id, 'assets');
  await mkdir(assets, { recursive: true });
  await writeFile(join(assets, 'image.png'), 'image');
  return assets;
}

const unknownId = () => makeProjectId();

// each start loads the full server module graph, which takes a few seconds on slower machines
describe('project routes by id', { timeout: 15_000 }, () => {
  test('GET /data/projects/:id reads a project without loading it', async () => {
    const { server, demoId, otherId } = await withTwoProjects();

    const response = await server.get(`/data/projects/${demoId}`);

    expect(response.status).toBe(200);
    const data: DatabaseModel = await response.json();
    expect(data.projectId).toBe(demoId);
    expect((await loadedProject(server)).id).toBe(otherId);
  });

  test('GET /data/projects/current reads the loaded project', async () => {
    const { server, otherId } = await withTwoProjects();

    const response = await server.get('/data/projects/current');

    expect(response.status).toBe(200);
    const data: DatabaseModel = await response.json();
    expect(data.projectId).toBe(otherId);
    const [rundown] = Object.values(data.rundowns);
    for (const entry of Object.values(rundown.entries)) expect(entry).not.toHaveProperty('gap');
  });

  test('GET /data/projects/:id/export names the file after the project, without what a file name cannot hold', async () => {
    const { server, otherId } = await withTwoProjects();
    await server.send('PUT', `/data/projects/${otherId}/rename`, { name: 'Gala: 2025 / "final"' });

    const response = await server.get(`/data/projects/${otherId}/export`);

    expect(response.headers.get('content-disposition')).toContain('filename="Gala- 2025 - -final-.ontime"');
  });

  test('POST /data/projects/:id/load loads a project', async () => {
    const { server, demoId } = await withTwoProjects();

    const response = await server.send('POST', `/data/projects/${demoId}/load`);

    expect(response.status).toBe(201);
    expect((await listProjects(server)).loadedProjectId).toBe(demoId);
  });

  test('POST /data/projects/:id/duplicate makes a project with its own id, revision 0 and a copy of everything in the folder', async () => {
    const { server, projectsDir, demoId, otherId } = await withTwoProjects();
    await writeAssets(projectsDir, demoId);
    await writeFile(join(projectsDir, demoId, 'override.css'), 'css');
    await writeFile(join(projectsDir, demoId, 'translations.json'), '{}');

    const response = await server.send('POST', `/data/projects/${demoId}/duplicate`, { name: 'copy' });

    expect(response.status).toBe(201);
    const { files, loadedProjectId } = await listProjects(server);
    const copy = files.find((file) => file.name === 'copy');
    expect(copy).toMatchObject({ revision: 0 });
    expect([demoId, otherId]).not.toContain(copy!.id);
    for (const path of ['assets/image.png', 'override.css', 'translations.json', 'views/demo/index.html']) {
      expect(await readFile(join(projectsDir, copy!.id, path), 'utf-8')).toBe(
        await readFile(join(projectsDir, demoId, path), 'utf-8'),
      );
    }
    // the original keeps its folder, and the loaded project does not change
    expect(existsSync(join(projectsDir, demoId, 'assets', 'image.png'))).toBe(true);
    expect(loadedProjectId).toBe(otherId);
  });

  test('PUT /data/projects/:id/rename renames a project, and the id stays', async () => {
    const { server, projectsDir, demoId } = await withTwoProjects();

    const response = await server.send('PUT', `/data/projects/${demoId}/rename`, { name: 'renamed' });

    expect(response.status).toBe(201);
    const { files } = await listProjects(server);
    expect(files.find((file) => file.id === demoId)?.name).toBe('renamed');
    expect(await readFile(join(projectsDir, demoId, 'name.txt'), 'utf-8')).toBe('renamed');
  });

  test('DELETE /data/projects/:id leaves nothing of the project', async () => {
    const { server, projectsDir, demoId, otherId } = await withTwoProjects();
    await writeAssets(projectsDir, demoId);

    const response = await server.send('DELETE', `/data/projects/${demoId}`);

    expect(response.status).toBe(200);
    expect((await listProjects(server)).files.map((file) => file.id)).toEqual([otherId]);
    expect(existsSync(join(projectsDir, demoId))).toBe(false);
    expect((await readdir(projectsDir)).filter((name) => name.startsWith(demoId))).toEqual([]);
  });

  test('GET /data/projects lists the projects by id', async () => {
    const { server, demoId, otherId } = await withTwoProjects();

    const response = await server.get('/data/projects');

    expect(response.status).toBe(200);
    const { files, loadedProjectId } = await listProjects(server);
    expect(loadedProjectId).toBe(otherId);
    expect(files.find((file) => file.id === demoId)).toEqual({
      id: demoId,
      name: 'demo project',
      title: expect.any(String),
      revision: expect.any(Number),
      updatedAt: expect.any(String),
    });
  });

  test.each([
    ['GET', (id: string) => `/data/projects/${id}`],
    ['GET', (id: string) => `/data/projects/${id}/export`],
    ['POST', (id: string) => `/data/projects/${id}/load`],
    ['POST', (id: string) => `/data/projects/${id}/duplicate`, { name: 'copy' }],
    ['PUT', (id: string) => `/data/projects/${id}/rename`, { name: 'renamed' }],
    ['DELETE', (id: string) => `/data/projects/${id}`],
  ] as const)('%s %s of a project which does not exist is 404', async (method, path, body) => {
    const { server } = await startWithDataDir();

    const response =
      method === 'GET' ? await server.get(path(unknownId())) : await server.send(method, path(unknownId()), body);

    expect(response.status).toBe(404);
  });

  test('POST /data/projects/:id/load of a project which does not exist is 404', async () => {
    const { server } = await startWithDataDir();
    const before = await loadedProject(server);

    const response = await server.send('POST', `/data/projects/${unknownId()}/load`);

    expect(response.status).toBe(404);
    expect(await loadedProject(server)).toEqual(before);
  });

  test('a project whose file is gone is 404, and not listed', async () => {
    const { server, projectsDir, demoId } = await withTwoProjects();
    await rm(join(projectsDir, demoId, 'project.json'));

    expect((await server.get(`/data/projects/${demoId}`)).status).toBe(404);

    expect((await listProjects(server)).files.map((file) => file.id)).not.toContain(demoId);
  });

  test.each([
    ['is not JSON', '{ not json'],
    ['is not an object', '[1]'],
    ['is not an Ontime project', '{}'],
  ])('a project whose file %s is listed, answers 422 to a load and can be deleted', async (_case, content) => {
    const { server, projectsDir, demoId, otherId } = await withTwoProjects();
    await writeFile(join(projectsDir, demoId, 'project.json'), content);

    expect((await listProjects(server)).files).toContainEqual(
      expect.objectContaining({ id: demoId, name: 'demo project' }),
    );
    const load = await server.send('POST', `/data/projects/${demoId}/load`);
    expect(load.status).toBe(422);
    expect((await load.json()).message).toBe('This file is not an Ontime project, or it is damaged');
    expect((await listProjects(server)).loadedProjectId).toBe(otherId);
    expect((await server.send('DELETE', `/data/projects/${demoId}`)).status).toBe(200);
  });

  test('an id which is not a project id is refused with 422', async () => {
    const { server } = await startWithDataDir();

    expect((await server.get('/data/projects/demo%20project.json')).status).toBe(422);
    expect((await server.get('/data/projects/demo%20project.json/export')).status).toBe(422);
    expect((await server.send('DELETE', '/data/projects/demo%20project.json')).status).toBe(422);
    expect((await server.send('PUT', '/data/projects/demo%20project.json/rename', { name: 'x' })).status).toBe(422);
    expect((await server.send('POST', '/data/projects/demo%20project.json/duplicate', { name: 'x' })).status).toBe(422);
    expect((await server.send('POST', '/data/projects/demo%20project.json/load')).status).toBe(422);
  });

  test('a project which is loaded cannot be deleted, 409', async () => {
    const { server, projectsDir, otherId } = await withTwoProjects();

    const response = await server.send('DELETE', `/data/projects/${otherId}`);

    expect(response.status).toBe(409);
    expect((await listProjects(server)).files.map((file) => file.id)).toContain(otherId);
    expect(existsSync(join(projectsDir, otherId, 'project.json'))).toBe(true);
  });

  test('renaming or duplicating to the name of a project is 409, and changes nothing', async () => {
    const { server, demoId, otherId } = await withTwoProjects();
    const before = await listProjects(server);

    expect((await server.send('PUT', `/data/projects/${demoId}/rename`, { name: 'Other' })).status).toBe(409);
    expect((await server.send('POST', `/data/projects/${demoId}/duplicate`, { name: 'Other' })).status).toBe(409);
    // the loaded project is renamed through the same rule
    expect((await server.send('PUT', `/data/projects/${otherId}/rename`, { name: 'demo project' })).status).toBe(409);

    expect((await listProjects(server)).files).toEqual(before.files);
  });
});

describe('project routes access', { timeout: 15_000 }, () => {
  const writeToken = hashPassword('write secret');
  const readToken = hashPassword('read secret');

  async function startWithPasswords() {
    process.env.SESSION_PASSWORD = 'write secret';
    process.env.SESSION_READ_PASSWORD = 'read secret';
    try {
      const dataDir = await createDataDir();
      const server = await startTestServer({ dataDir });
      onTestFinished(() => server.stop());
      return server;
    } finally {
      delete process.env.SESSION_PASSWORD;
      delete process.env.SESSION_READ_PASSWORD;
    }
  }

  const call = (server: TestServer, token: string | null, method: string, path: string, body?: unknown) =>
    server.request(path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  /** two projects, the id is that of the one which is not loaded, listed with the write token */
  async function twoProjectIds(server: TestServer) {
    await call(server, writeToken, 'POST', '/data/projects/quick', { project: { title: 'Other' } });
    const { files, loadedProjectId } = await (await call(server, writeToken, 'GET', '/data/projects')).json();
    return {
      loadedId: loadedProjectId as string,
      id: files.find((file: { id: string }) => file.id !== loadedProjectId).id as string,
    };
  }

  test('a read token lists, reads and downloads every project, and gets 403 from what changes one', async () => {
    const server = await startWithPasswords();
    const { id } = await twoProjectIds(server);

    expect((await call(server, readToken, 'GET', '/data/projects/current')).status).toBe(200);
    expect((await call(server, readToken, 'GET', '/data/projects')).status).toBe(200);
    expect((await call(server, readToken, 'GET', `/data/projects/${id}`)).status).toBe(200);
    expect((await call(server, readToken, 'GET', `/data/projects/${id}/export`)).status).toBe(200);

    expect((await call(server, readToken, 'POST', `/data/projects/${id}/load`)).status).toBe(403);
    expect((await call(server, readToken, 'POST', `/data/projects/${id}/duplicate`, { name: 'copy' })).status).toBe(
      403,
    );
    expect((await call(server, readToken, 'PUT', `/data/projects/${id}/rename`, { name: 'renamed' })).status).toBe(403);
    expect((await call(server, readToken, 'DELETE', `/data/projects/${id}`)).status).toBe(403);
  });

  test('without a token every route by id is 401', async () => {
    const server = await startWithPasswords();
    const { id } = await twoProjectIds(server);

    expect((await call(server, null, 'GET', `/data/projects/${id}`)).status).toBe(401);
    expect((await call(server, null, 'GET', `/data/projects/${id}/export`)).status).toBe(401);
    expect((await call(server, null, 'DELETE', `/data/projects/${id}`)).status).toBe(401);
  });
});
