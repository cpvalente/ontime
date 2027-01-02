import { basename, join } from 'path';

import {
  DatabaseModel,
  LogOrigin,
  ProjectFromJson,
  ProjectListResponse,
  ProjectRef,
  ProjectStartup,
  RefetchKey,
  Rundown,
} from 'ontime-types';
import { getErrorMessage, getFirstRundown, isObjectEmpty, withoutUndefinedValues } from 'ontime-utils';

import { socket } from '../../adapters/WebsocketAdapter.js';
import { parseAutomationSettings } from '../../api-data/automation/automation.parser.js';
import { parseCustomFields } from '../../api-data/custom-fields/customFields.parser.js';
import { customViewIndexFilename } from '../../api-data/custom-views/customViews.utils.js';
import * as logger from '../../api-data/logs/logs.service.js';
import {
  isLegacyProject,
  isNewerProject,
  migrateLegacyProject,
} from '../../api-data/projects/migration/db.migration.js';
import { parseDatabaseModel } from '../../api-data/projects/projects.parser.js';
import { getCurrentRundown, replaceStoredRundown } from '../../api-data/rundown/rundown.dao.js';
import { parseRundowns } from '../../api-data/rundown/rundown.parser.js';
import { initRundown, mergeCustomFields } from '../../api-data/rundown/rundown.service.js';
import { parseSettings } from '../../api-data/settings/settings.parser.js';
import { parseUrlPresets } from '../../api-data/url-presets/urlPresets.parser.js';
import { defaultDemoHtml, demoViewSlug } from '../../bundle/bundledDemoHtml.js';
import {
  getDataProvider,
  getFileToRead,
  getLoadedProjectId,
  initPersistence,
} from '../../classes/data-provider/DataProvider.js';
import { safeMerge, toStoredProject } from '../../classes/data-provider/DataProvider.utils.js';
import { timeOfDayNow } from '../../lib/time-core/timeCore.js';
import { InvalidInputError } from '../../middleware/errors.js';
import { isProjectId, makeNewProject, makeProjectId } from '../../models/dataModel.js';
import { makeDemoProject } from '../../models/demoProject.js';
import { config } from '../../setup/config.js';
import { srcFiles } from '../../setup/index.js';
import { isNodeError, removeFileExtension, statIfExists } from '../../utils/fileManagement.js';
import { getLastLoaded, setLastLoaded } from '../app-state-service/appState.service.js';
import { auxTimerService } from '../aux-timer-service/auxTimer.service.js';
import { notifyChange } from '../change-service/change.service.js';
import { runtimeService } from '../runtime-service/runtime.service.js';
import { applyTeleprompterSettings } from '../teleprompter-service/teleprompter.service.js';
import { packProject, readProjectFolder, unpackProject } from './project.archive.js';
import { InvalidProjectFile, LegacyProject, NewerProject, ProjectInUse, ProjectNotFound } from './project.errors.js';
import { type ProjectEntry, type ProjectFiles, layout, projectStore as store } from './project.store.js';
import { appendToNameOnce, parseJsonFile, parseProjectJson } from './project.utils.js';

