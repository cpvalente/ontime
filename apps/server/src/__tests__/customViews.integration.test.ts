import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { hashPassword } from '../utils/hash.js';
import { type TestServer, appDataDir, createDataDir, loadedProject, startTestServer } from './testServer.js';

test('uploading a custom view which is not HTML answers 422 with the reason', { timeout: 15_000 }, async () => {
  const server = await startTestServer();
  onTestFinished(() => server.stop());
  const body = new FormData();
  body.append('indexHtml', new Blob(['just some text'], { type: 'text/html' }), 'index.html');

  const response = await server.request('/data/custom-views/my-view/upload', { method: 'POST', body });

  expect(response.status).toBe(422);
  expect(await response.json()).toEqual({
    message: 'File does not appear to be valid HTML. Expected <!DOCTYPE html> or <html> at the start.',
  });
});

const html = (text: string) => `<!doctype html><html><body>${text}</body></html>`;

async function uploadView(server: TestServer, slug: string, content: string, query = '') {
  const body = new FormData();
  body.append('indexHtml', new Blob([content], { type: 'text/html' }), 'index.html');
  return server.request(`/data/custom-views/${slug}/upload${query}`, { method: 'POST', body });
}

/** the page as it was uploaded, without the token which is added when it is served */
async function readPage(response: Response): Promise<string> {
  const page = await response.text();
  const tokenScript = /<script>window\.ontimeToken = '[\w-]*';<\/script>/;
  expect(page).toMatch(tokenScript);
  return page.replace(tokenScript, '');
}

async function listViews(server: TestServer): Promise<string[]> {
  const { views } = await (await server.get('/data/custom-views')).json();
  return views.map((view: { slug: string }) => view.slug);
}

async function startWithDataDir() {
  const dataDir = await createDataDir();
  const server = await startTestServer({ dataDir });
  onTestFinished(() => server.stop());
  return { server, projectsDir: join(appDataDir(dataDir), 'projects') };
}

