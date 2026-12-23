import { createDataDir } from './testServer.js';

// each start loads the full server module graph, which takes a few seconds on slower machines
describe('/ready', { timeout: 15_000 }, () => {
  test('answers 503 until the server has started, then the id of the loaded project, which follows a project load', async () => {
    // the server listens before the runtime is initialised, so the probe is sent as soon as it does
    const filePort = process.env.PORT;
    process.env.PORT = '0';
    onTestFinished(() => {
      if (filePort === undefined) delete process.env.PORT;
      else process.env.PORT = filePort;
    });
    const fileDataDir = process.env.ONTIME_DATA;
    process.env.ONTIME_DATA = await createDataDir();
    vi.resetModules();
    let server: typeof import('../server.js');
    let portManager: (typeof import('../classes/port-manager/PortManager.js'))['portManager'];
    try {
      ({ portManager } = await import('../classes/port-manager/PortManager.js'));
      server = await import('../server.js');
    } finally {
      process.env.ONTIME_DATA = fileDataDir;
    }
    const attachServer = portManager.attachServer.bind(portManager);
    let whileStarting: Response | undefined;
    vi.spyOn(portManager, 'attachServer').mockImplementation(async (httpServer) => {
      const port = await attachServer(httpServer);
      whileStarting = await fetch(`http://localhost:${port}/ready`);
      return port;
    });
    await server.initAssets();
    const { serverPort } = await server.startServer();
    onTestFinished(() => server.stopServices(0));
    const ready = () => fetch(`http://localhost:${serverPort}/ready`);

    expect(whileStarting?.status).toBe(503);
    const started = await ready();
    expect(started.status).toBe(200);
    const { projectId } = await started.json();
    expect(projectId).toMatch(/^[0-9a-f-]{36}$/);

    const quick = await fetch(`http://localhost:${serverPort}/data/projects/quick`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project: { title: 'Other' } }),
    });
    expect(quick.status).toBe(200);
    const loaded = await (await ready()).json();
    expect(loaded.projectId).not.toBe(projectId);
    const current = await (await fetch(`http://localhost:${serverPort}/data/projects/current`)).json();
    expect(loaded.projectId).toBe(current.projectId);
  });
});
