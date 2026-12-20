import { OntimeView, type TeleprompterSettings } from 'ontime-types';
import { Mock } from 'vitest';

import { parseDatabaseModel } from '../../../api-data/db/db.parser.js';
import { makeOntimeDelay, makeOntimeEvent, makeRundown } from '../../../api-data/rundown/__mocks__/rundown.mocks.js';
import { rundownCache } from '../../../api-data/rundown/rundown.dao.js';
import { initRundown } from '../../../api-data/rundown/rundown.service.js';
import { getDataProvider, getFileToRead } from '../../../classes/data-provider/DataProvider.js';
import { makeNewProject } from '../../../models/dataModel.js';
import { isLastLoadedProject } from '../../app-state-service/appState.service.js';
import { auxTimerService } from '../../aux-timer-service/auxTimer.service.js';
import { applyTeleprompterSettings } from '../../teleprompter-service/teleprompter.service.js';
import {
  deleteProjectFile,
  duplicateProjectFile,
  loadProjectFile,
  patchCurrentProject,
  renameProjectFile,
} from '../project.service.js';
import { doesProjectExist, parseJsonFile } from '../project.utils.js';

// stop the database loading from initiating
vi.mock('../../../setup/loadDb.js', () => {
  return {
    switchDb: vi.fn(),
  };
});

vi.mock('../../app-state-service/appState.service.js', () => ({
  isLastLoadedProject: vi.fn(),
  setLastLoaded: vi.fn(),
}));

vi.mock('../project.utils.js', () => ({
  doesProjectExist: vi.fn(),
  getPathToProject: vi.fn(),
  parseJsonFile: vi.fn(),
}));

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

/**
 * tests only assert errors since the
 * controller depend on these to send the right responses
 */
describe('deleteProjectFile', () => {
  it('throws an error if the project file does not exist', async () => {
    (isLastLoadedProject as Mock).mockResolvedValue(false);
    (doesProjectExist as Mock).mockReturnValue(null);
    await expect(deleteProjectFile('nonexistentProject')).rejects.toThrow('Project file not found');
  });
});

describe('duplicateProjectFile', () => {
  it('throws an error if origin project does not exist', async () => {
    (doesProjectExist as Mock).mockReturnValue(null);
    await expect(duplicateProjectFile('does not exist', 'doesnt matter')).rejects.toThrow('Project file not found');
  });

  it('throws an error if new file name is already a project', async () => {
    // current project exists
    (doesProjectExist as Mock).mockReturnValueOnce('thisoneexists');
    // new project exists
    (doesProjectExist as Mock).mockReturnValueOnce('existingproject');
    await expect(duplicateProjectFile('thisoneexists', 'existingproject')).rejects.toThrow(
      'Project file with name existingproject already exists',
    );
  });
});

describe('renameProjectFile', () => {
  it('throws an error if origin project does not exist', async () => {
    (doesProjectExist as Mock).mockReturnValue(null);
    await expect(renameProjectFile('does not exist', 'doesnt matter')).rejects.toThrow('Project file not found');
  });

  it('throws an error if new file name is already a project', async () => {
    // current project exists
    (doesProjectExist as Mock).mockReturnValueOnce('this one exists');
    // new project exists
    (doesProjectExist as Mock).mockReturnValueOnce('existingproject');
    await expect(renameProjectFile('this one exists', 'existingproject')).rejects.toThrow(
      'Project file with name existingproject already exists',
    );
  });
});

describe('loadProjectFile', () => {
  it('applies the aux timer names of the loaded project', async () => {
    // the aux timers are long lived singletons, so loading a project must push the new names onto them
    // otherwise the editor and views keep showing the previous project's names
    const rundown = { id: 'default', title: '', order: [], flatOrder: [], entries: {}, revision: 0 };
    (doesProjectExist as Mock).mockReturnValue('/projects/show.json');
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

    await loadProjectFile('show.json');

    expect(auxTimerService.loadNames).toHaveBeenCalledWith(['Speaker', 'Break', 'Q&A']);
    expect(initRundown).toHaveBeenCalled();
  });

  it('reloads the loaded project from its file with every change saved', async () => {
    const rundown = { id: 'default', title: '', order: [], flatOrder: [], entries: {}, revision: 0 };
    (doesProjectExist as Mock).mockReturnValue('/projects/show.json');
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
    await loadProjectFile('show.json');
    (getFileToRead as Mock).mockResolvedValue('/projects/show.json');

    await loadProjectFile('show.json');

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
