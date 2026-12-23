import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { type ProjectRef } from 'ontime-types';

import { hashPassword } from '../utils/hash.js';
import { type TestServer, appDataDir, createDataDir, loadedProject, startTestServer } from './testServer.js';

async function startWithDataDir() {
  const dataDir = await createDataDir();
  const server = await startTestServer({ dataDir });
  onTestFinished(() => server.stop());
  return { server, projectsDir: join(appDataDir(dataDir), 'projects') };
}

function sendProject(server: TestServer, path: string, content: BlobPart, name: string, headers?: HeadersInit) {
  const body = new FormData();
  body.append('project', new Blob([content]), name);
  return server.request(path, { method: 'POST', body, headers });
}

// each start loads the full server module graph, which takes a few seconds on slower machines
describe('moving a project between servers', { timeout: 20_000 }, () => {
  test('a project exported from one server is the same project on another, with everything it owns', async () => {
    const [from, to] = [await startWithDataDir(), await startWithDataDir()];
    const { id } = await loadedProject(from.server);
    await from.server.send('PUT', `/data/projects/${id}/rename`, { name: 'Gala: night 1' });
    const folder = join(from.projectsDir, id);
    await mkdir(join(folder, 'assets'), { recursive: true });
    await writeFile(join(folder, 'assets', 'logo.png'), 'logo');
    await writeFile(join(folder, 'override.css'), ':root {}');
    await writeFile(join(folder, 'translations.json'), '{}');
    // the edit is still waiting for the delayed save when the export starts
    await from.server.send('PATCH', '/data/projects/current', { project: { title: 'Edited just now' } });

    const exported = await from.server.get(`/data/projects/${id}/export`);
    expect(exported.status).toBe(200);
    expect(exported.headers.get('content-type')).toBe('application/zip');
    expect(exported.headers.get('content-disposition')).toContain('Gala- night 1.ontime');
    const imported = await sendProject(
      to.server,
      '/data/projects/import',
      await exported.arrayBuffer(),
      'download (3).ontime',
    );

    expect(imported.status).toBe(201);
    expect(await imported.json()).toEqual({ id, name: 'Gala: night 1' } satisfies ProjectRef);
    expect(await loadedProject(to.server)).toEqual({ id, name: 'Gala: night 1' });
    expect((await (await to.server.get('/data/project-data')).json()).title).toBe('Edited just now');
    // loading orders the entries of a rundown as they play, the data is the same
    const readData = async (projects: string) =>
      JSON.parse(await readFile(join(projects, id, 'project.json'), 'utf-8'));
    expect(await readData(to.projectsDir)).toEqual(await readData(from.projectsDir));
    for (const path of ['name.txt', 'assets/logo.png', 'override.css', 'translations.json', 'views/demo/index.html']) {
      expect(await readFile(join(to.projectsDir, id, path), 'utf-8'), path).toBe(
        await readFile(join(folder, path), 'utf-8'),
      );
    }
    expect(existsSync(join(to.projectsDir, id, 'backups'))).toBe(false);
  });

  test('GET /data/projects/current/export is the export of the loaded project', async () => {
    const { server } = await startWithDataDir();
    const { name } = await loadedProject(server);

    const response = await server.get('/data/projects/current/export');

    expect(response.status).toBe(200);
    expect(response.headers.get('content-disposition')).toContain(`${name}.ontime`);
  });

  test('a file of the wrong kind is refused with 422, and says what to do', async () => {
    const { server } = await startWithDataDir();
    const before = await loadedProject(server);
    const archive = await (await server.get('/data/projects/current/export')).arrayBuffer();
    const file = await (await server.get('/data/projects/current')).text();

    const asArchive = await sendProject(server, '/data/projects/import', file, 'show.json');
    expect(asArchive.status).toBe(422);
    expect((await asArchive.json()).message).toContain('not an exported Ontime project');
    const asFile = await sendProject(server, '/data/projects/from-json', archive, 'show.ontime');
    expect(asFile.status).toBe(422);
    expect((await asFile.json()).message).toContain('not an Ontime project');

    expect(await loadedProject(server)).toEqual(before);
  });

  test.each(['/data/projects/import', '/data/projects/from-json'])(
    '%s refuses an upload it cannot read with 422',
    async (path) => {
      const { server } = await startWithDataDir();
      const wrongField = new FormData();
      wrongField.append('file', new Blob(['{}']), 'show.json');
      const cutShort = '--x\r\nContent-Disposition: form-data; name="project"; filename="show.json"\r\n\r\n{';

      expect((await server.request(path, { method: 'POST', body: wrongField })).status).toBe(422);
      const headers = { 'Content-Type': 'multipart/form-data; boundary=x' };
      expect((await server.request(path, { method: 'POST', headers, body: cutShort })).status).toBe(422);
    },
  );

  test('a project which is too large is refused with 413, on the way in and on the way out', async () => {
    const { server, projectsDir } = await startWithDataDir();
    const { id } = await loadedProject(server);
    const large = Buffer.alloc(12_000_000, 'a');

    const imported = await sendProject(server, '/data/projects/import', large, 'large.ontime');
    expect(imported.status).toBe(413);
    expect((await imported.json()).message).toBe('A project can be up to 10MB, with its logo, CSS and custom views');
    expect((await sendProject(server, '/data/projects/from-json', large, 'large.json')).status).toBe(413);

    await mkdir(join(projectsDir, id, 'assets'), { recursive: true });
    await writeFile(join(projectsDir, id, 'assets', 'large.png'), large);
    const exported = await server.get(`/data/projects/${id}/export`);
    expect(exported.status).toBe(413);
    expect(exported.headers.get('content-disposition')).toBeNull();
  });

  test('what would make a project too large to export is refused with 413, and the project still exports', async () => {
    const { server, projectsDir } = await startWithDataDir();
    const { id } = await loadedProject(server);
    const upload = (path: string, field: string, content: string, name: string, type: string) => {
      const body = new FormData();
      body.append(field, new Blob([content], { type }), name);
      return server.request(path, { method: 'POST', body });
    };
    const uploadView = (slug: string) => {
      const page = '<!doctype html>'.padEnd(3_500_000);
      return upload(`/data/custom-views/${slug}/upload`, 'indexHtml', page, 'index.html', 'text/html');
    };
    expect((await uploadView('one')).status).toBe(201);
    expect((await uploadView('two')).status).toBe(201);

    const refused = await uploadView('three');
    expect(refused.status).toBe(413);
    expect((await refused.json()).message).toBe('A project can be up to 10MB, with its logo, CSS and custom views');
    const logo = 'a'.repeat(2_990_000);
    expect((await upload('/data/project-data/upload', 'image', logo, 'logo.png', 'image/png')).status).toBe(413);
    await writeFile(join(projectsDir, id, 'views', 'two', 'photo.jpg'), 'a'.repeat(2_500_000));
    const css = 'a'.repeat(900_000);
    expect((await server.send('POST', '/data/assets/css', { css, enabled: true })).status).toBe(413);

    expect(existsSync(join(projectsDir, id, 'views', 'three'))).toBe(false);
    expect(existsSync(join(projectsDir, id, 'override.css'))).toBe(false);
    expect((await server.get('/data/projects/current/export')).status).toBe(200);
  });

  test('a read token can export a project, and cannot import one', async () => {
    process.env.SESSION_PASSWORD = 'write secret';
    process.env.SESSION_READ_PASSWORD = 'read secret';
    onTestFinished(() => {
      delete process.env.SESSION_PASSWORD;
      delete process.env.SESSION_READ_PASSWORD;
    });
    const { server } = await startWithDataDir();
    const authorise = (secret: string) => ({ Authorization: `Bearer ${hashPassword(secret)}` });

    const exported = await server.request('/data/projects/current/export', { headers: authorise('read secret') });
    expect(exported.status).toBe(200);
    const archive = await exported.arrayBuffer();
    const importWith = (headers?: HeadersInit) =>
      sendProject(server, '/data/projects/import', archive, 'x.ontime', headers);

    expect((await importWith(authorise('read secret'))).status).toBe(403);
    expect((await importWith()).status).toBe(401);
    expect((await server.get('/data/projects/current/export')).status).toBe(401);
    expect((await importWith(authorise('write secret'))).status).toBe(201);
  });
});