/** what a new project starts with, next to its data */
type NewProjectOptions = {
  /** name of the new project, the store numbers it when taken */
  name: string;
  /** files the new project starts with in its assets folder */
  assetFiles?: string[];
  /** other files the new project starts with, by their path in its folder */
  files?: ProjectFiles;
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
 * Runs inside the switch queue
 */
async function applyProject(projectData: DatabaseModel, entry: ProjectEntry, rundownId?: string) {
  // change LowDB to point to new file, it saves the outgoing project first
  await initPersistence(store.paths(entry.id).file, projectData);
  // from here the switch stands: a failure below does not take it back, the file is the one saved to
  logger.info(LogOrigin.Server, 'Project loaded', { project: entry.name });
  socket.withdrawWelcome();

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

  // if this fails, the next start may open the project which was loaded before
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
  const { data: demo } = parseStoredProject(toStoredProject(makeDemoProject(timeOfDayNow())));
  // the demo shows the Ontime logo, which it carries in its own assets folder
  // a build without the bundled file gets a demo without a logo, rather than no demo
  const assetFiles = (await statIfExists(srcFiles.logo)) ? [srcFiles.logo] : [];
  // and the demo custom view, which a project of its own keeps in its views folder
  const files = new Map([[`views/${demoViewSlug}/${customViewIndexFilename}`, Buffer.from(defaultDemoHtml)]]);
  return addAndLoad(() => addNewProject(demo, { name: config.demoProject, assetFiles, files }));
}

async function loadNewProject(): Promise<ProjectRef> {
  const { data: emptyProject } = parseStoredProject(toStoredProject(makeNewProject()));
  return addAndLoad(() => addNewProject(emptyProject, { name: config.newProject }));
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
      const loaded = await loadProjectUnlocked(entry.id, lastLoaded.rundownId);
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
 * Brings back a project exported by exportProject() and loads it
 * The project is stored as it was exported: only an id or a name which is taken is replaced
 * What is damaged in it is repaired by the load, as for any project in the store
 * @param archive the exported file
 * @param fileName its name, for a project which has none
 * @throws {InvalidProjectArchive} the archive cannot be read, and nothing is stored
 * @throws {InvalidProjectFile} nor can the project in it
 * @throws {NewerProject}
 * @throws {LegacyProject} v3 and v4 did not export archives, so this is one of their files packed by hand
 */
export async function importProject(archive: Buffer, fileName: string): Promise<ProjectRef> {
  const { files, skipped } = await unpackProject(archive);
  const { file: dataPath, name: namePath } = layout('');
  const project = readArchivedProject(files.get(dataPath)!);
  const name = files.get(namePath)?.toString('utf-8').trim() || removeFileExtension(fileName);
  const projectId = isProjectId(project.projectId) ? project.projectId : makeProjectId();
  const imported = await exclusive(() => addAndLoad(() => store.add({ ...project, projectId }, { name, files })));
  reportSkippedFiles(imported.name, skipped);
  return imported;
}

/**
 * Reads the data of a project which moves as an archive, without repairing it
 * The export and the import share it, so what exports can be imported
 * @throws {NewerProject}
 * @throws {LegacyProject}
 * @throws {InvalidProjectFile}
 */
function readArchivedProject(content: Buffer): Partial<DatabaseModel> {
  const project = parseUploadedJson(content.toString('utf-8'));
  assertCurrentFormat(project);
  try {
    // the one section without which a file is not a project
    parseSettings(project);
  } catch (error) {
    throw new InvalidProjectFile({ cause: error });
  }
  return project;
}

/** @throws {InvalidProjectFile} */
function parseUploadedJson(text: string): Partial<DatabaseModel> {
  try {
    return parseProjectJson(text);
  } catch (error) {
    throw new InvalidProjectFile({ cause: error });
  }
}

/**
 * Packs a project with everything it owns into one file, which importProject() brings back
 * @throws {ProjectNotFound}
 * @throws {ProjectTooLarge | TooManyProjectFiles}
 * @throws {NewerProject}
 * @throws {LegacyProject}
 * @throws {InvalidProjectFile}
 */
export async function exportProject(id: string): Promise<{ name: string; archive: Buffer }> {
  // queued, so the project is not deleted while its files are read
  const { name, files, skipped } = await exclusive(async () => {
    // saves the pending changes of the loaded project first
    const { name } = await getProjectFileToRead(id);
    return { name, ...(await readProjectFolder(store.paths(id).folder)) };
  });
  readArchivedProject(files.get(layout('').file)!);
  reportSkippedFiles(name, skipped);
  return { name, archive: await packProject(files) };
}

/** files in a project's folder which Ontime does not know do not move with it, which nothing on screen says */
function reportSkippedFiles(project: string, count: number) {
  if (count === 0) return;
  logger.warning(LogOrigin.Server, 'Project files skipped', { project, reason: 'unknown-file', count });
}

/**
 * Starts a new project from the data in a JSON file, which may be from v3 or v4, and loads it
 * What is damaged in it is left out: the project is named as recovered, and its backups have the file as it was
 * @param content the JSON of a project
 * @param fileName its name, which the project takes without the extension
 * @returns the project, and what the user had which it starts without
 * @throws {InvalidProjectFile} and nothing is stored
 * @throws {NewerProject} nor is it here
 */
export async function createProjectFromJson(content: string, fileName: string): Promise<ProjectFromJson> {
  const { project, hasInactiveEndActions } = convertLegacyProject(parseUploadedJson(content));
  const { data, errors } = parseStoredProject(project);
  const leftOut: ProjectFromJson['leftOut'] = [];
  // files next to the project, which its JSON only refers to
  if (data.project.logo) leftOut.push('logo');
  if (data.viewSettings.overrideStyles) leftOut.push('css');
  if (data.settings.language === 'custom') leftOut.push('translations');

  if (hasInactiveEndActions) leftOut.push('endActions');

  let name = removeFileExtension(fileName);
  const files: ProjectFiles = new Map();
  if (errors.length > 0) {
    leftOut.push('unreadable');
    // the project is stored repaired, so its load finds no errors to back up and to mark
    name = appendToNameOnce(name, '(recovered)');
    files.set(join(layout('').backups, 'project.json'), Buffer.from(content));
  }

  const created = await exclusive(() => addAndLoad(() => addNewProject(data, { name, files })));
  return { ...created, leftOut };
}

/** @throws {InvalidProjectFile} the project is from v3 or v4 and cannot be converted */
function convertLegacyProject(project: Partial<DatabaseModel>): ReturnType<typeof migrateLegacyProject> {
  // the shape of a newer project may look like a legacy one, it is left for the parser to refuse
  if (isNewerProject(project) || !isLegacyProject(project)) return { project, hasInactiveEndActions: false };
  try {
    return migrateLegacyProject(project);
  } catch (error) {
    throw new InvalidProjectFile({ cause: error });
  }
}

/**
 * Loads a project of the store into the runtime
 * @throws {ProjectNotFound} no project has this id, or its file is gone
 * @throws {NewerProject} its folder is left as it is, for the version which wrote it
 * @param id id of the project in the store
 * @returns the id and the name of the project
 */
export function loadProject(id: string): Promise<ProjectRef> {
  return exclusive(() => loadProjectUnlocked(id));
}

async function loadProjectUnlocked(id: string, rundownId?: string): Promise<ProjectRef> {
  const { filePath } = await getProjectFileToRead(id);
  let entry = requireEntry(id);

  // when loading a project, we allow parsing to fail and interrupt the process
  const { data, errors } = parseStoredProject(await readStoredFile(id, filePath));

  // loading writes the project as it is now, so the original goes to its backups folder first
  if (errors.length > 0) {
    await store.backUp(id).catch((error) => {
      logger.warning(LogOrigin.Server, 'Project backup failed', { project: entry.name, error: getErrorMessage(error) });
    });
    logger.warning(LogOrigin.Server, 'Project loaded with errors', { project: entry.name });
    entry = await markAsRecovered(entry);
  }

  // the store owns the id, an edit between scan and load may have dropped it from the file
  data.projectId = entry.id;
  await applyProject(data, entry, rundownId);
  return { id: entry.id, name: entry.name };
}

export async function scanProjects(): Promise<void> {
  await store.scan();
}

/**
 * Gathers data related to the project list, files unchanged since the last scan are not parsed again
 * The loaded project is edited in memory, so its title and revision come from there
 */
export async function getProjectList(): Promise<ProjectListResponse> {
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

/**
 * @throws {NewerProject} reading it would drop what this version does not know
 * @throws {LegacyProject} only starting a new project converts a file from v3 or v4
 */
function assertCurrentFormat(project: Partial<DatabaseModel>) {
  // first, since the shape of a newer project may look like a legacy one
  if (isNewerProject(project)) throw new NewerProject();
  if (isLegacyProject(project)) throw new LegacyProject();
}

/**
 * @throws {NewerProject}
 * @throws {LegacyProject}
 * @throws {InvalidProjectFile} the file has no settings we know, so it is not a project
 */
function parseStoredProject(raw: Partial<DatabaseModel>): ReturnType<typeof parseDatabaseModel> {
  assertCurrentFormat(raw);
  try {
    return parseDatabaseModel(raw);
  } catch (error) {
    throw new InvalidProjectFile({ cause: error });
  }
}

/**
 * Reads a project through the parser, without loading it or writing to it
 * Used to merge parts of another project
 * @throws {ProjectNotFound}
 */
export async function readProject(id: string): Promise<DatabaseModel> {
  const { name, filePath } = await getProjectFileToRead(id);

  const { data, errors } = parseStoredProject(await readStoredFile(id, filePath));
  if (errors.length > 0) {
    logger.warning(LogOrigin.Server, 'Project read with errors', { project: name, errors: errors.length });
  }
  return data;
}

/**
 * Duplicates an existing project, with a copy of its folder
 * The file is copied as it is, unparsed: loading the duplicate repairs it as it would the original
 * @throws {ProjectNotFound}
 * @throws {ProjectExists} a project has the name of the duplicate
 */
export async function duplicateProject(id: string, name: string): Promise<ProjectRef> {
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
export function renameProject(id: string, newName: string): Promise<string> {
  return exclusive(async () => {
    requireEntry(id);
    const renamed = await store.rename(id, newName);

    notifyChange(RefetchKey.ProjectList);
    return renamed.name;
  });
}

/**
 * Adds a project to the store and loads it, inside the switch queue
 * A project which fails before it is loaded is removed again, one which is loaded stays
 */
async function addAndLoad(add: () => Promise<ProjectEntry>): Promise<ProjectRef> {
  const entry = await add();
  try {
    const loaded = await loadProjectUnlocked(entry.id);
    notifyChange(RefetchKey.ProjectList);
    return loaded;
  } catch (error) {
    // after the switch the data provider points at the file, removing it would leave an orphan
    if (getLoadedProjectId() !== entry.id) await store.remove(entry.id);
    throw error;
  }
}

/**
 * Adds a new project made from data, with an id of its own and at revision 0
 * @param data as the parser returned it, which is changed here
 */
async function addNewProject(
  data: DatabaseModel,
  { name, assetFiles, files }: NewProjectOptions,
): Promise<ProjectEntry> {
  // the data may be from a project which had a logo and CSS, the new one only has the files it starts with
  const { logo } = data.project;
  if (logo && !assetFiles?.some((file) => basename(file) === logo)) {
    data.project.logo = null;
  }
  data.viewSettings.overrideStyles = false;
  return store.add({ ...toStoredProject(data), projectId: makeProjectId(), revision: 0 }, { name, assetFiles, files });
}

/**
 * Creates a new project from a patch and applies its result
 * @param name name of the project
 * @param initialData patch of DB to initialize the project with
 * @param rundownTitle title of its first rundown, which keeps the default title without one
 */
export async function createProjectWithPatch(
  name: string,
  initialData: Partial<DatabaseModel>,
  rundownTitle?: string,
): Promise<ProjectRef> {
  const newProject = makeNewProject();
  if (rundownTitle) {
    const [firstRundown] = Object.values(newProject.rundowns);
    firstRundown.title = rundownTitle;
  }
  const { data } = parseStoredProject(toStoredProject(safeMerge(newProject, initialData)));
  return exclusive(() => addAndLoad(() => addNewProject(data, { name })));
}

/**
 * Deletes a project and its folder
 * @throws {InvalidInputError} the id is not a project id
 * @throws {ProjectNotFound}
 * @throws {ProjectInUse} the project is the loaded one
 */
export async function deleteProject(id: string): Promise<void> {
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
 * TODO: replace this with a merge which the server does itself, so no project data comes in from outside
 *
 * Only the merge dialog of the client uses it: it reads another project from the server, picks sections, and sends
 * them back. Anyone calling the API can send the same sections in any shape, and each has to be parsed again here.
 * Project data, settings and view settings are still merged as sent.
 *
 * Instead, `POST /data/projects/:id/merge` takes the id of the project to merge from, and the sections to merge:
 * - The body is `{ sections: ('project' | 'rundowns' | 'viewSettings' | 'urlPresets' | 'automation')[] }`, at least
 *   one, which are those of the dialog. Put its type in ontime-types.
 * - The server reads the source with readProject(), which parses it and refuses an older or newer format.
 *   It refuses to merge the loaded project into itself.
 * - `rundowns` also merges the custom fields, as makeProjectPatch() in the client does now.
 * - Keep what patchCurrentProjectUnlocked() does: run in exclusive(), stop playback, leave the logo as it is, only turn
 *   on the CSS override when there is CSS, merge the custom fields before the rundowns, and refetch everything.
 *
 * Then remove:
 * - Server: `PATCH /data/projects/current` with its controller, validatePatchProject and patchProjectSchema, and the
 *   handling of settings and teleprompter here, which the dialog never sends.
 * - Client: patchData() and makeProjectPatch(). ProjectMergeForm sends the id and the sections it has ticked.
 * - Tests: move those about merging to the new route. Others only use the patch to change the title,
 *   `POST /data/project-data` does that.
 *
 * It breaks anyone who calls the patch, so do it before v5 leaves alpha, and check first that Ontime Cloud does not.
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
  // the version says what wrote the file, a patched one could lock the project out as too new
  if (rest.settings) {
    rest.settings = { ...rest.settings, version: getDataProvider().getSettings().version };
  }
  // nor does it bring the CSS, turning the override on without one would show the default CSS
  if (rest.viewSettings?.overrideStyles && (await statIfExists(getLoadedProjectPaths().css)) === null) {
    rest.viewSettings = { ...rest.viewSettings, overrideStyles: getDataProvider().getViewSettings().overrideStyles };
  }
  if (rest.urlPresets) {
    rest.urlPresets = parseUrlPresets(rest);
  }
  if (rest.automation) {
    rest.automation = parseAutomationSettings(rest);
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
