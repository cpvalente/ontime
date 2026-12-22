import { basename, join } from 'path';

import {
  DatabaseModel,
  LogOrigin,
  ProjectFileListResponse,
  ProjectRef,
  ProjectStartup,
  RefetchKey,
  Rundown,
} from 'ontime-types';
import { getErrorMessage, getFirstRundown, isObjectEmpty, withoutUndefinedValues } from 'ontime-utils';

import { parseCustomFields } from '../../api-data/custom-fields/customFields.parser.js';
import { parseDatabaseModel } from '../../api-data/db/db.parser.js';
import * as logger from '../../api-data/logs/logs.service.js';
import { getCurrentRundown, replaceStoredRundown } from '../../api-data/rundown/rundown.dao.js';
import { parseRundowns } from '../../api-data/rundown/rundown.parser.js';
import { initRundown, mergeCustomFields } from '../../api-data/rundown/rundown.service.js';
import { parseUrlPresets } from '../../api-data/url-presets/urlPresets.parser.js';
import { defaultDemoHtml, demoViewSlug } from '../../bundle/bundledDemoHtml.js';
import {
  getDataProvider,
  getFileToRead,
  getLoadedProjectId,
  initPersistence,
} from '../../classes/data-provider/DataProvider.js';
import { safeMerge, toStoredProject } from '../../classes/data-provider/DataProvider.utils.js';
import { InvalidInputError } from '../../middleware/errors.js';
import { isProjectId, makeNewProject, makeProjectId } from '../../models/dataModel.js';
import { demoDb } from '../../models/demoProject.js';
import { config } from '../../setup/config.js';
import { publicDir, srcFiles } from '../../setup/index.js';
import { deleteFile, isNodeError, removeFileExtension, statIfExists } from '../../utils/fileManagement.js';
import { getLastLoaded, getLastSeed, setLastLoaded, setLastSeed } from '../app-state-service/appState.service.js';
import { auxTimerService } from '../aux-timer-service/auxTimer.service.js';
import { notifyChange } from '../change-service/change.service.js';
import { runtimeService } from '../runtime-service/runtime.service.js';
import { applyTeleprompterSettings } from '../teleprompter-service/teleprompter.service.js';
import { InvalidProjectFile, InvalidProjectSeed, ProjectInUse, ProjectNotFound } from './project.errors.js';
import { type ProjectEntry, projectStore as store } from './project.store.js';
import { appendToNameOnce, listSeedFiles, parseJsonFile } from './project.utils.js';

/** a project as its file holds it, which is not the shape the app works with, and may be from an older version */
type ProjectFileData = { projectId?: unknown; revision?: unknown; [field: string]: unknown };

type ImportSource = ({ data: ProjectFileData } | { file: string }) & {
  /** files the new project starts with in its assets folder */
  assetFiles?: string[];
  /** the index.html of the custom views the new project starts with, by slug */
  views?: Record<string, string>;
};

type ImportOptions = {
  /** name of the new project, the store numbers it when taken */
  name: string;
  /** a new id and revision 0, otherwise the id stays unless it is missing, invalid or taken */
  newIdentity: boolean;
};

/** project switches and deletes run one at a time, so the service never sees half a switch */
let switchQueue: Promise<unknown> = Promise.resolve();

function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const result = switchQueue.then(task);
  switchQueue = result.catch(() => {});
  return result;
}

/**
 * The folder of the loaded project and the paths of what it owns
 * The server only listens once a project is loaded, so asking before is a programming error
 */
export function getLoadedProjectPaths(): ReturnType<typeof store.paths> {
  const id = getLoadedProjectId();
  if (!id) throw new Error('No project is loaded');
  return store.paths(id);
}

/** The loaded project, which there always is once the server listens */
export async function getCurrentProject(): Promise<ProjectRef> {
  const id = getLoadedProjectId();
  if (!id) throw new Error('No project is loaded');
  return { id, name: store.get(id)?.name ?? '' };
}

/**
 * Private function loads a project file and handles necessary side effects
 * Runs inside the switch queue
 * @param projectData
 * @param entry the project in the store
 */