// each start loads the full server module graph, which takes a few seconds on slower machines
describe('custom views of the loaded project', { timeout: 20_000 }, () => {
  test('an upload is stored in the views of the loaded project, listed, and served at /external', async () => {
    const { server, projectsDir } = await startWithDataDir();
    const { id } = await loadedProject(server);

    expect((await uploadView(server, 'my-view', html('hello'))).status).toBe(201);

    expect(readFileSync(join(projectsDir, id, 'views', 'my-view', 'index.html'), 'utf-8')).toBe(html('hello'));
    expect(await listViews(server)).toContain('my-view');
    const response = await server.get('/external/my-view/');
    expect(response.status).toBe(200);
    expect(await readPage(response)).toBe(html('hello'));
  });

  test('a view is served sandboxed, without sniffing, and checked again before it is reused', async () => {
    const { server } = await startWithDataDir();
    await uploadView(server, 'my-view', html('hello'));

    const response = await server.get('/external/my-view/');

    expect(response.headers.get('content-security-policy')).toBe('sandbox allow-scripts');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('cache-control')).toBe('private, no-cache');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(response.headers.get('etag')).toBeTruthy();
    expect(response.headers.get('last-modified')).toBeNull();
  });

  test('a view can be downloaded from a data folder in a dot folder, as on linux', async () => {
    const dataDir = join(await createDataDir(), '.Ontime');
    await mkdir(dataDir);
    const server = await startTestServer({ dataDir });
    onTestFinished(() => server.stop());
    await uploadView(server, 'my-view', html('hello'));

    const response = await server.get('/data/custom-views/my-view/download');

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(html('hello'));
  });

  test('a name which exists is refused, unless the upload says it replaces the view', async () => {
    const { server } = await startWithDataDir();
    await uploadView(server, 'my-view', html('first'));
    const first = await server.get('/external/my-view/');
    const etag = first.headers.get('etag')!;

    const refused = await uploadView(server, 'my-view', html('second'));
    expect(refused.status).toBe(409);
    expect(await refused.json()).toEqual({ message: 'Custom view "my-view" already exists' });
    expect(await readPage(await server.get('/external/my-view/'))).toBe(html('first'));

    expect((await uploadView(server, 'my-view', html('second'), '?replace=true')).status).toBe(201);

    const response = await server.request('/external/my-view/', { headers: { 'If-None-Match': etag } });
    expect(response.status).toBe(200);
    expect(await readPage(response)).toBe(html('second'));
    expect(await listViews(server)).toEqual(expect.arrayContaining(['my-view']));
  });

  test('one of several uploads to a new name at once gets it', async () => {
    const { server } = await startWithDataDir();

    const uploads = await Promise.all(['a', 'b', 'c'].map((text) => uploadView(server, 'my-view', html(text))));

    expect(uploads.map(({ status }) => status).sort()).toEqual([201, 409, 409]);
    const winner = ['a', 'b', 'c'][uploads.findIndex(({ status }) => status === 201)];
    expect(await readPage(await server.get('/external/my-view/'))).toBe(html(winner));
  });

  test('deleting a view removes it, and deleting one which is not there is a no-op', async () => {
    const { server } = await startWithDataDir();
    await uploadView(server, 'my-view', html('hello'));

    expect((await server.send('DELETE', '/data/custom-views/my-view')).status).toBe(204);
    expect((await server.send('DELETE', '/data/custom-views/my-view')).status).toBe(204);

    expect(await listViews(server)).not.toContain('my-view');
    expect((await server.get('/external/my-view/')).status).toBe(404);
  });

  test('after loading another project the same URL is not the first project’s view', async () => {
    const { server } = await startWithDataDir();
    const { id: demoId } = await loadedProject(server);
    await uploadView(server, 'my-view', html('first'));
    // the first answer is the one a cache could hold on to
    const etag = (await server.get('/external/my-view/')).headers.get('etag')!;

    expect((await server.send('POST', '/data/projects/quick', { project: { title: 'Other' } })).status).toBe(200);

    expect((await server.get('/external/my-view/')).status).toBe(404);
    expect(await listViews(server)).toEqual([]);
    // another project's view under the same name is its own, even for a browser holding the first one's ETag
    await uploadView(server, 'my-view', html('other'));
    const other = await server.request('/external/my-view/', { headers: { 'If-None-Match': etag } });
    expect(other.status).toBe(200);
    expect(await readPage(other)).toBe(html('other'));

    expect((await server.send('POST', `/data/projects/${demoId}/load`)).status).toBe(201);
    expect(await readPage(await server.get('/external/my-view/'))).toBe(html('first'));
  });

  test('the root, a view which is not there, dotfiles and paths outside the views are a 404', async () => {
    const { server, projectsDir } = await startWithDataDir();
    const { id } = await loadedProject(server);
    await uploadView(server, 'my-view', html('hello'));
    await writeFile(join(projectsDir, id, 'views', 'my-view', '.secret'), 'secret');
    await writeFile(join(projectsDir, id, 'override.css'), 'secret');

    for (const path of [
      '/external/',
      '/external/nope/',
      '/external/my-view/.secret',
      // fetch resolves a plain or %2e%2e dot segment itself, an encoded separator reaches the server
      '/external/my-view/..%2f..%2foverride.css',
      '/external/..%2foverride.css',
      '/external/my-view/%2e%2e%2f%2e%2e%2foverride.css',
    ]) {
      const response = await server.get(path);
      expect(response.status, `${path} ${await response.clone().text()}`).toBe(404);
      expect(await response.text()).not.toContain('secret');
    }
  });

  test('a view which is not there answers a page which tries again, and other misses stay plain', async () => {
    const { server } = await startWithDataDir();

    for (const path of ['/external/nope/', '/external/nope']) {
      const response = await server.get(path);
      expect(response.status).toBe(404);
      expect(response.headers.get('content-type')).toContain('text/html');
      expect(response.headers.get('content-security-policy')).toBe('sandbox allow-scripts');
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      expect(response.headers.get('cache-control')).toBe('no-cache');
      expect(response.headers.get('referrer-policy')).toBe('no-referrer');
      const page = await response.text();
      expect(page).toContain('<meta http-equiv="refresh" content="5"');
      expect(page).toContain('No custom view "nope" in the loaded project.');
    }

    for (const path of ['/external/', '/external/nope/style.css']) {
      const response = await server.get(path);
      expect(response.status).toBe(404);
      expect(response.headers.get('content-type')).not.toContain('text/html');
      expect(await response.text()).not.toContain('refresh');
    }
  });

  test('the name in the page of a view which is not there is escaped', async () => {
    const { server } = await startWithDataDir();

    const response = await server.get(`/external/${encodeURIComponent('<script>alert("x")</script>')}/`);

    expect(response.status).toBe(404);
    const page = await response.text();
    expect(page).not.toContain('<script>');
    expect(page).toContain('&#60;script&#62;alert(&#34;x&#34;)&#60;/script&#62;');
  });

  test('a view which is gone after a project switch is found again when its project is loaded', async () => {
    const { server } = await startWithDataDir();
    const { id } = await loadedProject(server);
    await uploadView(server, 'my-view', html('first'));
    expect((await server.send('POST', '/data/projects/quick', { project: { title: 'Other' } })).status).toBe(200);
    expect((await server.get('/external/my-view/')).status).toBe(404);

    expect((await server.send('POST', `/data/projects/${id}/load`)).status).toBe(201);

    expect(await readPage(await server.get('/external/my-view/'))).toBe(html('first'));
  });

  test('a view without the trailing slash is redirected with its query, so the token is kept', async () => {
    const { server } = await startWithDataDir();
    await uploadView(server, 'my-view', html('hello'));

    const response = await server.request('/external/my-view?token=abc', { redirect: 'manual' });

    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('/external/my-view/?token=abc');
  });

  test('the demo project has the demo view in its own folder, with no shared folder', async () => {
    const { server, projectsDir } = await startWithDataDir();
    const { id } = await loadedProject(server);

    expect(existsSync(join(projectsDir, id, 'views', 'demo', 'index.html'))).toBe(true);
    expect(await listViews(server)).toEqual(['demo']);
    const response = await server.get('/external/demo/');
    expect(response.status).toBe(200);
    // a sandboxed page cannot read the cookie, it connects with the token Ontime writes in it
    expect(await readPage(response)).toContain('const token = window.ontimeToken;');
    // the v4 shared views folder sits beside projects/, and v5 never creates it
    expect(existsSync(join(dirname(projectsDir), 'external'))).toBe(false);
  });

  test('restore-demo puts the demo view back into the loaded project only', async () => {
    const { server } = await startWithDataDir();
    const { id: demoId } = await loadedProject(server);
    expect((await server.send('DELETE', '/data/custom-views/demo')).status).toBe(204);
    expect((await server.send('POST', '/data/projects/quick', { project: { title: 'Other' } })).status).toBe(200);

    expect((await server.send('POST', '/data/custom-views/restore-demo')).status).toBe(201);

    expect(await listViews(server)).toEqual(['demo']);
    expect((await server.send('POST', `/data/projects/${demoId}/load`)).status).toBe(201);
    expect(await listViews(server)).toEqual([]);
  });
});

