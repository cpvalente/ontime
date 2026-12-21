import { mkdtemp } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { type DatabaseModel, MessageTag, type ProjectFileListResponse, type Rundown } from 'ontime-types';

import { getAppDataPath } from '../setup/dataPaths.js';
import { type FixtureProjectName, fixtureProjects } from './fixtures/projects/index.js';

interface TestServerOptions {
  /** data folder for this server, the test file's data folder by default */
  dataDir?: string;
}

/**
 * Starts a real Ontime server in-process, on a free port, against the test file's data folder
 * Every call loads a fresh module graph, so starting again after stop() behaves like an app restart
 * Servers with different data folders can run side by side, each with its own module graph
 */
export async function startTestServer({ dataDir }: TestServerOptions = {}) {
  process.env.PORT = '0';
  const fileDataDir = process.env.ONTIME_DATA;
  // the data folder is resolved once, when the setup module loads
  if (dataDir) process.env.ONTIME_DATA = dataDir;
  vi.resetModules();

  let server: typeof import('../server.js');
  try {
    server = await import('../server.js');
  } finally {
    if (fileDataDir === undefined) delete process.env.ONTIME_DATA;
    else process.env.ONTIME_DATA = fileDataDir;
  }
  // routes which load on first request would otherwise load in the module graph of the latest start
  await server.loadLazyRoutes();
  await server.initAssets();
  const { serverPort } = await server.startServer();
  const baseUrl = `http://localhost:${serverPort}`;
  let stopped: Promise<void> | undefined;

  return {
    baseUrl,
    /** shuts down as the app would with this exit code, 0 by default, safe to call more than once */
    stop: (exitCode = 0) => (stopped ??= server.stopServices(exitCode)),
    socketUrl: `ws://localhost:${serverPort}/ws`,
    get: (path: string) => fetch(`${baseUrl}${path}`),
    /** for requests which are not JSON, such as file uploads */
    request: (path: string, init: RequestInit) => fetch(`${baseUrl}${path}`, init),
    send: (method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown) =>
      fetch(`${baseUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
  };
}

export type TestServer = Awaited<ReturnType<typeof startTestServer>>;

/** the rundown the server has loaded */
export async function currentRundown(server: TestServer): Promise<Rundown> {
  return (await server.get('/data/rundowns/current')).json();
}

/** the folder v5 keeps its files in, inside a data folder (the test file's by default) */
export function appDataDir(dataDir = process.env.ONTIME_DATA!): string {
  return getAppDataPath(process.platform, { ONTIME_DATA: dataDir });
}

/** creates an empty data folder for another server, next to the test file's and removed with it */
export function createDataDir(): Promise<string> {
  return mkdtemp(join(dirname(process.env.ONTIME_DATA!), 'data-'));
}

/**
 * Uploads a project file and loads it, as importing a project file in the app does
 * A file with the name of an existing project replaces it
 */
export async function uploadProject(server: TestServer, project: DatabaseModel, fileName: string): Promise<void> {
  const body = new FormData();
  body.append('project', new Blob([JSON.stringify(project)], { type: 'application/json' }), `${fileName}.json`);
  const response = await server.request('/data/db/upload', { method: 'POST', body });
  if (response.status !== 201) {
    throw new Error(`Project ${fileName} did not load: ${response.status} ${await response.text()}`);
  }
}

/** loads a project from fixtures/projects, by default into a file of the same name */
export function loadFixtureProject(server: TestServer, name: FixtureProjectName, fileName: string = name) {
  return uploadProject(server, fixtureProjects[name], fileName);
}

/**
 * Connects an editor, and resolves with the welcome dialog the server greets it with
 * Resolves null without one, the server sends the client list after any welcome
 */
export async function editorWelcome(server: TestServer): Promise<unknown> {
  const socket = new WebSocket(server.socketUrl);
  onTestFinished(() => socket.close());
  const welcome = new Promise((resolve) => {
    socket.addEventListener('message', (event) => {
      const { tag, payload } = JSON.parse(String(event.data));
      if (tag === MessageTag.Dialog) resolve(payload);
      // the list which follows the path change, any welcome came before it
      const clients: { path?: string }[] = tag === MessageTag.ClientList ? Object.values(payload) : [];
      if (clients.some((client) => client.path === '/editor')) resolve(null);
    });
  });
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  socket.send(JSON.stringify({ tag: MessageTag.ClientSetPath, payload: '/editor' }));
  return welcome;
}

/** the project the server has loaded, by its id and its name */
export async function loadedProject(server: TestServer): Promise<{ id: string; name: string }> {
  const { files, loadedProjectId }: ProjectFileListResponse = await (await server.get('/data/db/all')).json();
  const loaded = files.find((file) => file.id === loadedProjectId);
  if (!loaded) throw new Error('No project is loaded');
  return { id: loaded.id, name: loaded.name };
}