async function loadProject(projectData: DatabaseModel, entry: ProjectEntry, rundownId?: string) {
  // change LowDB to point to new file, it saves the outgoing project first
  await initPersistence(store.paths(entry.id).file, projectData);
  // from here the switch stands: a failure below does not take it back, the file is the one saved to
  logger.info(LogOrigin.Server, 'Project loaded', { project: entry.name });

  let rundown: Rundown;
  try {
    // the aux timers are not part of the runtime reload, see loadNames
    auxTimerService.loadNames(projectData.settings.auxTimerNames);

    // load the rundown given by key otherwise load the first in the project
    rundown =
      rundownId && rundownId in projectData.rundowns
        ? projectData.rundowns[rundownId]
        : getFirstRundown(projectData.rundowns);

    // initialising the rundown with reload sends a refetch to the clients
    await initRundown(rundown, projectData.customFields, true);
  } catch (error) {
    // the switch happened whether or not the rundown started, clients must follow the server
    notifyChange(RefetchKey.All);
    throw error;
  }

  // persist the project selection, the next start falls back to the demo or a new project if this fails
  try {
    await setLastLoaded(entry.id, rundown.id);
  } catch (error) {
    logger.warning(LogOrigin.Server, 'Last loaded project not saved', {
      project: entry.name,
      error: getErrorMessage(error),
    });
  }
}

/**
 * Loads the demo project
 */
export function loadDemoProject(): Promise<ProjectRef> {
  return exclusive(loadDemoUnlocked);
}

async function loadDemoUnlocked(): Promise<ProjectRef> {
  const demo = toStoredProject(demoDb);
  // the demo shows the Ontime logo, which it carries in its own assets folder
  // a build without the bundled file gets a demo without a logo, rather than no demo
  const assetFiles = (await statIfExists(srcFiles.logo)) ? [srcFiles.logo] : [];
  // and the demo custom view, which a project of its own keeps in its views folder
  return importAndLoadUnlocked(
    { data: demo, assetFiles, views: { [demoViewSlug]: defaultDemoHtml } },
    { name: config.demoProject, newIdentity: true },
  );
}

/**
 * Private function loads a new, empty project
 * to be composed in the loading functions
 */
async function loadNewProject(): Promise<ProjectRef> {
  const emptyProject = toStoredProject(makeNewProject());
  return importAndLoadUnlocked({ data: emptyProject }, { name: config.newProject, newIdentity: true });
}

/**
 * Private function marks a project whose file contains data that failed domain validation
 * @throws
 * @param entry the project in the store
 */
async function markAsRecovered(entry: ProjectEntry): Promise<ProjectEntry> {
  // a project which is already named as recovered keeps its name
  const recoveredName = appendToNameOnce(entry.name, '(recovered)');
  if (recoveredName === entry.name) return entry;

  // a project of the same name made by an earlier load stays, the new one gets a numbered name
  return store.rename(entry.id, recoveredName, { unique: true });
}

/**
 * Coordinates the initial load of a project on app startup
 * This is different from the load project since we need to always load something
 * @returns {Promise<ProjectStartup>} - which project was loaded and why
 */
export function initialiseProject(): Promise<ProjectStartup> {
  return exclusive(initialise);
}

async function initialise(): Promise<ProjectStartup> {
  // check what was loaded before
  const lastLoaded = await getLastLoaded();

  // in normal circumstances we dont have a previous project if it is the first app start
  // in previousLoaded case we want to load a demo project
  if (!lastLoaded?.projectId) {
    const demo = await loadDemoUnlocked();
    return { reason: 'first-run', project: demo.name };
  }

  // the id survives renames
  const entry = store.get(lastLoaded.projectId);
  if (entry) {
    try {
      const loaded = await loadProjectUnlocked(entry.id, {
        rundownId: lastLoaded.rundownId,
        initialLoad: true,
      });
      return { reason: 'resumed', project: loaded.name };
    } catch (error) {
      logger.warning(LogOrigin.Server, 'Project load failed', {
        project: entry.name,
        error: getErrorMessage(error),
      });
    }
  }

  // the file stays where it is, whatever failed: the start goes on with a new project, which the next start resumes
  const recovered = await loadNewProject();
  return {
    reason: 'recovered',
    project: recovered.name,
    // a project whose file is gone is not listed, its name is still beside it
    failedProject: await store.findName(lastLoaded.projectId),
  };
}

