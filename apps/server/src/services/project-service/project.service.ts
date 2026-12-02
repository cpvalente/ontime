import { copyFile, rm } from 'fs/promises';
import { dirname } from 'path';

import { DatabaseModel, LogOrigin, ProjectFileListResponse, ProjectStartup, RefetchKey } from 'ontime-types';
import { getErrorMessage, getFirstRundown, isObjectEmpty, withoutUndefinedValues } from 'ontime-utils';

import { parseCustomFields } from '../../api-data/custom-fields/customFields.parser.js';
import { parseDatabaseModel } from '../../api-data/db/db.parser.js';
import * as logger from '../../api-data/logs/logs.service.js';
import { getCurrentRundown } from '../../api-data/rundown/rundown.dao.js';
import { parseRundowns } from '../../api-data/rundown/rundown.parser.js';
import { initRundown, mergeCustomFields } from '../../api-data/rundown/rundown.service.js';
import { parseUrlPresets } from '../../api-data/url-presets/urlPresets.parser.js';
import { getDataProvider, getFileToRead, initPersistence } from '../../classes/data-provider/DataProvider.js';
import { safeMerge } from '../../classes/data-provider/DataProvider.utils.js';
import { makeNewProject, makeProjectId } from '../../models/dataModel.js';
import { demoDb } from '../../models/demoProject.js';
import { config } from '../../setup/config.js';
import { publicDir } from '../../setup/index.js';
import { populateOntimeLogo } from '../../setup/loadOntimeLogo.js';
import {
  appendToName,
  deleteFile,
  dockerSafeRename,
  ensureDirectory,
  ensureJsonExtension,
  generateUniqueFileName,
  getFileNameFromPath,
  removeFileExtension,
  writeToFile,
} from '../../utils/fileManagement.js';
import { getLastLoaded, isLastLoadedProject, setLastLoaded } from '../app-state-service/appState.service.js';
import { auxTimerService } from '../aux-timer-service/auxTimer.service.js';
import { notifyChange } from '../change-service/change.service.js';
import { runtimeService } from '../runtime-service/runtime.service.js';
import { applyTeleprompterSettings } from '../teleprompter-service/teleprompter.service.js';
import {
  doesProjectExist,
  duplicateLogo,
  getBackupPath,
  getPathToProject,
  getProjectFiles,
  moveCorruptFile,
  parseJsonFile,
} from './project.utils.js';

type ProjectState =
  | {
      status: 'PENDING';
      currentProjectName: undefined;
    }
  | {
      status: 'INITIALIZED';
      currentProjectName: string;
    };

let currentProjectState: ProjectState = {
  status: 'PENDING',
  currentProjectName: undefined,
};

// init dependencies
init();

/**
 * Ensure services has its dependencies initialized
 */
function init() {
  ensureDirectory(publicDir.projectsDir);
  ensureDirectory(publicDir.corruptDir);
  ensureDirectory(publicDir.logoDir);
  ensureDirectory(publicDir.migrateDir);
}

export async function getCurrentProject(): Promise<{ filename: string; pathToFile: string }> {
  if (currentProjectState.status === 'PENDING') {
    await initialiseProject();
  }
  // we know the project is loaded since we force initialisation above
  const pathToFile = getPathToProject(currentProjectState.currentProjectName as string);

  return { filename: currentProjectState.currentProjectName as string, pathToFile };
}

/**
 * Private function loads a project file and handles necessary side effects
 * @param projectData
 * @param fileName file name of the project including the extension
 */
async function loadProject(projectData: DatabaseModel, fileName: string, rundownId?: string) {
  // change LowDB to point to new file
  await initPersistence(getPathToProject(fileName), projectData);
  logger.info(LogOrigin.Server, 'Project loaded', { project: fileName });

  // the aux timers are not part of the runtime reload, see loadNames
  auxTimerService.loadNames(projectData.settings.auxTimerNames);

  // load the rundown given by key otherwise load the first in the project
  const rundown =
    rundownId && rundownId in projectData.rundowns
      ? projectData.rundowns[rundownId]
      : getFirstRundown(projectData.rundowns);

  // initialising the rundown with reload sends a refetch to the clients
  await initRundown(rundown, projectData.customFields, true);

  // persist the project selection
  await setLastLoaded(fileName, rundown.id);

  // update the service state
  currentProjectState = {
    status: 'INITIALIZED',
    currentProjectName: fileName,
  };

  return fileName;
}

/**
 * Loads the demo project
 */
export async function loadDemoProject(): Promise<string> {
  populateOntimeLogo();
  return createProject(config.demoProject, { ...demoDb, projectId: makeProjectId() });
}

/**
 * Private function loads a new, empty project
 * to be composed in the loading functions
 */
async function loadNewProject(): Promise<string> {
  const emptyProject = makeNewProject();
  return createProject(config.newProject, emptyProject);
}

/**
 * Private function handles side effects on corrupted files
 * Corrupted files in this context contain data that failed domain validation
 * @throws
 * @param filePath path to the project type include the fileName and extension
 * @param fileName as extracted from filePath, includes extension
 */
