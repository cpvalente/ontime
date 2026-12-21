import { OntimeView, type TeleprompterSettings } from 'ontime-types';
import { Mock } from 'vitest';

import { parseDatabaseModel } from '../../../api-data/db/db.parser.js';
import { makeOntimeDelay, makeOntimeEvent, makeRundown } from '../../../api-data/rundown/__mocks__/rundown.mocks.js';
import { rundownCache } from '../../../api-data/rundown/rundown.dao.js';
import { initRundown } from '../../../api-data/rundown/rundown.service.js';
import {
  getDataProvider,
  getFileToRead,
  getLoadedProjectId,
  initPersistence,
} from '../../../classes/data-provider/DataProvider.js';
import { InvalidInputError } from '../../../middleware/errors.js';
import { makeNewProject } from '../../../models/dataModel.js';
import { statIfExists } from '../../../utils/fileManagement.js';
import { auxTimerService } from '../../aux-timer-service/auxTimer.service.js';
import { applyTeleprompterSettings } from '../../teleprompter-service/teleprompter.service.js';
import { ProjectInUse, ProjectNotFound } from '../project.errors.js';
import {
  deleteProjectFile,
  duplicateProjectFile,
  getProjectFileToRead,
  loadProjectFile,
  patchCurrentProject,
  readProjectFile,
  renameProjectFile,
} from '../project.service.js';
import { projectStore } from '../project.store.js';
import { parseJsonFile } from '../project.utils.js';

vi.mock('../../app-state-service/appState.service.js', () => ({
  getLastLoaded: vi.fn(),
  setLastLoaded: vi.fn(),
}));

vi.mock('../../../utils/fileManagement.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../utils/fileManagement.js')>()),
  statIfExists: vi.fn(),
}));

vi.mock('../project.utils.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../project.utils.js')>()),
  parseJsonFile: vi.fn(),
}));

vi.mock('../project.store.js', () => ({
  projectStore: {
    paths: vi.fn((id: string) => ({ file: `/projects/${id}/project.json` })),
    get: vi.fn(),
    add: vi.fn(),
    rename: vi.fn(),
    remove: vi.fn(),
    forget: vi.fn(),
    backUp: vi.fn(),
    scan: vi.fn(),
    list: vi.fn(() => []),
  },
}));

const showEntry = {
  id: 'a0a0a0a0-0000-4000-8000-000000000001',
  name: 'show',
  title: '',
  revision: 0,
  updatedAt: '',
};

vi.mock('../../../api-data/db/db.parser.js', () => ({
  parseDatabaseModel: vi.fn(),
}));

vi.mock('../../../api-data/rundown/rundown.service.js', () => ({
  initRundown: vi.fn(),
}));

vi.mock('../../../classes/data-provider/DataProvider.js', () => ({
  initPersistence: vi.fn(),
  getDataProvider: vi.fn(),
  getFileToRead: vi.fn(),
  getLoadedProjectId: vi.fn(),
}));

vi.mock('../../runtime-service/runtime.service.js', () => ({
  runtimeService: { stop: vi.fn() },
}));

vi.mock('../../aux-timer-service/auxTimer.service.js', () => ({
  auxTimerService: { loadNames: vi.fn() },
}));

vi.mock('../../teleprompter-service/teleprompter.service.js', () => ({
  applyTeleprompterSettings: vi.fn(),
}));

const unknownId = 'a0a0a0a0-0000-4000-8000-0000000000ff';

/** the store knows the show, whose file is on disk */
function storeHoldsShow() {
  (projectStore.get as Mock).mockImplementation((id: string) => (id === showEntry.id ? showEntry : undefined));
  (statIfExists as Mock).mockResolvedValue({});
}

/**
 * tests only assert errors since the
 * controller depend on these to send the right responses
 */
describe('a project which is not in the store', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (projectStore.get as Mock).mockReturnValue(undefined);
  });

  it.each([
    ['is not duplicated', () => duplicateProjectFile(unknownId, 'doesnt matter')],
    ['is not renamed', () => renameProjectFile(unknownId, 'doesnt matter')],
    ['is not loaded', () => loadProjectFile(unknownId)],
    ['is not read', () => readProjectFile(unknownId)],
  ])('%s, it is not found', async (_, action) => {
    await expect(action()).rejects.toThrow(ProjectNotFound);
  });
});

describe('a project whose file is gone', () => {
  it('is not found, and its entry is dropped from the store', async () => {
    storeHoldsShow();
    (statIfExists as Mock).mockResolvedValue(null);

    await expect(getProjectFileToRead(showEntry.id)).rejects.toThrow(ProjectNotFound);

    expect(projectStore.forget).toHaveBeenCalledWith(showEntry.id);
  });
});

describe('a project removed while it is read', () => {
  it('is not found, with no server path in the error', async () => {
    storeHoldsShow();
    (parseJsonFile as Mock).mockRejectedValueOnce(
      Object.assign(new Error('ENOENT /srv/x/project.json'), { code: 'ENOENT' }),
    );

    await expect(readProjectFile(showEntry.id)).rejects.toThrow(ProjectNotFound);
  });
});

