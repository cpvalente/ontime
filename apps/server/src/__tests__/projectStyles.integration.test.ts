import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { RefetchKey, langEn } from 'ontime-types';

import { defaultCss } from '../bundle/bundledCss.js';
import { defaultTranslation } from '../bundle/bundledTranslations.js';
import { hashPassword } from '../utils/hash.js';
import { type TestServer, appDataDir, createDataDir, loadedProject, startTestServer } from './testServer.js';

async function startWithDataDir() {
  const dataDir = await createDataDir();
  const server = await startTestServer({ dataDir });
  onTestFinished(() => server.stop());
  return { server, projectsDir: join(appDataDir(dataDir), 'projects') };
}

const customTranslation = { ...langEn, 'common.now': 'Go' };

const postCss = (server: TestServer, css: string) => server.send('POST', '/data/assets/css', { css, enabled: false });
const postTranslation = (server: TestServer, translation: object) =>
  server.send('POST', '/data/assets/translations', { translation });
const getText = async (server: TestServer, path: string) => (await server.get(path)).text();

/** collects the refetch messages the server sends to a connected client */
async function connectClient(server: TestServer) {
  const received: { target: RefetchKey }[] = [];
  const socket = new WebSocket(server.socketUrl);
  socket.addEventListener('message', (event) => {
    const { tag, payload } = JSON.parse(String(event.data));
    if (tag === 'refetch') received.push(payload);
  });
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  onTestFinished(() => socket.close());
  return received;
}

// each start loads the full server module graph, which takes a few seconds on slower machines
describe('project styles and translations', { timeout: 20_000 }, () => {
  describe('css override', () => {
    test('a project without a file gets the bundled default, and reading does not write it', async () => {
      const { server, projectsDir } = await startWithDataDir();
      const { id } = await loadedProject(server);

      expect(await getText(server, '/data/assets/css')).toBe(defaultCss);
      expect(existsSync(join(projectsDir, id, 'override.css'))).toBe(false);
    });

    test('a save is stored in the folder of the loaded project and read back', async () => {
      const { server, projectsDir } = await startWithDataDir();
      const { id } = await loadedProject(server);
      expect((await server.send('POST', '/data/projects/quick', { project: { title: 'Other' } })).status).toBe(200);
      const { id: otherId } = await loadedProject(server);
      expect(existsSync(join(projectsDir, otherId, 'override.css'))).toBe(false);

      expect((await postCss(server, 'body { color: red; }')).status).toBe(204);

      expect(await readFile(join(projectsDir, otherId, 'override.css'), 'utf-8')).toBe('body { color: red; }');
      expect(await getText(server, '/data/assets/css')).toBe('body { color: red; }');
      expect(existsSync(join(projectsDir, id, 'override.css'))).toBe(false);
    });

    test('after loading another project the same route answers with that project’s css', async () => {
      const { server } = await startWithDataDir();
      const { id: demoId } = await loadedProject(server);
      await postCss(server, 'body { color: red; }');

      expect((await server.send('POST', '/data/projects/quick', { project: { title: 'Other' } })).status).toBe(200);
      expect(await getText(server, '/data/assets/css')).toBe(defaultCss);
      await postCss(server, 'body { color: blue; }');

      expect((await server.send('POST', `/data/projects/${demoId}/load`)).status).toBe(201);
      expect(await getText(server, '/data/assets/css')).toBe('body { color: red; }');
    });

    test('restore writes the default into the project and keeps the others', async () => {
      const { server, projectsDir } = await startWithDataDir();
      const { id: demoId } = await loadedProject(server);
      await postCss(server, 'body { color: red; }');
      expect((await server.send('POST', '/data/projects/quick', { project: { title: 'Other' } })).status).toBe(200);
      const { id: otherId } = await loadedProject(server);
      await postCss(server, 'body { color: blue; }');

      const response = await server.send('POST', '/data/assets/css/restore');

      expect(response.status).toBe(200);
      expect(await response.text()).toBe(defaultCss);
      expect(await readFile(join(projectsDir, otherId, 'override.css'), 'utf-8')).toBe(defaultCss);
      expect(await readFile(join(projectsDir, demoId, 'override.css'), 'utf-8')).toBe('body { color: red; }');
    });
  });

  describe('translations', () => {
    test('a project without a file gets the bundled default, and reading does not write it', async () => {
      const { server, projectsDir } = await startWithDataDir();
      const { id } = await loadedProject(server);

      const response = await server.get('/data/assets/translations');

      expect(response.headers.get('content-type')).toMatch(/json/);
      expect(await response.json()).toEqual(JSON.parse(defaultTranslation));
      expect(existsSync(join(projectsDir, id, 'translations.json'))).toBe(false);
    });

    test('a save is stored in the folder of the loaded project and read back', async () => {
      const { server, projectsDir } = await startWithDataDir();
      expect((await server.send('POST', '/data/projects/quick', { project: { title: 'Other' } })).status).toBe(200);
      const { id } = await loadedProject(server);

      expect((await postTranslation(server, customTranslation)).status).toBe(204);

      expect(JSON.parse(await readFile(join(projectsDir, id, 'translations.json'), 'utf-8'))).toEqual(
        customTranslation,
      );
      expect(await (await server.get('/data/assets/translations')).json()).toEqual(customTranslation);
    });

    test('after loading another project the same route answers with that project’s translations', async () => {
      const { server } = await startWithDataDir();
      const { id: demoId } = await loadedProject(server);
      await postTranslation(server, customTranslation);

      expect((await server.send('POST', '/data/projects/quick', { project: { title: 'Other' } })).status).toBe(200);
      expect(await (await server.get('/data/assets/translations')).json()).toEqual(JSON.parse(defaultTranslation));

      expect((await server.send('POST', `/data/projects/${demoId}/load`)).status).toBe(201);
      expect(await (await server.get('/data/assets/translations')).json()).toEqual(customTranslation);
    });

    test('only string values are served, and a file which is not an object gets the default', async () => {
      const { server, projectsDir } = await startWithDataDir();
      const { id } = await loadedProject(server);
      const file = join(projectsDir, id, 'translations.json');
      await mkdir(join(projectsDir, id), { recursive: true });

      await writeFile(
        file,
        JSON.stringify({ 'common.now': 'Go', 'common.next': { nested: true }, 'common.minutes': 5 }),
      );
      expect(await (await server.get('/data/assets/translations')).json()).toEqual({ 'common.now': 'Go' });

      for (const content of ['[1, 2]', '"text"', 'null', '{ not json']) {
        await writeFile(file, content);
        expect(await (await server.get('/data/assets/translations')).json()).toEqual(JSON.parse(defaultTranslation));
      }
    });
  });

  describe('clients', () => {
    test('saving tells clients to refetch the css or the translations', async () => {
      const { server } = await startWithDataDir();
      const received = await connectClient(server);

      await postCss(server, 'body {}');
      await postTranslation(server, customTranslation);

      await vi.waitFor(() => {
        expect(received).toContainEqual(expect.objectContaining({ target: RefetchKey.CssOverride }));
        expect(received).toContainEqual(expect.objectContaining({ target: RefetchKey.Translation }));
      });
    });

    // a client which refetches as soon as it is told must already get the new project's files
    test('a refetch sent by a load is answered with the new project’s css', async () => {
      const { server } = await startWithDataDir();
      const { id: demoId } = await loadedProject(server);
      await postCss(server, 'body { color: red; }');
      expect((await server.send('POST', '/data/projects/quick', { project: { title: 'Other' } })).status).toBe(200);
      await postCss(server, 'body { color: blue; }');

      const answers: string[] = [];
      const socket = new WebSocket(server.socketUrl);
      socket.addEventListener('message', (event) => {
        const { tag, payload } = JSON.parse(String(event.data));
        if (tag === 'refetch' && payload.target === RefetchKey.All) {
          answers.push('requested');
          void getText(server, '/data/assets/css').then((css) => answers.push(css));
        }
      });
      await new Promise((resolve, reject) => {
        socket.addEventListener('open', resolve, { once: true });
        socket.addEventListener('error', reject, { once: true });
      });
      onTestFinished(() => socket.close());

      expect((await server.send('POST', `/data/projects/${demoId}/load`)).status).toBe(201);

      await vi.waitFor(() => expect(answers).toEqual(['requested', 'body { color: red; }']));
    });

    // the client invalidates every query on this message, the css and the translations included
    test('loading a project tells clients to refetch everything', async () => {
      const { server } = await startWithDataDir();
      const { id } = await loadedProject(server);
      expect((await server.send('POST', '/data/projects/quick', { project: { title: 'Other' } })).status).toBe(200);
      const received = await connectClient(server);

      expect((await server.send('POST', `/data/projects/${id}/load`)).status).toBe(201);

      await vi.waitFor(() => expect(received).toContainEqual(expect.objectContaining({ target: RefetchKey.All })));
    });
  });
});