async function handleCorruptedFile(filePath: string, fileName: string): Promise<string> {
  // copy file to corrupted folder, keeping a file of the same name set aside earlier
  const copyPath = getBackupPath(publicDir.corruptDir, fileName);
  await copyFile(filePath, copyPath).catch((_) => {
    /* while we have to catch the error, we dont need to handle it */
  });

  // and make a new file with the recovered data
  // a file of the same name made by an earlier load stays, the new one gets a numbered name
  const newPath = getBackupPath(dirname(filePath), appendToName(fileName, '(recovered)'));
  await dockerSafeRename(filePath, newPath);
  return getFileNameFromPath(newPath);
}

/**
 * Private function handles side effects on migrated files
 * A file was migrated to a newer version, and the old one kept as backup
 * @throws
 * @param filePath path to the project type include the fileName and extension
 * @param fileName as extracted from filePath, includes extension
 */
async function handleMigratedFile(filePath: string, fileName: string): Promise<string> {
  // copy file to migrated folder, keeping a file of the same name backed up earlier
  const copyPath = getBackupPath(publicDir.migrateDir, fileName);
  // without a backup we must not write over the original, so a failed copy stops the load
  await copyFile(filePath, copyPath);

  // and make a new file with the migrated data
  // a file of the same name made by an earlier load stays, the new one gets a numbered name
  const newPath = getBackupPath(dirname(filePath), appendToName(fileName, '(migrated)'));
  await dockerSafeRename(filePath, newPath);
  return getFileNameFromPath(newPath);
}

/**
 * Coordinates the initial load of a project on app startup
 * This is different from the load project since we need to always load something
 * @returns {Promise<ProjectStartup>} - which project was loaded and why
 */
export async function initialiseProject(): Promise<ProjectStartup> {
  // check what was loaded before
  const lastLoaded = await getLastLoaded();

  // in normal circumstances we dont have a previous project if it is the first app start
  // in previousLoaded case we want to load a demo project
  if (!lastLoaded?.projectName) {
    const demoName = await loadDemoProject();
    return { reason: 'first-run', project: removeFileExtension(demoName) };
  }

  try {
    const projectName = await loadProjectFile(lastLoaded.projectName, {
      rundownId: lastLoaded.rundownId,
      initialLoad: true,
    });
    return { reason: 'resumed', project: removeFileExtension(projectName) };
  } catch (error) {
    // if we are here, most likely the json parsing failed and the file is corrupt
    logger.warning(LogOrigin.Server, 'Project load failed', {
      project: lastLoaded.projectName,
      error: getErrorMessage(error),
    });
    try {
      const pathToFile = getPathToProject(lastLoaded.projectName);
      await moveCorruptFile(pathToFile, lastLoaded.projectName);
    } catch (_) {
      /* while we have to catch the error, we dont need to handle it */
    }
  }

  const newName = await loadNewProject();
  return {
    reason: 'recovered',
    project: removeFileExtension(newName),
    failedProject: removeFileExtension(lastLoaded.projectName),
  };
}

/**
 * Loads a project file which was just uploaded
 * An upload which fails to load is removed, so it does not stay in the project list
 * @throws
 * @param fileName file name of the upload in the projects folder, including the extension
 */
export async function loadUploadedProject(fileName: string): Promise<string> {
  try {
    return await loadProjectFile(fileName);
  } catch (error) {
    await rm(getPathToProject(fileName), { force: true }).catch(() => {});
    throw error;
  }
}

/**
 * Loads a data from a file into the runtime
 * @throws
 * @param fileName file name of the project including the extension
 */
export async function loadProjectFile(
  fileName: string,
  options?: { rundownId?: string; initialLoad?: boolean },
): Promise<string> {
  const filePath = await getProjectFileToRead(fileName);
  if (filePath === null) {
    throw new Error('Project file not found');
  }

  // when loading a project file, we allow parsing to fail and interrupt the process
  const fileData = await parseJsonFile(filePath);
  const result = parseDatabaseModel(fileData, options?.initialLoad);
  let parsedFileName = fileName;

  if (result.migrated) {
    logger.warning(LogOrigin.Server, 'Project migrated', { project: fileName });
    parsedFileName = await handleMigratedFile(filePath, parsedFileName);
  } else if (result.errors.length > 0) {
    logger.warning(LogOrigin.Server, 'Project loaded with errors', { project: fileName });
    parsedFileName = await handleCorruptedFile(filePath, parsedFileName);
  }

  const projectName = await loadProject(result.data, parsedFileName, options?.rundownId);
  return projectName;
}

/**
 * Gathers data related to the project list
 */
export async function getProjectList(): Promise<ProjectFileListResponse> {
  const files = await getProjectFiles();
  const lastLoaded = await getLastLoaded();

  return {
    files,
    lastLoadedProject: lastLoaded?.projectName ? removeFileExtension(lastLoaded?.projectName) : '',
  };
}

