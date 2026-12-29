import { createHash } from 'node:crypto';
import { dirname } from 'path';

import { Low } from 'lowdb';
import { DataFile } from 'lowdb/node';
import {
  AutomationSettings,
  CustomFields,
  DatabaseModel,
  LogOrigin,
  ProjectData,
  ProjectRundowns,
  Rundown,
  Settings,
  URLPreset,
  TeleprompterSettings,
  ViewSettings,
} from 'ontime-types';
import { getErrorMessage } from 'ontime-utils';

import * as logger from '../../api-data/logs/logs.service.js';
import { shouldCrashDev } from '../../utils/development.js';
import { ensureDirectory, isPath } from '../../utils/fileManagement.js';
import { safeMerge, stringifyProjectFile } from './DataProvider.utils.js';

type ReadonlyPromise<T> = Promise<Readonly<T>>;

let db = {} as Low<DatabaseModel>;
/** file of the loaded project, which the delayed save writes to */
let loadedFile = '';
/** hash of the content the revision was last bumped for */
let savedHash = '';

/**
 * Identifies the content of a project, without its revision
 * A hash, because the text of a large project would stay in memory for as long as it is loaded
 */
function hashContent(data: DatabaseModel): string {
  return createHash('sha256')
    .update(stringifyProjectFile({ ...data, revision: 0 }))
    .digest('base64url');
}

/**
 * not JSONFilePreset, which silently keeps data in memory when NODE_ENV is test
 * the file stores only user input, while the db keeps rundowns in the shape the app works with
 */
function makeDb(filePath: string, data: DatabaseModel) {
  const adapter = new DataFile<DatabaseModel>(filePath, { parse: JSON.parse, stringify: stringifyProjectFile });
  return new Low<DatabaseModel>(adapter, data);
}

/**
 * Initialises the JSON adapter to persist data to a file
 */
export async function initPersistence(filePath: string, fallbackData: DatabaseModel) {
  // eslint-disable-next-line no-unused-labels -- dev code path
  DEV: shouldCrashDev(!isPath(filePath), 'initPersistence should be called with a path');

  // the delayed save writes whichever file is current when it runs, so the previous file is saved now
  await savePending();

  const newDb = makeDb(filePath, fallbackData);

  // the db holds its own copy, so it does not alias the caller's object
  newDb.data = structuredClone(fallbackData);
  await newDb.write();

  // edits accepted while the new file was written belong to the outgoing project
  // nothing runs between the last check and the switch, so none is left behind
  while (unsaved || activeWrite) {
    await savePending();
  }

  db = newDb;
  savedHash = hashContent(newDb.data);
  loadedFile = filePath;
}

/**
 * Returns the file of the loaded project with every change saved to it
 * Changes are saved with a delay, so the loaded project's file must only be read through here
 */
export async function getFileToRead(): Promise<string> {
  // a project switch while saving changes the loaded file, the caller asked for this one
  const file = loadedFile;
  await savePending();
  return file;
}

/** The id of the loaded project, undefined until one is loaded */
export function getLoadedProjectId(): string | undefined {
  return db.data?.projectId;
}

export function getDataProvider() {
  if (db === null) throw new Error('Database not initialized');

  return {
    getData,
    setProjectData,
    getProjectData,
    getProjectId,
    setCustomFields,
    getCustomFields,
    setRundown,
    getSettings,
    setSettings,
    getUrlPresets,
    setUrlPresets,
    getViewSettings,
    setViewSettings,
    getAutomation,
    setAutomation,
    getTeleprompterSettings,
    setTeleprompterSettings,
    getRundown,
    getProjectRundowns,
    mergeIntoData,
    deleteRundown,
  };
}

function getData(): Readonly<DatabaseModel> {
  return db.data;
}

async function setProjectData(newData: Partial<ProjectData>): ReadonlyPromise<ProjectData> {
  db.data.project = { ...structuredClone(db.data.project), ...structuredClone(newData) }; // Performing deep copy as we're updating / merging data
  await persist();
  return db.data.project;
}

function getProjectData(): Readonly<ProjectData> {
  return db.data.project;
}

function getProjectId(): string {
  return db.data.projectId;
}

async function setCustomFields(newData: CustomFields): ReadonlyPromise<CustomFields> {
  db.data.customFields = [...newData];
  await persist();
  return db.data.customFields;
}

function getCustomFields(): Readonly<CustomFields> {
  return db.data.customFields;
}

/**
 * Stores a rundown, replacing any existing entry for the same key.
 * Takes ownership of `newData` and stores it by reference - the caller must not mutate it
 * afterward. Every call site either hands over a freshly-built object it never touches again,
 * or (for the loaded rundown) the cache's own long-lived object, which is already the single
 * source of truth for that data - aliasing it here costs nothing and avoids a second full
 * deep copy of the rundown on every commit.
 */
async function setRundown(rundownKey: string, newData: Rundown): ReadonlyPromise<ProjectRundowns> {
  db.data.rundowns[rundownKey] = newData;
  await persist();
  return db.data.rundowns;
}

function getSettings(): Readonly<Settings> {
  return db.data.settings;
}

async function setSettings(newData: Settings): ReadonlyPromise<Settings> {
  db.data.settings = { ...newData };
  await persist();
  return db.data.settings;
}

function getUrlPresets(): Readonly<URLPreset[]> {
  return db.data.urlPresets;
}

