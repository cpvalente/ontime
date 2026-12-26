import { request } from 'node:http';

import { MessageTag } from 'ontime-types';
import { WebSocket } from 'ws';

import { hashPassword } from '../utils/hash.js';
import { type TestServer, createDataDir, startTestServer } from './testServer.js';

/** what a browser sends for a sandboxed page, a custom view or not */
const sandboxed = { Origin: 'null', 'Sec-Fetch-Site': 'cross-site' };
const writeToken = hashPassword('write secret');
const readToken = hashPassword('read secret');
const loggedIn = (token: string) => ({ Cookie: `token=${encodeURIComponent(JSON.stringify({ token }))}` });
const passwords = { SESSION_PASSWORD: 'write secret', SESSION_READ_PASSWORD: 'read secret' };

async function start(env: Record<string, string>, dataDir?: string): Promise<TestServer> {
  Object.assign(process.env, env);
  try {
    const server = await startTestServer({ dataDir: dataDir ?? (await createDataDir()) });
    onTestFinished(() => server.stop());
    return server;
  } finally {
    for (const key of Object.keys(env)) delete process.env[key];
  }
}

/** fetch does not send the Sec-Fetch headers it is given */
function get(server: TestServer, path: string, headers: Record<string, string> = {}, method = 'GET') {
  return new Promise<{ status?: number; headers: Record<string, unknown>; body: string }>((resolve, reject) => {
    const req = request(`${server.baseUrl}${path}`, { headers, method }, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject).end();
  });
}

async function getViewToken(server: TestServer, headers: Record<string, string> = {}, query = ''): Promise<string> {
  const page = await get(server, `/external/demo/${query}`, headers);
  return /window\.ontimeToken = '([\w-]+)'/.exec(page.body)?.[1] ?? '';
}

/** what a socket may do, or the code it is closed with */
function connect(server: TestServer, query: string, headers: Record<string, string>): Promise<string | number> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`${server.socketUrl}${query}`, { headers });
    socket.on('error', reject);
    socket.on('close', (code) => resolve(code));
    socket.on('message', (data) => {
      const { tag, payload } = JSON.parse(data.toString());
      if (tag !== MessageTag.ClientInit) return;
      resolve(payload.access);
      socket.close();
    });
  });
}

/** what a sandboxed page may do with a token */
async function rightsOf(server: TestServer, token: string, headers: Record<string, string> = {}) {
  const from = { ...sandboxed, ...headers };
  return {
    socket: await connect(server, `?token=${token}`, { Origin: 'null', ...headers }),
    data: (await get(server, `/data/project-data?token=${token}`, from)).status,
    command: (await get(server, `/api/version?token=${token}`, from)).status,
  };
}

const write = { socket: 'write', data: 200, command: 202 };
const read = { socket: 'read', data: 200, command: 403 };
const refused = { socket: 1008, data: 401, command: 401 };

describe('pages on other sites, and custom views', { timeout: 20_000 }, () => {
  test('a page saved from the browser is not stored with its token', async () => {
    const server = await start(passwords);
    const upload = (html: string) => {
      const body = new FormData();
      body.append('indexHtml', new Blob([html], { type: 'text/html' }), 'index.html');
      const headers = { Authorization: `Bearer ${writeToken}` };
      return fetch(`${server.baseUrl}/data/custom-views/saved/upload`, { method: 'POST', headers, body });
    };

    const served = await get(server, '/external/demo/', loggedIn(writeToken));
    const saved = await upload(served.body);
    expect(saved.status).toBe(422);
    expect((await saved.json()).message).toContain('window.ontimeToken');

    const download = await get(server, '/data/custom-views/demo/download', loggedIn(writeToken));
    expect((await upload(download.body)).status).toBe(201);
  });

  test('a view has the rights of the login which opens it', async () => {
    const server = await start(passwords);

    expect(await rightsOf(server, await getViewToken(server, loggedIn(writeToken)))).toEqual(write);
    expect(await rightsOf(server, await getViewToken(server, loggedIn(readToken)))).toEqual(read);
  });

  test('a view opened from a read link reads, also in a browser logged in to write', async () => {
    const server = await start(passwords);

    const token = await getViewToken(server, loggedIn(writeToken), `?token=${readToken}`);

    expect(await rightsOf(server, token, loggedIn(writeToken))).toEqual(read);
  });

  test('another site has no rights, whatever the browser is logged in to', async () => {
    const server = await start(passwords);

    for (const Origin of ['null', 'https://other.example']) {
      expect(await rightsOf(server, '', { ...loggedIn(writeToken), Origin })).toEqual(refused);
      expect(await rightsOf(server, 'guess', { ...loggedIn(writeToken), Origin })).toEqual(refused);
    }
    expect((await get(server, '/mcp', { ...sandboxed, ...loggedIn(writeToken) }, 'POST')).status).toBe(401);
  });

  test('a view may ask for data with the token in a header, which the browser checks first', async () => {
    const server = await start(passwords);
    const token = await getViewToken(server, loggedIn(readToken));

    const preflight = await get(
      server,
      '/data/project-data',
      { ...sandboxed, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' },
      'OPTIONS',
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers['access-control-allow-headers']).toBe('authorization');
    const response = await get(server, '/data/project-data', { ...sandboxed, Authorization: `Bearer ${token}` });
    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBe('*');
  });

  test('the token of a view outlives a restart, and not a change of password', async () => {
    const dataDir = await createDataDir();
    const first = await start(passwords, dataDir);
    const token = await getViewToken(first, loggedIn(writeToken));
    await first.stop();

    const second = await start(passwords, dataDir);
    expect(await rightsOf(second, token)).toEqual(write);
    await second.stop();

    const third = await start({ SESSION_PASSWORD: 'new secret' }, dataDir);
    expect(await rightsOf(third, token)).toEqual(refused);
  });
});