/**
 * Returns the path to a project file for reading it as it stands
 * The loaded project's file is owned by the data provider, which saves its pending changes first
 */
export async function getProjectFileToRead(filename: string): Promise<string | null> {
  if (filename === currentProjectState.currentProjectName) {
    return getFileToRead();
  }
  return doesProjectExist(filename);
}

/**
 * Reads a project file through the migrations, without loading it or writing to it
 * Used to merge parts of another project, which may have been saved by an older version
 */
export async function readProjectFile(filename: string): Promise<DatabaseModel> {
  const filePath = await getProjectFileToRead(filename);
  if (filePath === null) {
    throw new Error('Project file not found');
  }

  const { data, errors } = parseDatabaseModel(await parseJsonFile(filePath));
  if (errors.length > 0) {
    logger.warning(LogOrigin.Server, 'Project read with errors', { project: filename, errors: errors.length });
  }
  return data;
}

/**
 * Duplicates an existing project file
 * The duplicate gets its own copy of the logo, so changing the logo in one project does not delete the other's
 */
export async function duplicateProjectFile(originalFile: string, newFilename: string) {
  const projectFilePath = await getProjectFileToRead(originalFile);
  if (projectFilePath === null) {
    throw new Error('Project file not found');
  }

  const duplicateProjectFilePath = doesProjectExist(newFilename);
  if (duplicateProjectFilePath !== null) {
    throw new Error(`Project file with name ${newFilename} already exists`);
  }

  const projectFile = await parseJsonFile(projectFilePath);
  if (projectFile.project?.logo) {
    projectFile.project.logo = await duplicateLogo(projectFile.project.logo);
  }
  projectFile.projectId = makeProjectId();
  projectFile.revision = 0;

  const pathToDuplicate = getPathToProject(newFilename);
  await writeToFile(pathToDuplicate, JSON.stringify(projectFile, null, 2));
}

/**
 * Renames an existing project file
 * @throws
 */
export async function renameProjectFile(originalFile: string, newFilename: string): Promise<string> {
  const projectFilePath = await getProjectFileToRead(originalFile);
  if (projectFilePath === null) {
    throw new Error('Project file not found');
  }

  const newProjectFilePath = doesProjectExist(newFilename);
  if (newProjectFilePath !== null) {
    throw new Error(`Project file with name ${newFilename} already exists`);
  }

  const pathToRenamed = getPathToProject(newFilename);
  await dockerSafeRename(projectFilePath, pathToRenamed);

  // Update the last loaded project config if current loaded project is the one being renamed
  const isLoaded = await isLastLoadedProject(originalFile);
  if (isLoaded) {
    const fileData = await parseJsonFile(pathToRenamed);
    const projectData = parseDatabaseModel(fileData);

    const newFileName = await loadProject(projectData.data, newFilename);
    return newFileName;
  }
  return newFilename;
}

/**
 * Creates a new project file and applies its result
 * @param fileName file name of the project including the extension
 * @param initialData db to initialize the project with
 */
export async function createProject(fileName: string, initialData: DatabaseModel): Promise<string> {
  const fileNameWithExtension = generateUniqueFileName(publicDir.projectsDir, ensureJsonExtension(fileName));
  await loadProject(initialData, fileNameWithExtension);
  return fileNameWithExtension;
}

/**
 * Creates a new project file from a patch and applies its result
 * @param fileName file name of the project including the extension
 * @param initialData patch of DB to initialize the project with
 */
export async function createProjectWithPatch(fileName: string, initialData: Partial<DatabaseModel>): Promise<string> {
  const newProject = makeNewProject();
  const sanitisedData = safeMerge(newProject, initialData);
  return createProject(fileName, sanitisedData);
}

/**
 * Deletes a project file
 */
export async function deleteProjectFile(filename: string) {
  if (filename === currentProjectState.currentProjectName) {
    throw new Error('Cannot delete currently loaded project');
  }

  const projectFilePath = doesProjectExist(filename);
  if (projectFilePath === null) {
    throw new Error('Project file not found');
  }

  await deleteFile(projectFilePath);
}

/**
 * applies a partial database model
 */
export async function patchCurrentProject(data: Partial<DatabaseModel>) {
  runtimeService.stop();

  // these sections are parsed and applied on their own, the rest is merged as it is
  const { rundowns, customFields, teleprompter, ...rest } = data;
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
    for (const parsedRundown of Object.values(parsedRundowns)) {
      await getDataProvider().setRundown(parsedRundown.id, parsedRundown);
    }

    // if the currently loaded rundown was replaced, we reinitialise it
    const updatedCurrentRundown = parsedRundowns[currentRundown.id];
    if (updatedCurrentRundown) {
      await initRundown(updatedCurrentRundown, projectCustomFields, true);
    }
  }

  // a patch can touch any section, including background rundowns which may now carry a lower revision
  // unlike loadProject, patching does not reload the project, so we tell clients to refetch everything
  notifyChange(RefetchKey.All);

  const updatedData = await getDataProvider().getData();
  return updatedData;
}
