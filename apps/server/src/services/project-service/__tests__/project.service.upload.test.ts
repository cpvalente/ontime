import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { initRundown } from '../../../api-data/rundown/rundown.service.js';
import { getDataProvider, initPersistence } from '../../../classes/data-provider/DataProvider.js';
import { makeNewProject, makeProjectId } from '../../../models/dataModel.js';
import { publicDir } from '../../../setup/index.js';
import { setLastLoaded } from '../../app-state-service/appState.service.js';
import { getCurrentProject, initialiseProject, loadDemoProject, loadUploadedProject } from '../project.service.js';
import { projectStore } from '../project.store.js';

vi.mock('../../../classes/data-provider/DataProvider.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../classes/data-provider/DataProvider.js')>();
  return { ...actual, initPersistence: vi.fn(actual.initPersistence) };
});

vi.mock('../../../api-data/rundown/rundown.service.js', () => ({
  initRundown: vi.fn().mockRejectedValue(new Error('Rundown cannot start')),
}));

describe('loadUploadedProject()', () => {
  it('removes a project which fails before the switch, and stays on the loaded project', async () => {
    vi.mocked(initRundown).mockResolvedValueOnce(undefined);
    const loaded = await loadDemoProject();
    const before = projectStore.list();
    const uploadPath = join(publicDir.projectsDir, '..', 'fails-early.json');
    writeFileSync(uploadPath, JSON.stringify(makeNewProject()));
    // the switch saves the loaded project first, which is what fails
    vi.mocked(initPersistence).mockRejectedValueOnce(new Error('disk full'));

    await expect(loadUploadedProject(uploadPath, 'fails early.json')).rejects.toThrow('disk full');

    expect(projectStore.list()).toEqual(before);
    expect(readdirSync(publicDir.projectsDir)).toEqual(before.map((entry) => entry.id));
    expect((await getCurrentProject()).id).toBe(loaded.id);
  });

  it('keeps a project which fails after the switch, on one project in the store, the data provider and the state', async () => {
    const uploadPath = join(publicDir.projectsDir, '..', 'upload.json');
    writeFileSync(uploadPath, JSON.stringify(makeNewProject()));

    await expect(loadUploadedProject(uploadPath, 'fails to load.json')).rejects.toThrow('Rundown cannot start');

    // the data provider points at the file, so the project and its entry stay
    const entry = projectStore.list().find((entry) => entry.name === 'fails to load');
    expect(entry).toBeDefined();
    expect(existsSync(projectStore.paths(entry!.id).file)).toBe(true);
    expect(getDataProvider().getProjectId()).toBe(entry!.id);
    expect((await getCurrentProject()).id).toBe(entry!.id);
    expect(existsSync(uploadPath)).toBe(false);
  });
});

describe('initialiseProject()', () => {
  it('falls back to a new project when the resumed project fails after the switch, and leaves its file in place', async () => {
    const uploadPath = join(publicDir.projectsDir, '..', 'resume.json');
    writeFileSync(uploadPath, JSON.stringify(makeNewProject()));
    await expect(loadUploadedProject(uploadPath, 'fails on start.json')).rejects.toThrow('Rundown cannot start');
    const failed = projectStore.list().find((entry) => entry.name === 'fails on start')!;
    await setLastLoaded(failed.id);

    // the resumed project fails after the switch, the new project starts
    vi.mocked(initRundown).mockRejectedValueOnce(new Error('Rundown cannot start')).mockResolvedValueOnce(undefined);
    const startup = await initialiseProject();

    expect(startup).toMatchObject({ reason: 'recovered', failedProject: 'fails on start' });
    // the file is not the problem: it stays in the projects folder and the store
    expect(existsSync(projectStore.paths(failed.id).file)).toBe(true);
    expect(projectStore.get(failed.id)).toBeDefined();
    // the server is on one project, the new one
    const loadedId = getDataProvider().getProjectId();
    expect(loadedId).not.toBe(failed.id);
    expect((await getCurrentProject()).id).toBe(loadedId);
  });

  it('starts a new project and reports no project name when the last loaded id has no entry', async () => {
    await setLastLoaded(makeProjectId());
    vi.mocked(initRundown).mockResolvedValueOnce(undefined);

    const startup = await initialiseProject();

    expect(startup).toMatchObject({ reason: 'recovered', failedProject: '' });
  });
});