describe('styles and translations access', { timeout: 20_000 }, () => {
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

  test('a read token reads the css and the translations, and cannot write them', async () => {
    const server = await startWithPasswords();

    expect((await call(server, readToken, 'GET', '/data/assets/css')).status).toBe(200);
    expect((await call(server, readToken, 'GET', '/data/assets/translations')).status).toBe(200);
    expect((await call(server, readToken, 'POST', '/data/assets/css', { css: 'a {}', enabled: false })).status).toBe(
      403,
    );
    expect((await call(server, readToken, 'POST', '/data/assets/css/restore')).status).toBe(403);
    expect(
      (await call(server, readToken, 'POST', '/data/assets/translations', { translation: customTranslation })).status,
    ).toBe(403);
  });

  test('a write token writes them, and without a token every route is 401', async () => {
    const server = await startWithPasswords();

    expect((await call(server, writeToken, 'POST', '/data/assets/css', { css: 'a {}', enabled: false })).status).toBe(
      204,
    );
    expect(
      (await call(server, writeToken, 'POST', '/data/assets/translations', { translation: customTranslation })).status,
    ).toBe(204);
    expect(await (await call(server, readToken, 'GET', '/data/assets/css')).text()).toBe('a {}');
    expect((await call(server, null, 'GET', '/data/assets/css')).status).toBe(401);
    expect((await call(server, null, 'GET', '/data/assets/translations')).status).toBe(401);
  });

  test('saving or restoring without a token is 401, and writes nothing', async () => {
    const server = await startWithPasswords();

    expect((await call(server, null, 'POST', '/data/assets/css', { css: 'a {}', enabled: false })).status).toBe(401);
    expect((await call(server, null, 'POST', '/data/assets/css/restore')).status).toBe(401);
    expect(
      (await call(server, null, 'POST', '/data/assets/translations', { translation: customTranslation })).status,
    ).toBe(401);
    expect(await (await call(server, readToken, 'GET', '/data/assets/css')).text()).not.toBe('a {}');
  });
});
