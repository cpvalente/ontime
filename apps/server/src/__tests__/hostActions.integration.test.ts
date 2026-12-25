import { join } from 'node:path';

import { appDataDir, loadedProject, startTestServer } from './testServer.js';

/** starts a server as the desktop app does, recording what it is asked to do */
async function startDesktopServer() {
  const server = await startTestServer();
  onTestFinished(() => server.stop());
  // the module of this server, startTestServer loads a fresh graph
  const { setHostActions } = await import('../services/host-service/host.service.js');
  const shutdown = vi.fn();
  const showFolder = vi.fn();
  setHostActions({ shutdown, showFolder });
  return { server, shutdown, showFolder };
}

describe('host actions', { timeout: 15_000 }, () => {
  test('a shutdown request is answered before the server is asked to stop', async () => {
    const { server, shutdown } = await startDesktopServer();
    const response = await server.send('POST', '/data/session/shutdown');
    expect(response.status).toBe(202);
    await vi.waitFor(() => expect(shutdown).toHaveBeenCalledOnce());
  });

  test('the desktop app shows the folder of a project, and nothing for one which does not exist', async () => {
    const { server, showFolder } = await startDesktopServer();
    const { id } = await loadedProject(server);

    expect((await server.send('POST', `/data/projects/${id}/show-folder`)).status).toBe(204);
    expect(showFolder).toHaveBeenCalledExactlyOnceWith(join(appDataDir(), 'projects', id));

    const missing = '3f2c9a52-7d1e-4b6a-9c3d-0e5f8a1b2c4d';
    expect((await server.send('POST', `/data/projects/${missing}/show-folder`)).status).toBe(404);
    expect(showFolder).toHaveBeenCalledOnce();
  });

  test('a server outside the desktop app does not offer to show folders', async () => {
    const server = await startTestServer();
    onTestFinished(() => server.stop());
    const { id } = await loadedProject(server);

    expect(await (await server.get('/data/session/info')).json()).toMatchObject({ canShowFolders: false });
    expect((await server.send('POST', `/data/projects/${id}/show-folder`)).status).toBe(409);
  });
});
