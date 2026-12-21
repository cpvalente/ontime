import { writeFileSync } from 'node:fs';

import { RefetchKey } from 'ontime-types';

import { initRundown } from '../../../api-data/rundown/rundown.service.js';
import { getDataProvider, getLoadedProjectId } from '../../../classes/data-provider/DataProvider.js';
import { makeNewProject } from '../../../models/dataModel.js';
import { auxTimerService } from '../../aux-timer-service/auxTimer.service.js';
import { notifyChange } from '../../change-service/change.service.js';
import { ProjectInUse } from '../project.errors.js';
import {
  deleteProjectFile,
  getCurrentProject,
  getLoadedProjectPaths,
  importProject,
  loadProjectFile,
  patchCurrentProject,
  renameProjectFile,
} from '../project.service.js';
import { projectStore } from '../project.store.js';

vi.mock('../../change-service/change.service.js', () => ({ notifyChange: vi.fn() }));

vi.mock('../../../api-data/rundown/rundown.service.js', () => ({
  initRundown: vi.fn().mockResolvedValue(undefined),
}));

async function addProject(name: string) {
  return importProject({ data: makeNewProject() }, { name, newIdentity: true });
}

/** holds the rundown of a load, so a second request can arrive while the first is switching */
function holdNextRundown() {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  vi.mocked(initRundown).mockImplementationOnce(() => held);
  return release;
}

beforeEach(() => {
  vi.mocked(notifyChange).mockClear();
  vi.mocked(initRundown).mockClear();
});

describe('merging view settings', () => {
  it('turns the CSS override on only for a project which has CSS of its own', async () => {
    const project = await addProject('merge styles');
    await loadProjectFile(project.id);

    await patchCurrentProject({ viewSettings: { overrideStyles: true } });
    expect(getDataProvider().getViewSettings().overrideStyles).toBe(false);

    writeFileSync(getLoadedProjectPaths().css, ':root {}');
    await patchCurrentProject({ viewSettings: { overrideStyles: true } });
    expect(getDataProvider().getViewSettings().overrideStyles).toBe(true);
  });
});

describe('switching projects', () => {
  it('ends on the last project when loads overlap', async () => {
    const first = await addProject('overlap first');
    const second = await addProject('overlap second');
    const release = holdNextRundown();

    const loadFirst = loadProjectFile(first.id);
    const loadSecond = loadProjectFile(second.id);
    // the second load waits for the first, which is still starting its rundown but already answers for its files
    await vi.waitFor(() => expect(initRundown).toHaveBeenCalledTimes(1));
    expect(getLoadedProjectId()).toBe(first.id);

    release();
    await Promise.all([loadFirst, loadSecond]);

    expect(getLoadedProjectId()).toBe(second.id);
    expect((await getCurrentProject()).id).toBe(second.id);
    expect(getLoadedProjectPaths()?.folder).toBe(projectStore.paths(second.id).folder);
  });

  it('refuses to delete the project which is being loaded', async () => {
    const incoming = await addProject('incoming');
    const release = holdNextRundown();

    const loading = loadProjectFile(incoming.id);
    await vi.waitFor(() => expect(initRundown).toHaveBeenCalledTimes(1));
    const deleting = deleteProjectFile(incoming.id);
    const refused = expect(deleting).rejects.toThrow(ProjectInUse);
    release();
    await loading;
    await refused;

    expect(projectStore.get(incoming.id)).toBeDefined();
    expect(getLoadedProjectId()).toBe(incoming.id);
  });

  it('deletes a project which a load in progress is leaving', async () => {
    const outgoing = await addProject('outgoing');
    const incoming = await addProject('replacement');
    await loadProjectFile(outgoing.id);
    const release = holdNextRundown();

    const loading = loadProjectFile(incoming.id);
    const deleting = deleteProjectFile(outgoing.id);
    await vi.waitFor(() => expect(initRundown).toHaveBeenCalledTimes(1));
    release();
    await Promise.all([loading, deleting]);

    expect(projectStore.get(outgoing.id)).toBeUndefined();
    expect(getLoadedProjectId()).toBe(incoming.id);
  });

  it('renames the loaded project after the switch in progress, and the id stays the loaded one', async () => {
    const first = await addProject('rename during');
    const release = holdNextRundown();

    const loading = loadProjectFile(first.id);
    await vi.waitFor(() => expect(initRundown).toHaveBeenCalledTimes(1));
    const renaming = renameProjectFile(first.id, 'renamed during');
    release();
    await Promise.all([loading, renaming]);

    expect(projectStore.get(first.id)?.name).toBe('renamed during');
    expect(await getCurrentProject()).toEqual({ id: first.id, name: 'renamed during' });
  });

  it('tells clients to refetch everything when the rundown fails after the switch, and keeps the switch', async () => {
    const target = await addProject('rundown fails');
    vi.mocked(initRundown).mockRejectedValueOnce(new Error('Rundown cannot start'));

    await expect(loadProjectFile(target.id)).rejects.toThrow('Rundown cannot start');

    expect(notifyChange).toHaveBeenCalledWith(RefetchKey.All);
    expect(getLoadedProjectId()).toBe(target.id);
  });

  it('tells clients to refetch once when something after the switch fails, and not when it succeeds', async () => {
    const target = await addProject('aux fails');
    const loadNames = vi.spyOn(auxTimerService, 'loadNames').mockImplementationOnce(() => {
      throw new Error('Names fail');
    });

    await expect(loadProjectFile(target.id)).rejects.toThrow('Names fail');
    expect(vi.mocked(notifyChange).mock.calls.filter(([key]) => key === RefetchKey.All)).toHaveLength(1);
    expect(getLoadedProjectId()).toBe(target.id);

    vi.mocked(notifyChange).mockClear();
    await loadProjectFile(target.id);
    expect(notifyChange).not.toHaveBeenCalledWith(RefetchKey.All);
    loadNames.mockRestore();
  });

  it('applies a patch after the switch in progress', async () => {
    const target = await addProject('patch during');
    const release = holdNextRundown();

    const loading = loadProjectFile(target.id);
    await vi.waitFor(() => expect(initRundown).toHaveBeenCalledTimes(1));
    vi.mocked(notifyChange).mockClear();
    const patching = patchCurrentProject({});
    await new Promise((resolve) => setTimeout(resolve, 50));
    // the patch has not run on half of a switch
    expect(notifyChange).not.toHaveBeenCalledWith(RefetchKey.All);

    release();
    await Promise.all([loading, patching]);
    expect(notifyChange).toHaveBeenCalledWith(RefetchKey.All);
  });

  it('a load which fails to start does not stop the next one', async () => {
    const broken = await addProject('queue broken');
    const next = await addProject('queue next');
    vi.mocked(initRundown).mockRejectedValueOnce(new Error('Rundown cannot start'));

    const failing = loadProjectFile(broken.id);
    const following = loadProjectFile(next.id);

    await expect(failing).rejects.toThrow('Rundown cannot start');
    await expect(following).resolves.toEqual({ id: next.id, name: 'queue next' });
    expect(getLoadedProjectId()).toBe(next.id);
  });
});