describe('deleteProjectFile', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (projectStore.get as Mock).mockReturnValue(undefined);
  });

  it('is not found for a project which is not in the store', async () => {
    await expect(deleteProjectFile(unknownId)).rejects.toThrow(ProjectNotFound);

    expect(projectStore.remove).not.toHaveBeenCalled();
  });

  it('refuses an id which is not a project id, so a file name is never taken for a deleted project', async () => {
    await expect(deleteProjectFile('show')).rejects.toThrow(InvalidInputError);
  });

  it('removes a project which is not loaded', async () => {
    storeHoldsShow();

    await deleteProjectFile(showEntry.id);

    expect(projectStore.remove).toHaveBeenCalledWith(showEntry.id);
  });

  it('cannot be deleted while it is the loaded project', async () => {
    storeHoldsShow();
    vi.mocked(getLoadedProjectId).mockReturnValueOnce(showEntry.id);

    await expect(deleteProjectFile(showEntry.id)).rejects.toThrow(ProjectInUse);

    expect(projectStore.remove).not.toHaveBeenCalled();
  });
});

describe('loadProjectFile', () => {
  it('applies the aux timer names of the loaded project', async () => {
    // the aux timers are long lived singletons, so loading a project must push the new names onto them
    // otherwise the editor and views keep showing the previous project's names
    const rundown = { id: 'default', title: '', order: [], flatOrder: [], entries: {}, revision: 0 };
    storeHoldsShow();
    (parseJsonFile as Mock).mockResolvedValue({});
    (parseDatabaseModel as Mock).mockReturnValue({
      data: {
        rundowns: { default: rundown },
        customFields: [],
        settings: { auxTimerNames: ['Speaker', 'Break', 'Q&A'] },
      },
      migrated: false,
      errors: [],
    });

    await loadProjectFile(showEntry.id);

    expect(auxTimerService.loadNames).toHaveBeenCalledWith(['Speaker', 'Break', 'Q&A']);
    expect(initRundown).toHaveBeenCalled();
  });

  it('loads the project under the id the store has for it', async () => {
    // a migration which drops the id would otherwise leave the loaded project with an id the store does not know
    const rundown = { id: 'default', title: '', order: [], flatOrder: [], entries: {}, revision: 0 };
    storeHoldsShow();
    (parseJsonFile as Mock).mockResolvedValue({});
    (parseDatabaseModel as Mock).mockReturnValue({
      data: {
        projectId: 'another-id',
        rundowns: { default: rundown },
        customFields: [],
        settings: { auxTimerNames: ['', '', ''] },
      },
      migrated: false,
      errors: [],
    });

    await loadProjectFile(showEntry.id);

    expect(initPersistence).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ projectId: showEntry.id }),
    );
  });

  it('backs up a project which needs converting before it loads, without renaming it', async () => {
    const rundown = { id: 'default', title: '', order: [], flatOrder: [], entries: {}, revision: 0 };
    storeHoldsShow();
    (parseJsonFile as Mock).mockResolvedValue({});
    (parseDatabaseModel as Mock).mockReturnValue({
      data: { rundowns: { default: rundown }, customFields: [], settings: { auxTimerNames: ['', '', ''] } },
      migrated: true,
      errors: [],
    });
    (projectStore.backUp as Mock).mockResolvedValue(undefined);
    vi.clearAllMocks();

    await expect(loadProjectFile(showEntry.id)).resolves.toEqual({ id: showEntry.id, name: 'show' });

    expect(projectStore.rename).not.toHaveBeenCalled();
    expect(projectStore.backUp).toHaveBeenCalledExactlyOnceWith(showEntry.id);
    expect(initPersistence).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ projectId: showEntry.id }),
    );

    // without the copy the original would be lost, so the project stays as it is
    vi.mocked(initPersistence).mockClear();
    (projectStore.backUp as Mock).mockRejectedValueOnce(new Error('disk full'));
    await expect(loadProjectFile(showEntry.id)).rejects.toThrow('disk full');
    expect(initPersistence).not.toHaveBeenCalled();
  });

  describe('a project which loads with errors', () => {
    const rundown = { id: 'default', title: '', order: [], flatOrder: [], entries: {}, revision: 0 };

    function holdsWithErrors(entry: typeof showEntry) {
      (projectStore.get as Mock).mockImplementation((id: string) => (id === entry.id ? entry : undefined));
      (statIfExists as Mock).mockResolvedValue({});
      (parseJsonFile as Mock).mockResolvedValue({});
      (parseDatabaseModel as Mock).mockReturnValue({
        data: { rundowns: { default: rundown }, customFields: [], settings: { auxTimerNames: ['', '', ''] } },
        migrated: false,
        errors: ['broken'],
      });
      (projectStore.backUp as Mock).mockResolvedValue(undefined);
      (projectStore.rename as Mock).mockImplementation(async (id: string, name: string) => ({
        ...entry,
        id,
        name,
      }));
    }

    it('is backed up, then renamed as recovered', async () => {
      holdsWithErrors(showEntry);
      vi.clearAllMocks();

      const loaded = await loadProjectFile(showEntry.id);

      expect(projectStore.backUp).toHaveBeenCalledWith(showEntry.id);
      expect(projectStore.rename).toHaveBeenCalledWith(showEntry.id, 'show (recovered)', { unique: true });
      expect(loaded.name).toBe('show (recovered)');
    });

    it('already named as recovered is backed up and keeps its name', async () => {
      holdsWithErrors({ ...showEntry, name: 'show (recovered)' });
      vi.clearAllMocks();

      const loaded = await loadProjectFile(showEntry.id);

      expect(projectStore.backUp).toHaveBeenCalledWith(showEntry.id);
      expect(projectStore.rename).not.toHaveBeenCalled();
      expect(loaded.name).toBe('show (recovered)');
    });
  });

  it('reloads the loaded project from its file with every change saved', async () => {
    const rundown = { id: 'default', title: '', order: [], flatOrder: [], entries: {}, revision: 0 };
    storeHoldsShow();
    (parseJsonFile as Mock).mockResolvedValue({});
    (parseDatabaseModel as Mock).mockReturnValue({
      data: {
        rundowns: { default: rundown },
        customFields: [],
        settings: { auxTimerNames: ['', '', ''] },
      },
      migrated: false,
      errors: [],
    });
    vi.mocked(getLoadedProjectId).mockReturnValueOnce(showEntry.id);
    (getFileToRead as Mock).mockResolvedValue('/projects/show/project.json');

    await loadProjectFile(showEntry.id);

    expect(getFileToRead).toHaveBeenCalled();
  });
});