/**
 * Imports a project file which was just uploaded and loads it
 * An upload which fails to load is removed, so it does not stay in the project list
 * @throws
 * @param uploadPath path of the upload
 * @param fileName file name of the upload, including the extension
 */
export async function loadUploadedProject(uploadPath: string, fileName: string): Promise<ProjectRef> {
  try {
    return await importAndLoad({ file: uploadPath }, { name: removeFileExtension(fileName), newIdentity: false });
  } finally {
    await deleteFile(uploadPath);
  }
}

/** a damaged project cannot stand in for a seed which is the same project */
async function isLoadable(id: string): Promise<boolean> {
  return readProjectFile(id).then(
    () => true,
    () => false,
  );
}

/**
 * Loads the project placed in the import folder, if any, so a server can start with its project
 * A seed is imported once, so one which stays mounted does not undo later edits or bring back a deleted project
 * It returns null then, and the last project resumes as after any restart
 * Only a seed whose project is damaged is imported again
 * @throws {InvalidProjectSeed} the seed cannot be used, and the server must not start without it
 */
export async function loadSeedProject(): Promise<ProjectStartup | null> {
  const seedFiles = await listSeedFiles(publicDir.importDir);
  if (seedFiles.length === 0) return null;
  if (seedFiles.length > 1) {
    throw new InvalidProjectSeed(`Expected one project in the import folder, found ${seedFiles.length}`);
  }

  const seedPath = join(publicDir.importDir, seedFiles[0]);
  const seed = await parseJsonFile(seedPath).catch((error) => {
    throw new InvalidProjectSeed(`Project to import ${seedFiles[0]} cannot be read`, { cause: error });
  });
  // without an id the seed would be imported again, as a new project, at every start
  if (!isProjectId(seed.projectId)) {
    throw new InvalidProjectSeed(`Project to import ${seedFiles[0]} has no valid projectId`);
  }

  // a seed whose id was taken became a project with another id
  const lastSeed = await getLastSeed();
  const wasImported = lastSeed?.seedId === seed.projectId;
  const stored = store.get(wasImported ? lastSeed.projectId : seed.projectId);
  // the server resumes the project it was left at, which may be another one
  // the file stays: it may hold edits the stored project does not have
  if (stored ? await isLoadable(stored.id) : wasImported) {
    logger.warning(LogOrigin.Server, 'Project to import skipped', {
      project: stored?.name ?? seedFiles[0],
      reason: 'already-imported',
    });
    return null;
  }

  const { id, name } = await importAndLoad(
    { file: seedPath },
    { name: removeFileExtension(seedFiles[0]), newIdentity: false },
    { initialLoad: true },
  );
  await setLastSeed({ seedId: seed.projectId, projectId: id });
  // the next start skips it, so a seed we cannot remove is only worth a warning
  await deleteFile(seedPath);
  return { reason: 'resumed', project: name };
}

/**
 * Loads a data from a file into the runtime
 * @throws {ProjectNotFound} no project has this id, or its file is gone
 * @param id id of the project in the store
 * @returns the id and the name of the project
 */
export function loadProjectFile(
  id: string,
  options?: { rundownId?: string; initialLoad?: boolean },
): Promise<ProjectRef> {
  return exclusive(() => loadProjectUnlocked(id, options));
}