async function setUrlPresets(newData: URLPreset[]): ReadonlyPromise<URLPreset[]> {
  db.data.urlPresets = newData;
  await persist();
  return db.data.urlPresets;
}

function getViewSettings(): Readonly<ViewSettings> {
  return db.data.viewSettings;
}

async function setViewSettings(newData: ViewSettings): ReadonlyPromise<ViewSettings> {
  db.data.viewSettings = { ...newData };
  await persist();
  return db.data.viewSettings;
}

function getAutomation(): Readonly<AutomationSettings> {
  return db.data.automation;
}

async function setAutomation(newData: AutomationSettings): ReadonlyPromise<AutomationSettings> {
  db.data.automation = { ...newData };
  await persist();
  return db.data.automation;
}

function getTeleprompterSettings(): Readonly<TeleprompterSettings> {
  return db.data.teleprompter;
}

async function setTeleprompterSettings(newData: TeleprompterSettings): ReadonlyPromise<TeleprompterSettings> {
  db.data.teleprompter = { ...newData };
  await persist();
  return db.data.teleprompter;
}

function getRundown(rundownKey: string): Readonly<Rundown> {
  if (!(rundownKey in db.data.rundowns)) throw new Error(`Rundown with id: ${rundownKey} not found`);
  const rundown = db.data.rundowns[rundownKey];
  if (!rundown) throw new Error(`Rundown with id: ${rundownKey} not found`);
  return rundown;
}

async function deleteRundown(rundownKey: string): Promise<ProjectRundowns> {
  if (!(rundownKey in db.data.rundowns)) throw new Error(`Rundown with id: ${rundownKey} not found`);
  delete db.data.rundowns[rundownKey];
  await persist();
  return db.data.rundowns;
}

function getProjectRundowns(): Readonly<ProjectRundowns> {
  return db.data.rundowns;
}

async function mergeIntoData(newData: Partial<DatabaseModel>): ReadonlyPromise<DatabaseModel> {
  const mergedData = safeMerge(db.data, newData);
  db.data.project = mergedData.project;
  db.data.settings = mergedData.settings;
  db.data.viewSettings = mergedData.viewSettings;
  db.data.automation = mergedData.automation;
  db.data.teleprompter = mergedData.teleprompter;
  db.data.urlPresets = mergedData.urlPresets;
  db.data.customFields = mergedData.customFields;
  db.data.rundowns = mergedData.rundowns;

  await persist();
  return db.data;
}

// Module-level state for debounced writes
let pendingWrite: NodeJS.Timeout | null = null;
let activeWrite: Promise<void> | null = null;
/** whether there are changes which no save has written yet, a save which fails leaves them unsaved */
let unsaved = false;
/** when the changes which wait must be saved, however many follow them */
let saveBy: number | null = null;
const writeDelayMs = 3000; // 3 seconds
const maxWriteDelayMs = 10_000;
const retryDelayMs = 30_000;

/**
 * Handles persisting data to file with trailing-edge debounce
 * Multiple rapid calls will be coalesced into a single write, which steady calls cannot put off for longer than the maximum
 */
async function persist() {
  unsaved = true;
  const now = performance.now();
  saveBy ??= now + maxWriteDelayMs;
  scheduleSave(Math.min(writeDelayMs, Math.max(saveBy - now, 0)));
}

/** Saves after a quiet period, and tries again later when the save fails, eg: a full disk or a locked file */
function scheduleSave(delayMs: number) {
  if (pendingWrite) {
    clearTimeout(pendingWrite);
  }

  pendingWrite = setTimeout(async () => {
    pendingWrite = null;
    try {
      await flushPendingWrites();
    } catch (error) {
      logger.error(LogOrigin.Server, 'Project save failed', { error: getErrorMessage(error) });
      // an edit made since has scheduled a save of its own
      if (!pendingWrite) scheduleSave(retryDelayMs);
    }
  }, delayMs);
}

/** Writes the project file, bumping the revision when its content changed */
async function saveChanges(): Promise<void> {
  // an edit made while the file is written marks it again
  unsaved = false;
  // not put back when the save fails, or every edit after it would try again at once
  saveBy = null;
  const hash = hashContent(db.data);
  if (hash !== savedHash) {
    db.data.revision += 1;
    savedHash = hash;
  }
  try {
    // the folder may be removed outside the app, and a save which keeps failing also stops every project switch
    ensureDirectory(dirname(loadedFile));
    await db.write();
  } catch (error) {
    unsaved = true;
    throw error;
  }
}

/** a save which fails is reported to whoever started it */
function settled(write: Promise<void>): Promise<void> {
  return write.catch(() => {});
}

/**
 * Saves changes which are not in the file yet, those of a save which failed included
 * @throws when they cannot be saved
 */
async function savePending() {
  while (activeWrite) await settled(activeWrite);
  if (unsaved) {
    await flushPendingWrites();
  }
}

/**
 * Force immediate write of any pending changes
 */
export async function flushPendingWrites() {
  if (pendingWrite) {
    clearTimeout(pendingWrite);
    pendingWrite = null;
  }

  // checked again after each wait, another caller may have started the next save
  while (activeWrite) await settled(activeWrite);

  try {
    activeWrite = saveChanges();
    await activeWrite;
  } finally {
    activeWrite = null;
  }
}
