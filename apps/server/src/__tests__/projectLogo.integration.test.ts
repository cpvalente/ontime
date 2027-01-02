import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { makeProjectId } from '../models/dataModel.js';
import { type TestServer, appDataDir, createDataDir, loadedProject, startTestServer } from './testServer.js';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

async function startWithDataDir() {
  const dataDir = await createDataDir();
  const server = await startTestServer({ dataDir });
  onTestFinished(() => server.stop());
  return { server, projectsDir: join(appDataDir(dataDir), 'projects') };
}

async function writeAsset(projectsDir: string, id: string, name: string, content: string) {
  const assets = join(projectsDir, id, 'assets');
  await mkdir(assets, { recursive: true });
  await writeFile(join(assets, name), content);
}

async function uploadLogo(server: TestServer, name = 'logo.png', type = 'image/png', content: BlobPart = png) {
  const body = new FormData();
  body.append('image', new Blob([content], { type }), name);
  return server.request('/data/project-data/upload', { method: 'POST', body });
}

/** uploads an image and sets it as the logo of the loaded project */
async function setLogo(server: TestServer, name = 'logo.png', type = 'image/png', content: BlobPart = png) {
  const response = await uploadLogo(server, name, type, content);
  expect(response.status).toBe(201);
  const { logoFilename } = await response.json();
  expect((await server.send('POST', '/data/project-data', { logo: logoFilename })).status).toBe(200);
  return logoFilename as string;
}

// each start loads the full server module graph, which takes a few seconds on slower machines
describe('project logo', { timeout: 20_000 }, () => {
  test('an upload is stored in the assets of the loaded project and served at /user/logo', async () => {
    const { server, projectsDir } = await startWithDataDir();
    const { id } = await loadedProject(server);

    const logo = await setLogo(server);

    expect(logo).toMatch(/^[\w-]+\.png$/);
    expect(existsSync(join(projectsDir, id, 'assets', logo))).toBe(true);
    const response = await server.get(`/user/logo/${logo}`);
    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(png);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('etag')).toBeTruthy();
    expect(response.headers.get('last-modified')).toBeNull();
    // the same URL is another project's file after a switch
    expect(response.headers.get('cache-control')).toBe('no-cache');
  });

  test('after loading another project the same URL does not serve the first project’s file', async () => {
    const { server } = await startWithDataDir();
    const { id: demoId } = await loadedProject(server);
    const logo = await setLogo(server);
    // the first answer is the one a cache could hold on to
    expect((await server.get(`/user/logo/${logo}`)).status).toBe(200);

    expect((await server.send('POST', '/data/projects/quick', { project: { title: 'Other' } })).status).toBe(200);

    expect((await server.get(`/user/logo/${logo}`)).status).toBe(404);
    // and the file is there again when its project is loaded
    expect((await server.send('POST', `/data/projects/${demoId}/load`)).status).toBe(201);
    expect((await server.get(`/user/logo/${logo}`)).status).toBe(200);
  });

  test('each project serves its own file under the same name', async () => {
    const { server, projectsDir } = await startWithDataDir();
    const { id: demoId } = await loadedProject(server);
    await writeAsset(projectsDir, demoId, 'same.png', 'demo');
    expect((await server.send('POST', '/data/projects/quick', { project: { title: 'Other' } })).status).toBe(200);
    const { id: otherId } = await loadedProject(server);
    await writeAsset(projectsDir, otherId, 'same.png', 'other');
    expect(await (await server.get('/user/logo/same.png')).text()).toBe('other');

    expect((await server.send('POST', `/data/projects/${demoId}/load`)).status).toBe(201);

    expect(await (await server.get('/user/logo/same.png')).text()).toBe('demo');
  });

  test.each([
    ['a text file', 'notes.txt', 'text/plain'],
    ['a text file which says it is an image', 'notes.txt', 'image/png'],
    ['a script', 'script.html', 'image/png'],
    ['a file without an extension', 'logo', 'image/png'],
  ])('refuses %s', async (_case, name, type) => {
    const { server } = await startWithDataDir();

    const response = await uploadLogo(server, name, type, 'content');

    expect(response.status).toBe(422);
    expect((await response.json()).message).toBe('Use a PNG, JPG, GIF, WebP or SVG image');
  });

  test('an SVG is served sandboxed, so a script in it cannot run on our origin', async () => {
    const { server } = await startWithDataDir();
    const logo = await setLogo(server, 'logo.svg', 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"/>');

    const response = await server.get(`/user/logo/${logo}`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-security-policy')).toMatch(/^sandbox;/);
  });

  test('a file which is not an image is not served from the assets folder', async () => {
    const { server, projectsDir } = await startWithDataDir();
    const { id } = await loadedProject(server);
    await writeAsset(projectsDir, id, 'page.html', '<script>1</script>');
    await writeAsset(projectsDir, id, '.hidden.png', 'hidden');

    expect((await server.get('/user/logo/page.html')).status).toBe(404);
    expect((await server.get('/user/logo/.hidden.png')).status).toBe(404);
  });

  test.each([
    '..%2F..%2Fdemo%20project.json',
    '%2e%2e%2f%2e%2e%2fdemo%20project.json',
    '..%5C..%5Cdemo%20project.json',
  ])('does not serve outside the assets folder: %s', async (path) => {
    const { server } = await startWithDataDir();

    const response = await server.get(`/user/logo/${path}`);

    expect(response.status).toBe(404);
  });

  test('replacing a logo deletes the old file, and so does removing it', async () => {
    const { server, projectsDir } = await startWithDataDir();
    const { id } = await loadedProject(server);
    const assets = join(projectsDir, id, 'assets');
    const first = await setLogo(server, 'first.png');
    expect(existsSync(join(assets, first))).toBe(true);

    const second = await setLogo(server, 'second.png');
    expect(existsSync(join(assets, first))).toBe(false);
    expect(await readFile(join(assets, second))).toBeTruthy();

    expect((await server.send('POST', '/data/project-data', { logo: null })).status).toBe(200);
    expect(existsSync(join(assets, second))).toBe(false);
    // the replaced Ontime logo of the demo goes too, and removing a logo which is gone is fine
    expect((await server.send('POST', '/data/project-data', { logo: null })).status).toBe(200);
  });

  test('a logo which is a path is refused and deletes nothing', async () => {
    const { server, projectsDir } = await startWithDataDir();
    const { id } = await loadedProject(server);
    await setLogo(server);

    const response = await server.send('POST', '/data/project-data', { logo: '../project.json' });

    expect(response.status).toBe(422);
    expect(existsSync(join(projectsDir, id, 'project.json'))).toBe(true);
  });

  test('uploading a project whose logo is not in its folder clears the logo', async () => {
    const { server } = await startWithDataDir();
    const demo = await (await server.get('/data/projects/current')).json();
    const body = new FormData();
    const project = { ...demo, projectId: makeProjectId(), project: { ...demo.project, logo: 'v4-logo.png' } };
    body.append('project', new Blob([JSON.stringify(project)], { type: 'application/json' }), 'from v4.json');

    expect((await server.request('/data/projects/from-json', { method: 'POST', body })).status).toBe(201);

    expect((await (await server.get('/data/project-data')).json()).logo).toBeNull();
  });
});
