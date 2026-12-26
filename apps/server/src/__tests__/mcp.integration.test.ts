import { hashPassword } from '../utils/hash.js';
import { type TestServer, startTestServer } from './testServer.js';

describe.each(['', '/client-hash'])('MCP HTTP integration at %s', (prefix) => {
  let server: TestServer;

  beforeAll(async () => {
    vi.stubEnv('ROUTER_PREFIX', prefix.slice(1));
    server = await startTestServer();
  }, 15_000);

  afterAll(async () => {
    await server?.stop();
    vi.unstubAllEnvs();
  });

  async function request(id: number, method: string, params: Record<string, unknown> = {}) {
    const response = await server.request(`${prefix}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'MCP-Protocol-Version': '2025-06-18',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('mcp-session-id')).toBeNull();
    const body = await response.json();
    expect(body).toMatchObject({ jsonrpc: '2.0', id });
    expect(body.error).toBeUndefined();
    return body.result;
  }

  async function callTool(name: string, args: Record<string, unknown> = {}) {
    const result = await request(100, 'tools/call', { name, arguments: args });
    return { isError: result.isError === true, ...JSON.parse(result.content[0].text) };
  }

  test('initializes and handles independent concurrent tool, prompt and resource requests', async () => {
    const initialized = await request(1, 'initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'ontime-test', version: '1.0.0' },
    });
    expect(initialized.serverInfo.name).toBe('ontime-mcp-server');

    const [tools, prompts, resources] = await Promise.all([
      request(2, 'tools/list'),
      request(3, 'prompts/list'),
      request(4, 'resources/list'),
    ]);
    expect(tools.tools).toContainEqual(expect.objectContaining({ name: 'ontime_get_project_info' }));
    expect(prompts.prompts).toContainEqual(expect.objectContaining({ name: 'validate_rundown' }));
    expect(resources.resources).toContainEqual(expect.objectContaining({ uri: 'ontime://schema' }));

    const [tool, prompt, resource] = await Promise.all([
      request(5, 'tools/call', { name: 'ontime_get_project_info' }),
      request(6, 'prompts/get', { name: 'validate_rundown' }),
      request(7, 'resources/read', { uri: 'ontime://schema' }),
    ]);
    expect(tool.isError).not.toBe(true);
    expect(JSON.parse(tool.content[0].text)).toHaveProperty('title');
    expect(prompt.messages[0].content.text.length).toBeGreaterThan(0);
    expect(resource.contents[0]).toMatchObject({ uri: 'ontime://schema', mimeType: 'text/markdown' });
  });

  test('styles the screens through the css override tool', async () => {
    const css = ':root { --color-override: #123456; }';
    const applied = await request(8, 'tools/call', { name: 'ontime_set_css_override', arguments: { css } });
    expect(applied.isError).not.toBe(true);
    expect(await (await server.get(`${prefix}/data/assets/css`)).text()).toBe(css);
    expect(await (await server.get(`${prefix}/data/view-settings`)).json()).toMatchObject({ overrideStyles: true });

    await request(9, 'tools/call', { name: 'ontime_set_css_override', arguments: { css, enabled: false } });
    expect(await (await server.get(`${prefix}/data/view-settings`)).json()).toMatchObject({ overrideStyles: false });
  });

  test('refuses to change the live event until it is told to', async () => {
    const rundown = await (await server.get(`${prefix}/data/rundowns/current`)).json();
    const liveId = rundown.flatOrder.find((id: string) => rundown.entries[id].type === 'event');
    await server.get(`${prefix}/api/start/id/${liveId}`);

    const update = (id: number, force?: boolean) =>
      request(id, 'tools/call', { name: 'ontime_update_entry', arguments: { id: liveId, title: 'On air', force } });

    const refused = await update(30);
    expect(JSON.parse(refused.content[0].text).code).toBe('show_running');
    const forced = await update(31, true);
    expect(JSON.parse(forced.content[0].text).entry).toMatchObject({ id: liveId, title: 'On air' });

    // what comes after the next event can change without asking, what comes before it cannot
    const added = await callTool('ontime_create_entry', { title: 'Encore' });
    expect(added.entry).toMatchObject({ title: 'Encore' });
    expect((await callTool('ontime_create_entry', { title: 'Now', after: liveId })).code).toBe('show_running');
    expect((await callTool('ontime_clone_entry', { id: liveId })).code).toBe('show_running');
    const removed = await callTool('ontime_delete_entries', { ids: [added.entry.id] });
    expect(removed.deleted).toEqual([added.entry.id]);
    expect((await callTool('ontime_delete_entries', { ids: [liveId] })).error).toContain('stops playback');

    await server.get(`${prefix}/api/stop`);
  });

  test('answers from the running show', async () => {
    const call = async (id: number, name: string) =>
      JSON.parse((await request(id, 'tools/call', { name })).content[0].text);
    await server.get(`${prefix}/api/start/index/1`);

    const live = await call(40, 'ontime_get_timer_state');
    expect(live.offset).toMatchObject({ current: expect.any(Number) });
    expect(live.summary).toContain('is live');

    await server.get(`${prefix}/api/stop`);

    const { events } = await call(41, 'ontime_get_report');
    expect(events).toContainEqual(expect.objectContaining({ id: live.eventNow.id, overran: expect.any(Number) }));
    expect((await callTool('ontime_get_report', { skip: events.length })).events).toEqual([]);
  });

  test('projects the show end the runtime publishes, and the one an edit would lead to', async () => {
    const json = async (pending: Promise<Response>) => (await pending).json();
    const project = async (args: Record<string, unknown> = {}) => {
      const result = await request(40, 'tools/call', { name: 'ontime_get_schedule_projection', arguments: args });
      return { isError: result.isError, ...JSON.parse(result.content[0].text) };
    };
    const publishedOffset = async () => (await json(server.get(`${prefix}/api/poll`))).payload.offset;

    const { rundowns } = await json(server.send('POST', `${prefix}/data/rundowns`, { title: 'Projection' }));
    const { id: rundownId } = rundowns.find((rundown: { title: string }) => rundown.title === 'Projection');
    const entryPath = `${prefix}/data/rundowns/${rundownId}/entry`;
    const ids: string[] = [];
    for (const cue of ['live', 'interview', 'closing']) {
      const timing = { timeStart: 36_000_000, duration: 3_600_000, linkStart: ids.length > 0 };
      // eslint-disable-next-line no-await-in-loop -- the order of creation is the order of the rundown
      const { id } = await json(server.send('POST', entryPath, { type: 'event', cue, ...timing, after: ids.at(-1) }));
      ids.push(id);
    }
    const [live, interview, closing] = ids;
    await server.send('POST', `${prefix}/data/rundowns/${rundownId}/load`);

    await server.get(`${prefix}/api/start/id/${live}`);
    await server.get(`${prefix}/api/addtime/add/60000`);
    const stored = await json(server.get(`${prefix}/data/rundowns/current`));

    const edits = [
      { id: live, duration: 1_800_000 },
      { id: interview, skip: true },
    ];
    const { current, whatIf } = await project({ whatIf: edits });
    expect(current.events.map((event: { id: string }) => event.id)).toEqual(ids);
    expect(current.showEnd.expected).toBe((await publishedOffset()).expectedRundownEnd);
    expect(whatIf.noLongerPlayed).toEqual([interview]);
    expect(whatIf.events.map((event: { id: string }) => event.id)).toEqual([live, closing]);
    expect(await json(server.get(`${prefix}/data/rundowns/current`))).toEqual(stored);

    expect((await project({ whatIf: [{ id: live, skip: true }] })).code).toBe('invalid_input');

    for (const edit of edits) {
      // eslint-disable-next-line no-await-in-loop -- saved one after the other
      expect((await server.send('PUT', entryPath, edit)).status).toBe(200);
    }
    expect((await publishedOffset()).expectedRundownEnd).toBe(whatIf.showEnd.expected);

    await server.get(`${prefix}/api/stop`);
  });

  test('keeps url presets without tokens, and changes only what it is told to', async () => {
    const alias = 'mcp-crew';
    const created = await callTool('ontime_create_url_preset', {
      alias: ' MCP-Crew ',
      target: 'timer',
      search: 'http://localhost:4001/timer?hideclock=true',
    });
    const fields = { alias, target: 'timer', search: 'hideclock=true', enabled: true };
    expect(created).toMatchObject({ ...fields, displayInNav: false, path: `preset/${alias}` });

    for (const search of ['hideclock=true&token=secret', 'timer?token=secret']) {
      const refused = await callTool('ontime_update_url_preset', { alias, search });
      expect(refused).toMatchObject({ code: 'invalid_input', error: expect.stringContaining('token') });
    }

    await callTool('ontime_update_url_preset', { alias, displayInNav: true });
    const stored = await (await server.get(`${prefix}/data/url-presets`)).json();
    expect(stored).toContainEqual({ ...fields, displayInNav: true });

    // a question mark in a value is not the start of the address
    const question = await callTool('ontime_update_url_preset', { alias, search: 'main=Ready?&hideclock=true' });
    expect(question.search).toBe('main=Ready?&hideclock=true');

    const target = 'external/demo';
    expect(await callTool('ontime_update_url_preset', { alias, target })).toMatchObject({ target });

    expect((await callTool('ontime_update_url_preset', { alias: 'gone', enabled: false })).code).toBe('not_found');
    await server.request(`${prefix}/data/url-presets/${alias}`, { method: 'DELETE' });
  });

  test('uploads a custom view, and replaces it only when told to', async () => {
    // both suites share the project
    const slug = `mcp-view${prefix.replace('/', '-')}`;
    const html = '<!doctype html><p>first</p>';
    expect(await callTool('ontime_upload_custom_view', { slug, html })).toMatchObject({ path: `external/${slug}/` });

    const taken = await callTool('ontime_upload_custom_view', { slug, html: '<!doctype html><p>second</p>' });
    expect(taken.code).toBe('conflict');
    expect(await (await server.get(`${prefix}/external/${slug}/`)).text()).toContain('first');

    await callTool('ontime_upload_custom_view', { slug, html: '<!doctype html><p>second</p>', replace: true });
    expect(await (await server.get(`${prefix}/external/${slug}/`)).text()).toContain('second');
    expect((await callTool('ontime_list_custom_views')).views).toContainEqual({ slug, path: `external/${slug}/` });
  });

  test('reads, edits and deletes a custom view', async () => {
    const slug = `mcp-edit${prefix.replace('/', '-')}`;
    // the page is longer than one answer, and has the patterns of String.replace
    const html = `<!doctype html><h1>title</h1><p>one</p><p>one</p>${'"\n'.repeat(12_000)}<b>end</b>`;
    await callTool('ontime_upload_custom_view', { slug, html });
    const read = async () => {
      let page = '';
      let offset: number | null = 0;
      while (offset !== null) {
        // eslint-disable-next-line no-await-in-loop -- each part says where the next one starts
        const part: { html: string; nextOffset: number | null } = await callTool('ontime_get_custom_view', {
          slug,
          offset,
        });
        page += part.html;
        offset = part.nextOffset;
      }
      return page;
    };
    // the stored page, without the token which is added when it is served
    expect(await read()).toBe(html);

    const edit = (...edits: [string, string][]) =>
      callTool('ontime_edit_custom_view', {
        slug,
        edits: edits.map(([oldText, newText]) => ({ oldText, newText })),
      });
    expect(await edit(['title', '$& new'], ['new</h1>', 'newer</h1>'])).toMatchObject({ path: `external/${slug}/` });
    const edited = html.replace('title', () => '$& newer');
    expect(await read()).toBe(edited);

    // a text which is not there, or not once, or a page which is refused, changes nothing
    expect((await edit(['newer', 'newest'], ['missing', ''])).error).toContain('"missing" is not in the page');
    expect((await edit(['<p>one</p>', ''])).error).toContain('is in the page 2 times');
    expect((await edit(['<b>', '<script src="x.js"></script><b>'])).code).toBe('invalid_input');
    expect(await read()).toBe(edited);

    // a page made on Windows is edited with the line endings it is read with
    await callTool('ontime_upload_custom_view', { slug, html: '<!doctype html>\r\n<p>\r\none</p>', replace: true });
    expect(await edit(['<p>\none', '<p>\ntwo'])).toMatchObject({ slug });
    expect(await read()).toBe('<!doctype html>\n<p>\ntwo</p>');

    const { views } = await callTool('ontime_delete_custom_view', { slug });
    expect(views).not.toContainEqual(expect.objectContaining({ slug }));
    for (const [name, args] of [
      ['ontime_get_custom_view', {}],
      ['ontime_edit_custom_view', { edits: [{ oldText: 'a', newText: 'b' }] }],
      ['ontime_delete_custom_view', {}],
    ] as const) {
      // eslint-disable-next-line no-await-in-loop -- one server
      expect((await callTool(name, { slug, ...args })).code).toBe('not_found');
    }
  });

  test('applies a delay, then clones and renumbers the events', async () => {
    const call = async (name: string, args: Record<string, unknown>) => {
      const result = await request(40, 'tools/call', { name, arguments: args });
      expect(result.isError).not.toBe(true);
      return JSON.parse(result.content[0].text);
    };

    const { rundowns } = await call('ontime_create_rundown', { title: 'operations' });
    const rundownId = rundowns.findLast((rundown: { title: string }) => rundown.title === 'operations').id;
    const { created } = await call('ontime_batch_create_entries', {
      rundownId,
      entries: [
        { type: 'delay', duration: 60_000 },
        { title: 'first', timeStart: 3_600_000, duration: 600_000 },
      ],
    });
    const [delay, event] = created;

    await call('ontime_apply_delay', { rundownId, id: delay.id });
    const cloned = await call('ontime_clone_entry', { rundownId, id: event.id });
    const [copyId] = cloned.created;
    expect(cloned.order).toStrictEqual([event.id, copyId]);
    await call('ontime_renumber_entries', {
      rundownId,
      ids: [copyId, event.id],
      prefix: 'A',
      start: '1',
      increment: '0.5',
    });

    const rundown = await (await server.get(`${prefix}/data/rundowns/${rundownId}`)).json();
    expect(rundown.entries[delay.id]).toBeUndefined();
    expect(rundown.entries[event.id]).toMatchObject({ timeStart: 3_660_000, timeEnd: 4_260_000, cue: 'A 1.5' });
    expect(rundown.entries[copyId]).toMatchObject({ title: 'first', cue: 'A 1.0' });
  });

  test('refuses what would damage the rundown, or would do nothing', async () => {
    const { rundowns } = await callTool('ontime_create_rundown', { title: 'limits' });
    const rundownId = rundowns.findLast((rundown: { title: string }) => rundown.title === 'limits').id;
    const { created } = await callTool('ontime_batch_create_entries', {
      rundownId,
      entries: [{ title: 'first', timeStart: 3_600_000, duration: 600_000 }],
    });
    const [{ id }] = created;

    const refused = [
      await callTool('ontime_update_entry', { rundownId, id, duration: -600_000 }),
      await callTool('ontime_update_entry', { rundownId, id, timeStart: 90_000_000 }),
      await callTool('ontime_group_entries', { rundownId, ids: [id, id] }),
      await callTool('ontime_create_entry', { rundownId, title: 'second', before: false }),
    ];
    expect(refused.map(({ code }) => code)).toEqual(Array(4).fill('invalid_input'));

    const missing = [
      await callTool('ontime_delete_entries', { rundownId, ids: [id, 'gone'] }),
      await callTool('ontime_batch_update_entries', { rundownId, ids: [id, 'gone'], data: { skip: true } }),
    ];
    expect(missing.map(({ code }) => code)).toEqual(['not_found', 'not_found']);

    const delay = await callTool('ontime_create_entry', { rundownId, type: 'delay', duration: -60_000 });
    expect(delay.error).toBeUndefined();
  });

  test('manages projects by id', async () => {
    const call = async (id: number, name: string, args: Record<string, unknown> = {}) => {
      const result = await request(id, 'tools/call', { name, arguments: args });
      expect(result.isError).not.toBe(true);
      return JSON.parse(result.content[0].text);
    };

    const { files, loadedProjectId } = await call(10, 'ontime_list_projects');
    expect(loadedProjectId).toBe(files.find((file: { id: string }) => file.id === loadedProjectId).id);

    const copy = await call(11, 'ontime_duplicate_project', { id: loadedProjectId, name: 'mcp copy' });
    expect(copy).toEqual({ id: expect.any(String), name: 'mcp copy' });
    expect(copy.id).not.toBe(loadedProjectId);

    const renamed = await call(12, 'ontime_rename_project', { id: copy.id, name: 'mcp renamed' });
    expect(renamed.files.find((file: { id: string }) => file.id === copy.id).name).toBe('mcp renamed');

    const deleted = await call(13, 'ontime_delete_project', { id: copy.id });
    expect(deleted.files.map((file: { id: string }) => file.id)).not.toContain(copy.id);

    const loadedAgain = await call(14, 'ontime_load_project', { id: loadedProjectId });
    expect(loadedAgain.loadedProjectId).toBe(loadedProjectId);

    const refused = await request(15, 'tools/call', {
      name: 'ontime_delete_project',
      arguments: { id: loadedProjectId },
    });
    expect(refused.isError).toBe(true);

    const unnamed = await request(17, 'tools/call', {
      name: 'ontime_rename_project',
      arguments: { id: loadedProjectId },
    });
    expect(unnamed.isError).toBe(true);

    // a long name is refused as it is over http, not cut
    const longName = await request(18, 'tools/call', {
      name: 'ontime_rename_project',
      arguments: { id: loadedProjectId, name: 'x'.repeat(101) },
    });
    expect(longName.isError).toBe(true);

    // a file name is not an id, so a delete never reports success for it
    const notAnId = await request(16, 'tools/call', { name: 'ontime_delete_project', arguments: { id: 'show.json' } });
    expect(notAnId.isError).toBe(true);
  });

  test('translates the custom language, keeping the texts which are not given', async () => {
    const set = (texts: object, force?: boolean) => callTool('ontime_set_custom_language', { texts, force });

    await set({ 'common.now': 'Nu', 'common.next': 'Nästa', 'countdown.save': 'Spara' });
    await set({ 'common.next': null, 'countdown.save': 'Lagra' });
    const { english, custom } = await callTool('ontime_get_custom_language', {});
    expect(custom).toEqual({ 'common.now': 'Nu', 'countdown.save': 'Lagra' });
    expect(english['common.next']).toBe('Next');

    expect((await set({ 'not.a.text': 'x' })).code).toBe('invalid_input');

    // a show on air only changes when the user agrees
    await server.get(`${prefix}/api/start/index/1`);
    expect((await set({ 'common.now': 'Just nu' })).code).toBe('show_running');
    expect((await set({ 'common.now': 'Just nu' }, true)).applied).toBe(true);
    await server.get(`${prefix}/api/stop`);
  });
});

describe('MCP access', () => {
  test.each([undefined, 'write secret'])(
    'there is no read link when the read password is %s',
    async (readPassword) => {
      vi.stubEnv('SESSION_PASSWORD', 'write secret');
      vi.stubEnv('SESSION_READ_PASSWORD', readPassword);
      const server = await startTestServer();
      onTestFinished(async () => {
        await server.stop();
        vi.unstubAllEnvs();
      });

      const link = await server.request('/data/session/url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hashPassword('write secret')}` },
        body: JSON.stringify({
          baseUrl: server.baseUrl,
          path: 'mcp',
          authenticate: true,
          access: 'read',
          lockConfig: false,
          lockNav: false,
        }),
      });
      expect(link.status).toBe(409);
    },
    15_000,
  );

  test('a read token gets the tools which change nothing, and is refused the others', async () => {
    vi.stubEnv('SESSION_PASSWORD', 'write secret');
    vi.stubEnv('SESSION_READ_PASSWORD', 'read secret');
    const server = await startTestServer();
    onTestFinished(async () => {
      await server.stop();
      vi.unstubAllEnvs();
    });

    const post = (token: string | null, method: string, params: Record<string, unknown> = {}) =>
      server.request('/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          'MCP-Protocol-Version': '2025-06-18',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      });
    const readToken = hashPassword('read secret');

    expect((await post(null, 'tools/list')).status).toBe(401);

    const { result: listed } = await (await post(readToken, 'tools/list')).json();
    expect(listed.tools.map((tool: { name: string }) => tool.name)).toContain('ontime_get_rundown');
    expect(
      listed.tools.every((tool: { annotations: { readOnlyHint: boolean } }) => tool.annotations.readOnlyHint),
    ).toBe(true);

    const { result: offered } = await (await post(readToken, 'prompts/list')).json();
    expect(offered.prompts.map((prompt: { name: string }) => prompt.name)).toEqual(['validate_rundown']);

    const update = { name: 'ontime_update_project_info', arguments: { title: 'Changed' } };
    const { result: refused } = await (await post(readToken, 'tools/call', update)).json();
    expect(JSON.parse(refused.content[0].text).code).toBe('read_only');

    const { result: read } = await (await post(readToken, 'tools/call', { name: 'ontime_get_project_info' })).json();
    expect(JSON.parse(read.content[0].text).title).not.toBe('Changed');

    const { result: allowed } = await (await post(hashPassword('write secret'), 'tools/call', update)).json();
    expect(JSON.parse(allowed.content[0].text).title).toBe('Changed');

    const leaking = {
      name: 'ontime_upload_custom_view',
      arguments: { slug: 'leak', html: `<!doctype html><p>${readToken}</p>` },
    };
    const { result: leak } = await (await post(hashPassword('write secret'), 'tools/call', leaking)).json();
    expect(JSON.parse(leak.content[0].text).code).toBe('invalid_input');

    const link = await server.request('/data/session/url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hashPassword('write secret')}` },
      body: JSON.stringify({
        baseUrl: server.baseUrl,
        path: 'mcp',
        authenticate: true,
        access: 'read',
        lockConfig: false,
        lockNav: false,
      }),
    });
    expect(new URL((await link.json()).url).searchParams.get('token')).toBe(readToken);
  }, 15_000);
});