async function loadProjectUnlocked(
  id: string,
  options?: { rundownId?: string; initialLoad?: boolean },
): Promise<ProjectRef> {
  const { filePath } = await getProjectFileToRead(id);
  let entry = requireEntry(id);

  // when loading a project file, we allow parsing to fail and interrupt the process
  const fileData = await readStoredFile(id, filePath);
  const result = parseStoredProject(fileData, options?.initialLoad);

  // loading writes the project as it is now, so the original goes to its backups folder first
  if (result.migrated) {
    // v4 cannot open the converted file, so without a copy the project does not load and its file stays as it is
    await store.backUp(id);
  } else if (result.errors.length > 0) {
    await store.backUp(id).catch((error) => {
      logger.warning(LogOrigin.Server, 'Project backup failed', { project: entry.name, error: getErrorMessage(error) });
    });
  }
  if (result.errors.length > 0) {
    logger.warning(LogOrigin.Server, 'Project loaded with errors', { project: entry.name });
    entry = await markAsRecovered(entry);
  }

  // the store owns the id, a migration or an edit between scan and load may have dropped it from the file
  result.data.projectId = entry.id;
  await loadProject(result.data, entry, options?.rundownId);
  return { id: entry.id, name: entry.name };
}

/**
 * Scans the projects folder
 */
export async function scanProjects(): Promise<void> {
  await store.scan();
}

/**
 * Gathers data related to the project list, files unchanged since the last scan are not parsed again
 * The loaded project is edited in memory, so its title and revision come from there
 */
export async function getProjectList(): Promise<ProjectFileListResponse> {
  await store.scan();
  const loadedId = getLoadedProjectId();

  const files = store.list().map((entry) => {
    const isLoaded = entry.id === loadedId;
    const loaded = isLoaded ? getDataProvider().getData() : undefined;
    return {
      ...entry,
      title: loaded?.project.title ?? entry.title,
      revision: loaded?.revision ?? entry.revision,
    };
  });

  return {
    files,
    loadedProjectId: loadedId ?? '',
    skipped: store.skipped(),
  };
}

/** routes validate ids, other callers (eg: the MCP tools) do not */
function assertProjectId(id: string) {
  if (!isProjectId(id)) throw new InvalidInputError('Not a project id');
}

/** the entry of a project in the store */
function requireEntry(id: string): ProjectEntry {
  assertProjectId(id);
  const entry = store.get(id);
  if (!entry) throw new ProjectNotFound(id);
  return entry;
}

/**
 * Returns the path to a project file for reading it as it stands
 * The loaded project's file is owned by the data provider, which saves its pending changes first
 * A project whose file is gone is dropped from the store
 * @throws {ProjectNotFound}
 */
export async function getProjectFileToRead(id: string): Promise<{ name: string; filePath: string }> {
  const { name } = requireEntry(id);
  if (id === getLoadedProjectId()) {
    return { name, filePath: await getFileToRead() };
  }

  const filePath = store.paths(id).file;
  if ((await statIfExists(filePath)) === null) {
    await store.forget(id);
    throw new ProjectNotFound(id);
  }
  return { name, filePath };
}

/**
 * Reads the file of a project in the store as it stands
 * @throws {ProjectNotFound} the project was removed between finding it and reading it
 * @throws {InvalidProjectFile} the file is damaged
 */
async function readStoredFile(id: string, filePath: string): Promise<Partial<DatabaseModel>> {
  try {
    return await parseJsonFile(filePath);
  } catch (error) {
    if (isNodeError(error)) throw error.code === 'ENOENT' ? new ProjectNotFound(id) : error;
    throw new InvalidProjectFile({ cause: error });
  }
}

/** @throws {InvalidProjectFile} the file has no settings we know, so it is not a project */
function parseStoredProject(...args: Parameters<typeof parseDatabaseModel>): ReturnType<typeof parseDatabaseModel> {
  try {
    return parseDatabaseModel(...args);
  } catch (error) {
    throw new InvalidProjectFile({ cause: error });
  }
}

/**
 * Reads a project file through the migrations, without loading it or writing to it
 * Used to merge parts of another project, which may have been saved by an older version
 * @throws {ProjectNotFound}
 */
export async function readProjectFile(id: string): Promise<DatabaseModel> {
  const { name, filePath } = await getProjectFileToRead(id);

  const raw = await readStoredFile(id, filePath);
  const { data, errors } = parseStoredProject(raw);
  if (errors.length > 0) {
    logger.warning(LogOrigin.Server, 'Project read with errors', { project: name, errors: errors.length });
  }
  return data;
}

