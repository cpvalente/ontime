import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { Playback, RuntimeStore } from 'ontime-types';

import { publicFiles } from '../setup/index.js';
import {
  appDataDir,
  createDataDir,
  editorWelcome,
  loadedProject,
  loadFixtureProject,
  startTestServer,
} from './testServer.js';

async function serverPlayback(server: TestServer): Promise<Playback> {
  const { payload }: { payload: RuntimeStore } = await (await server.get('/api/poll')).json();
  return payload.timer.playback;
}

// each start loads the full server module graph, which takes a few seconds on slower machines
describe('welcome dialog', { timeout: 15_000 }, () => {
  test('a first start greets the editor with the demo it loaded', async () => {
    // without app state there is no previous project, as on a first start
    await rm(publicFiles.appState, { force: true });
    const server = await startTestServer();
    onTestFinished(() => server.stop());

    expect(await editorWelcome(server)).toEqual({ dialog: 'welcome', reason: 'first-run', project: 'demo project' });
  });

  test('starting with a chosen project does not greet the editor, and the next start does', async () => {
    const dataDir = await createDataDir();
    vi.stubEnv('START_WITH', 'project');
    onTestFinished(() => void vi.unstubAllEnvs());
    const firstRun = await startTestServer({ dataDir });
    onTestFinished(() => firstRun.stop());
    expect(await editorWelcome(firstRun)).toBeNull();
    await firstRun.stop();

    vi.unstubAllEnvs();
    const secondRun = await startTestServer({ dataDir });
    onTestFinished(() => secondRun.stop());
    expect(await editorWelcome(secondRun)).toMatchObject({ dialog: 'welcome', reason: 'resumed' });
  });

  test('a project loaded before the editor opens is not greeted over', async () => {
    const server = await startTestServer({ dataDir: await createDataDir() });
    onTestFinished(() => server.stop());
    await loadFixtureProject(server, 'allEntryTypes');

    expect(await editorWelcome(server)).toBeNull();
  });

  test('a first start points at the v4 projects when the folder holds a project file', async () => {
    const dataDir = await createDataDir();
    await mkdir(join(dataDir, 'projects'));
    // not a project: the files are never read
    await writeFile(join(dataDir, 'projects', 'my show.json'), 'not json');
    const server = await startTestServer({ dataDir });
    onTestFinished(() => server.stop());

    expect(await editorWelcome(server)).toEqual({
      dialog: 'welcome',
      reason: 'first-run',
      project: 'demo project',
      hasLegacyProjects: true,
    });
  });

  test('a resumed start with only the demo still points at the v4 projects', async () => {
    const dataDir = await createDataDir();
    await mkdir(join(dataDir, 'projects'));
    await writeFile(join(dataDir, 'projects', 'my show.json'), '{}');
    const firstRun = await startTestServer({ dataDir });
    onTestFinished(() => firstRun.stop());
    await firstRun.stop();

    const secondRun = await startTestServer({ dataDir });
    onTestFinished(() => secondRun.stop());

    expect(await editorWelcome(secondRun)).toEqual({
      dialog: 'welcome',
      reason: 'resumed',
      project: 'demo project',
      hasLegacyProjects: true,
    });
  });

  test('a first start without v4 projects does not point at them', async () => {
    const dataDir = await createDataDir();
    await mkdir(join(dataDir, 'projects'));
    const server = await startTestServer({ dataDir });
    onTestFinished(() => server.stop());

    expect(await editorWelcome(server)).toEqual({ dialog: 'welcome', reason: 'first-run', project: 'demo project' });
  });

  test('a container stopped and started again with the show stopped greets the editor back', async () => {
    const firstRun = await startTestServer();
    onTestFinished(() => firstRun.stop());
    const { name: project } = await loadedProject(firstRun);
    await firstRun.get('/api/start/index/1');
    expect(await serverPlayback(firstRun)).toBe(Playback.Play);
    await firstRun.get('/api/stop');
    expect(await serverPlayback(firstRun)).toBe(Playback.Stop);
    // exit code 3 is a container shutdown, it keeps the restore point
    await firstRun.stop(3);

    const secondRun = await startTestServer();
    onTestFinished(() => secondRun.stop());

    expect(await editorWelcome(secondRun)).toEqual({ dialog: 'welcome', reason: 'resumed', project });
  });

  test('a container stopped and started again mid-show does not interrupt the show', async () => {
    const firstRun = await startTestServer();
    onTestFinished(() => firstRun.stop());
    await firstRun.get('/api/start/index/1');
    expect(await serverPlayback(firstRun)).toBe(Playback.Play);
    await firstRun.stop(3);

    const secondRun = await startTestServer();
    onTestFinished(() => secondRun.stop());

    expect(await editorWelcome(secondRun)).toBeNull();
  });

  test('a project whose file cannot be read is replaced, and the editor is told, even with the dialog turned off', async () => {
    const firstRun = await startTestServer();
    onTestFinished(() => firstRun.stop());
    await firstRun.send('POST', '/data/session/welcome-dialog', { show: false });
    const { id, name } = await loadedProject(firstRun);
    await firstRun.stop();

    await writeFile(join(appDataDir(), 'projects', id, 'project.json'), '{ not json');

    const secondRun = await startTestServer();
    onTestFinished(() => secondRun.stop());

    expect(await editorWelcome(secondRun)).toEqual({
      dialog: 'welcome',
      reason: 'recovered',
      project: (await loadedProject(secondRun)).name,
      // the file is not listed, its name is still beside it
      failedProject: name,
    });
  });

  test('starting with a chosen project still tells the editor that the last one could not be loaded', async () => {
    const dataDir = await createDataDir();
    const firstRun = await startTestServer({ dataDir });
    onTestFinished(() => firstRun.stop());
    const { id, name } = await loadedProject(firstRun);
    await firstRun.stop();
    await writeFile(join(appDataDir(dataDir), 'projects', id, 'project.json'), '{ not json');

    vi.stubEnv('START_WITH', 'project');
    onTestFinished(() => void vi.unstubAllEnvs());
    const secondRun = await startTestServer({ dataDir });
    onTestFinished(() => secondRun.stop());

    expect(await editorWelcome(secondRun)).toMatchObject({ reason: 'recovered', failedProject: name });
  });

  test('loading another project still tells the editor that the last one could not be loaded', async () => {
    const dataDir = await createDataDir();
    const firstRun = await startTestServer({ dataDir });
    onTestFinished(() => firstRun.stop());
    const { id, name } = await loadedProject(firstRun);
    await firstRun.stop();
    await writeFile(join(appDataDir(dataDir), 'projects', id, 'project.json'), '{ not json');

    const secondRun = await startTestServer({ dataDir });
    onTestFinished(() => secondRun.stop());
    await loadFixtureProject(secondRun, 'allEntryTypes');

    expect(await editorWelcome(secondRun)).toMatchObject({ reason: 'recovered', failedProject: name });
  });

  test('a project whose folder is gone is replaced, and the editor is told without a project name', async () => {
    const firstRun = await startTestServer();
    onTestFinished(() => firstRun.stop());
    const { id } = await loadedProject(firstRun);
    await firstRun.stop();

    await rm(join(appDataDir(), 'projects', id), { recursive: true });

    const secondRun = await startTestServer();
    onTestFinished(() => secondRun.stop());

    expect(await editorWelcome(secondRun)).toEqual({
      dialog: 'welcome',
      reason: 'recovered',
      project: (await loadedProject(secondRun)).name,
      failedProject: '',
    });
  });

  test('the startup preference is saved, and turned off hides the dialog on the next start', async () => {
    const firstRun = await startTestServer();
    onTestFinished(() => firstRun.stop());
    await firstRun.send('POST', '/data/session/welcome-dialog', { show: false });
    expect(await (await firstRun.get('/data/session/welcome-dialog')).json()).toEqual({ show: false });
    await firstRun.stop();

    const secondRun = await startTestServer();
    onTestFinished(() => secondRun.stop());

    expect(await editorWelcome(secondRun)).toBeNull();
  });
});