describe('custom views of a server with a password', { timeout: 20_000 }, () => {
  const writeToken = hashPassword('write secret');
  const readToken = hashPassword('read secret');

  async function startWithPassword({ read }: { read: boolean }) {
    process.env.SESSION_PASSWORD = 'write secret';
    if (read) process.env.SESSION_READ_PASSWORD = 'read secret';
    try {
      const server = await startTestServer({ dataDir: await createDataDir() });
      onTestFinished(() => server.stop());
      return server;
    } finally {
      delete process.env.SESSION_PASSWORD;
      delete process.env.SESSION_READ_PASSWORD;
    }
  }

  const getLink = (server: TestServer, token: string) =>
    server.request(`/data/custom-views/demo/link?baseUrl=${encodeURIComponent(server.baseUrl)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

  test('a view without a token goes to the login, with its token it is served sandboxed', async () => {
    const server = await startWithPassword({ read: false });

    const refused = await server.request('/external/demo/', { redirect: 'manual' });
    expect(refused.status).toBe(302);
    expect(refused.headers.get('location')).toContain('/login?redirect=');

    const served = await server.get(`/external/demo/?token=${writeToken}`);
    expect(served.status).toBe(200);
    expect(served.headers.get('content-security-policy')).toBe('sandbox allow-scripts');
  });

  test('the link to a view carries the read token, whoever asks for it, and the socket connects with it', async () => {
    const server = await startWithPassword({ read: true });

    for (const token of [readToken, writeToken]) {
      const response = await getLink(server, token);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ url: `${server.baseUrl}/external/demo/?token=${readToken}` });
    }

    // the token in the URL is all a sandboxed page can read
    const socket = new WebSocket(`${server.socketUrl}?token=${readToken}`);
    onTestFinished(() => socket.close());
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });
  });

  test('without a read password the link carries the only token there is', async () => {
    const server = await startWithPassword({ read: false });

    const response = await getLink(server, writeToken);

    expect(await response.json()).toEqual({ url: `${server.baseUrl}/external/demo/?token=${writeToken}` });
  });
});