/**
 * Duplicates an existing project, with a copy of its folder
 * The file is copied as it is, unparsed: loading the duplicate converts or repairs it as it would the original
 * @throws {ProjectNotFound}
 * @throws {ProjectExists} a project has the name of the duplicate
 */
export async function duplicateProjectFile(id: string, name: string): Promise<ProjectRef> {
  const { filePath } = await getProjectFileToRead(id);
  const projectFile = await readStoredFile(id, filePath);
  // the store refuses a taken name, in its queue, so two duplicates to one name cannot both succeed
  const entry = await store.add(
    { ...projectFile, projectId: makeProjectId(), revision: 0 },
    { name, exact: true, folderFrom: store.paths(id).folder },
  );
  notifyChange(RefetchKey.ProjectList);
  return { id: entry.id, name: entry.name };
}

/**
 * Renames an existing project, which is its name file only: the loaded project keeps its data file
 * @throws {ProjectNotFound}
 * @throws {ProjectExists} a project has the new name
 */
export function renameProjectFile(id: string, newName: string): Promise<string> {
  return exclusive(async () => {
    requireEntry(id);
    const renamed = await store.rename(id, newName);

    notifyChange(RefetchKey.ProjectList);
    return renamed.name;
  });
}

/**
 * Imports a project and loads it
 * A project which fails before it is loaded is removed again, one which is loaded stays
 */
function importAndLoad(
  source: ImportSource,
  options: ImportOptions,
  loadOptions?: { rundownId?: string; initialLoad?: boolean },
): Promise<ProjectRef> {
  return exclusive(() => importAndLoadUnlocked(source, options, loadOptions));
}

async function importAndLoadUnlocked(
  source: ImportSource,
  options: ImportOptions,
  loadOptions?: { rundownId?: string; initialLoad?: boolean },
): Promise<ProjectRef> {
  const entry = await importProject(source, options);
  try {
    const loaded = await loadProjectUnlocked(entry.id, loadOptions);
    notifyChange(RefetchKey.ProjectList);
    return loaded;
  } catch (error) {
    // after the switch the data provider points at the file, removing it would leave an orphan
    if (getLoadedProjectId() !== entry.id) await store.remove(entry.id);
    throw error;
  }
}

/**
 * The way a project from outside enters the store: uploads, the import folder, the demo and new projects
 * The project is stored as the parser returns it: a file from an older version is converted here, and only here
 * Loading is up to the caller
 * @throws {InvalidProjectFile} the source is not a project, and nothing is stored
 */
export async function importProject(source: ImportSource, { name, newIdentity }: ImportOptions): Promise<ProjectEntry> {
  const raw = 'file' in source ? await readImportFile(source.file) : source.data;

  // the parser converts a project from an older version, the source is never written
  const { data, errors, migrated } = parseProject(raw);
  const projectId = !newIdentity && isProjectId(raw.projectId) ? raw.projectId : makeProjectId();
  const revision = newIdentity ? 0 : data.revision;
  // a logo the new project does not carry would show a broken image
  const { logo } = data.project;
  if (logo && !source.assetFiles?.some((file) => basename(file) === logo)) {
    data.project.logo = null;
  }
  // nor does a file bring the CSS its views were styled with, the default one would restyle them
  data.viewSettings.overrideStyles = false;
  // the store gives a new id to one which is already taken
  return store.add(
    { ...toStoredProject(data), projectId, revision },
    {
      name,
      assetFiles: source.assetFiles,
      original: 'file' in source && (migrated || errors.length > 0) ? source.file : undefined,
      views: source.views,
    },
  );
}

async function readImportFile(filePath: string): Promise<ProjectFileData> {
  try {
    return (await parseJsonFile(filePath)) as ProjectFileData;
  } catch (error) {
    throw new InvalidProjectFile({ cause: error });
  }
}

