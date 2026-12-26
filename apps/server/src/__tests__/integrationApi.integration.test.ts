import { OntimeEvent, Playback, Rundown, RuntimeStore, SupportedEntry } from 'ontime-types';

import { type TestServer, startTestServer } from './testServer.js';

/**
 * The HTTP integration API (/api) is the public contract used by show control software
 * It mirrors the OSC and websocket adapters, which share the same dispatcher
 */
describe('HTTP integration API', () => {
  let server: TestServer;
  let rundown: Rundown;
  let firstEventId: string;

  // starting the server loads the full module graph, which takes a few seconds on slower machines
  beforeAll(async () => {
    server = await startTestServer();
    rundown = await (await server.get('/data/rundowns/current')).json();
    firstEventId = rundown.flatOrder.find((id) => rundown.entries[id].type === SupportedEntry.Event)!;
  }, 15_000);

  afterAll(async () => {
    await server?.stop();
  });

  async function action(path: string) {
    const response = await server.get(`/api${path}`);
    return { status: response.status, body: await response.json() };
  }

  async function poll(): Promise<RuntimeStore> {
    const { body } = await action('/poll');
    return body.payload;
  }

  test('controls playback of the loaded rundown', async () => {
    expect(await action('/load/index/1')).toEqual({ status: 202, body: { payload: 'success' } });
    let state = await poll();
    expect(state.eventNow?.id).toBe(firstEventId);
    expect(state.timer.playback).toBe(Playback.Armed);

    await action('/start');
    expect((await poll()).timer.playback).toBe(Playback.Play);

    await action('/addtime/add/60000');
    state = await poll();
    expect(state.timer.addedTime).toBe(60000);

    await action('/pause');
    expect((await poll()).timer.playback).toBe(Playback.Pause);

    await action('/stop');
    state = await poll();
    expect(state.timer.playback).toBe(Playback.Stop);
    expect(state.eventNow).toBeNull();
  });

  test('edits an entry of the loaded rundown with change', async () => {
    expect(await action(`/change/${firstEventId}/title/Edited-from-API`)).toEqual({
      status: 202,
      body: { payload: 'success' },
    });

    const updated: Rundown = await (await server.get('/data/rundowns/current')).json();
    expect((updated.entries[firstEventId] as OntimeEvent).title).toBe('Edited-from-API');
  });

  test('change refuses a value which is not an option of its field', async () => {
    const field = { label: 'Cue State', type: 'option', colour: '', options: [{ label: 'Ready', colour: '' }] };
    expect((await server.send('POST', '/data/custom-fields', field)).status).toBe(201);

    expect(await action(`/change/${firstEventId}/custom:Cue_State/Ready`)).toEqual({
      status: 202,
      body: { payload: 'success' },
    });
    const refused = await action(`/change/${firstEventId}/custom:Cue_State/Nope`);
    expect(refused.status).toBeGreaterThanOrEqual(400);
    expect(refused.body.message).toContain('"Nope" is not an option of Cue State');

    const updated: Rundown = await (await server.get('/data/rundowns/current')).json();
    expect((updated.entries[firstEventId] as OntimeEvent).custom.Cue_State).toBe('Ready');
  });

  test('reads encoded characters in the address', async () => {
    await action(`/change/${firstEventId}/cue/${encodeURIComponent('Act 1/2')}`);
    const updated: Rundown = await (await server.get('/data/rundowns/current')).json();
    expect((updated.entries[firstEventId] as OntimeEvent).cue).toBe('Act 1/2');

    expect(await action(`/load/cue/${encodeURIComponent('Act 1/2')}`)).toEqual({
      status: 202,
      body: { payload: 'success' },
    });
    expect((await poll()).eventNow?.id).toBe(firstEventId);
  });

  test.each(['/message/secondary/50%25%20left', '/message/timer?text=50%25%20left'])(
    'shows a message with a percent sign sent to %s',
    async (path) => {
      const { status, body } = await action(path);
      expect(status).toBe(202);
      expect([body.payload.secondary, body.payload.timer.text]).toContain('50% left');
    },
  );

  test('rejects unknown actions and invalid payloads with a message', async () => {
    expect(await action('/not-an-action')).toEqual({
      status: 500,
      body: { message: 'Unhandled message not-an-action' },
    });
    expect(await action('/start/index/0')).toEqual({ status: 500, body: { message: 'Event index out of range 0' } });
  });
});