describe('patchCurrentProject', () => {
  const dataProvider = {
    mergeIntoData: vi.fn(),
    setRundown: vi.fn(),
    getCustomFields: vi.fn(() => []),
    getSettings: vi.fn(() => makeNewProject().settings),
    getData: vi.fn(),
  };

  // the patch endpoint lists every section, leaving the ones not patched undefined
  const emptyPatch = {
    rundowns: undefined,
    project: undefined,
    settings: undefined,
    viewSettings: undefined,
    urlPresets: undefined,
    customFields: undefined,
    automation: undefined,
    teleprompter: undefined,
  };

  beforeEach(() => {
    (getDataProvider as Mock).mockReturnValue(dataProvider);
    rundownCache.init(makeRundown({ id: 'loaded' }), []);
    // setup calls are not part of the patch
    vi.clearAllMocks();
  });

  it('only merges the sections which have a value', async () => {
    const settings = makeNewProject().settings;
    await patchCurrentProject({ ...emptyPatch, settings });

    expect(dataProvider.mergeIntoData).toHaveBeenCalledExactlyOnceWith({ settings });
  });

  it('drops access tokens from patched url presets', async () => {
    const urlPresets = [
      { enabled: true, alias: 'main', target: OntimeView.Timer, search: 'token=secret&n=1', displayInNav: false },
    ];
    await patchCurrentProject({ ...emptyPatch, urlPresets });

    expect(dataProvider.mergeIntoData).toHaveBeenCalledExactlyOnceWith({
      urlPresets: [expect.objectContaining({ search: 'n=1' })],
    });
  });

  it('hands patched teleprompter settings to the teleprompter, rather than merging them unparsed', async () => {
    const teleprompter: TeleprompterSettings = { script: 'title', charsPerLine: 20, heading: 'cue' };
    await patchCurrentProject({ ...emptyPatch, teleprompter });

    expect(dataProvider.mergeIntoData).not.toHaveBeenCalled();
    expect(applyTeleprompterSettings).toHaveBeenCalledExactlyOnceWith(teleprompter);
  });

  it('stores patched rundowns processed, without merging the rest of the project', async () => {
    const background = makeRundown({
      id: 'background',
      entries: { d: makeOntimeDelay({ id: 'd', duration: 60000 }), a: makeOntimeEvent({ id: 'a' }) },
      order: ['d', 'a'],
    });
    await patchCurrentProject({ ...emptyPatch, rundowns: { background } });

    expect(dataProvider.mergeIntoData).not.toHaveBeenCalled();
    expect(dataProvider.setRundown).toHaveBeenCalledExactlyOnceWith(
      'background',
      // processing gives the event the delay before it
      expect.objectContaining({ entries: expect.objectContaining({ a: expect.objectContaining({ delay: 60000 }) }) }),
    );
    expect(initRundown).not.toHaveBeenCalled();
  });

  it('reinitialises the loaded rundown when the patch replaces it, without storing it a second time', async () => {
    const loaded = makeRundown({ id: 'loaded', title: 'patched' });
    await patchCurrentProject({ ...emptyPatch, rundowns: { loaded } });

    expect(dataProvider.setRundown).not.toHaveBeenCalled();
    expect(initRundown).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: 'loaded', title: 'patched' }),
      [],
      true,
    );
  });
});