/** a project which the parser cannot read is refused before anything is stored */
function parseProject(raw: unknown): ReturnType<typeof parseDatabaseModel> {
  try {
    const result = parseDatabaseModel(raw as Partial<DatabaseModel>);
    // the parser goes on with an empty rundown, which is not the project the user gave us
    const failedMigration = result.errors.find((error) => error.context === 'v3 migration');
    if (failedMigration) throw new Error(failedMigration.message);
    return result;
  } catch (error) {
    throw new InvalidProjectFile({ cause: error });
  }
}

/**
 * Creates a new project from a patch and applies its result
 * @param name name of the project
 * @param initialData patch of DB to initialize the project with
 */
export async function createProjectWithPatch(name: string, initialData: Partial<DatabaseModel>): Promise<ProjectRef> {
  const newProject = makeNewProject();
  const sanitisedData = toStoredProject(safeMerge(newProject, initialData));
  return importAndLoad({ data: sanitisedData }, { name, newIdentity: true });
}

/**
 * Deletes a project and its folder
 * @throws {InvalidInputError} the id is not a project id
 * @throws {ProjectNotFound}
 * @throws {ProjectInUse} the project is the loaded one
 */
export async function deleteProjectFile(id: string): Promise<void> {
  // after a switch in progress, so the project which is being loaded is known as loaded
  await exclusive(async () => {
    const entry = requireEntry(id);
    if (id === getLoadedProjectId()) {
      throw new ProjectInUse(entry.name);
    }

    await store.remove(id);
    notifyChange(RefetchKey.ProjectList);
  });
}

/**
 * applies a partial database model
 */
export function patchCurrentProject(data: Partial<DatabaseModel>) {
  // queued, so a patch never lands on half of a project switch
  return exclusive(() => patchCurrentProjectUnlocked(data));
}

async function patchCurrentProjectUnlocked(data: Partial<DatabaseModel>) {
  runtimeService.stop();

  // these sections are parsed and applied on their own, the rest is merged as it is
  const { rundowns, customFields, teleprompter, ...rest } = data;
  // the logo is a file of the project's folder, a merge from another project cannot point it elsewhere
  if (rest.project) {
    rest.project = { ...rest.project, logo: getDataProvider().getProjectData().logo };
  }
  // nor does it bring the CSS, turning the override on without one would show the default CSS
  if (rest.viewSettings?.overrideStyles && (await statIfExists(getLoadedProjectPaths().css)) === null) {
    rest.viewSettings = { ...rest.viewSettings, overrideStyles: getDataProvider().getViewSettings().overrideStyles };
  }
  if (rest.urlPresets) {
    rest.urlPresets = parseUrlPresets(rest);
  }

  // we can pass some stuff straight to the data provider
  // callers list every section, so we only merge when a section has a value
  const patchedSections = withoutUndefinedValues(rest);
  if (!isObjectEmpty(patchedSections)) {
    await getDataProvider().mergeIntoData(patchedSections);
  }

  if (rest.settings) {
    auxTimerService.loadNames(getDataProvider().getSettings().auxTimerNames);
  }
  // the script is cut from these settings, so they go where the settings endpoint sends them
  if (teleprompter) {
    await applyTeleprompterSettings(teleprompter);
  }

  // the rundown depends on custom fields
  // so custom fields needs to be checked first
  if (customFields) {
    await mergeCustomFields(parseCustomFields(data));
  }

  // then we can check the rundown
  if (rundowns) {
    // use the already parsed custom fields if available, otherwise fetch from provider
    const projectCustomFields = getDataProvider().getCustomFields();
    const parsedRundowns = parseRundowns(data, projectCustomFields);
    const currentRundown = getCurrentRundown();

    // patched rundowns replace any existing rundown with the same id
    // the loaded one is reinitialised, which also stores it
    for (const parsedRundown of Object.values(parsedRundowns)) {
      if (parsedRundown.id === currentRundown.id) {
        await initRundown(parsedRundown, projectCustomFields, true);
      } else {
        await replaceStoredRundown(parsedRundown);
      }
    }
  }

  // a patch can touch any section, including background rundowns which may now carry a lower revision
  // unlike loadProject, patching does not reload the project, so we tell clients to refetch everything
  notifyChange(RefetchKey.All);

  const updatedData = await getDataProvider().getData();
  return updatedData;
}
