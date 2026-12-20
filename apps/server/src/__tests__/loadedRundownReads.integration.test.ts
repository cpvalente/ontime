import { ProjectRundownsList, Rundown } from 'ontime-types';

import { type TestServer, startTestServer } from './testServer.js';

/**
 * Every client reads the loaded rundown after each change, through /current or its id
 * The server shares one body per version of the loaded rundown between them
 */
describe('reading the loaded rundown', { timeout: 15_000 }, () => {
  let server: TestServer;

  beforeAll(async () => {
    server = await startTestServer();
  }, 15_000);

  afterAll(async () => {
    await server?.stop();
  });

  async function loadedId(): Promise<string> {
    return ((await (await server.get('/data/rundowns')).json()) as ProjectRundownsList).loaded;
  }

  async function read(path: string) {
    const response = await server.get(path);
    expect(response.headers.get('content-type')).toMatch(/^application\/json/);
    return { etag: response.headers.get('etag'), rundown: (await response.json()) as Rundown };
  }

  test('readers see each change, under a new etag', async () => {
    const id = await loadedId();
    const before = await read('/data/rundowns/current');

    const added = await (
      await server.send('POST', `/data/rundowns/${id}/entry`, { type: 'event', title: 'added' })
    ).json();

    const current = await read('/data/rundowns/current');
    const byId = await read(`/data/rundowns/${id}`);
    expect(current.rundown.entries[added.id]).toMatchObject({ title: 'added' });
    expect(current.rundown.revision).toBe(before.rundown.revision + 1);
    expect(byId).toStrictEqual(current);
    expect(current.etag).not.toBe(before.etag);

    // fetch asks past caches when given If-None-Match, unless the request sets its own Cache-Control
    const unchanged = await server.request('/data/rundowns/current', {
      headers: { 'If-None-Match': current.etag!, 'Cache-Control': 'max-age=0' },
    });
    expect(unchanged.status).toBe(304);
  });

  test('after loading another rundown, readers get that rundown', async () => {
    const firstId = await loadedId();
    await server.send('POST', `/data/rundowns/${firstId}/entry`, { type: 'event', title: 'in the first' });
    const first = await read('/data/rundowns/current');

    // new rundowns share a revision, so only their contents tell them apart
    await server.send('POST', '/data/rundowns', { title: 'second' });
    const list: ProjectRundownsList = await (await server.send('POST', '/data/rundowns', { title: 'third' })).json();
    const idOf = (title: string) => list.rundowns.find((rundown) => rundown.title === title)!.id;
    await server.send('POST', `/data/rundowns/${idOf('second')}/load`);
    const second = await read('/data/rundowns/current');
    await server.send('POST', `/data/rundowns/${idOf('third')}/load`);

    const current = await read('/data/rundowns/current');
    expect(second.rundown.id).toBe(idOf('second'));
    expect(current.rundown.id).toBe(idOf('third'));
    expect(current.etag).not.toBe(second.etag);
    // the first rundown is still served as it was
    expect((await read(`/data/rundowns/${firstId}`)).rundown).toStrictEqual(first.rundown);
  });
});
