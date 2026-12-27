import type { Request, Response } from 'express';
import {
  DatabaseModel,
  ErrorResponse,
  MessageResponse,
  ProjectFromJson,
  ProjectListResponse,
  ProjectLogoResponse,
  ProjectRef,
  TimeFormat,
} from 'ontime-types';
import sanitize from 'sanitize-filename';

import { getDataProvider } from '../../classes/data-provider/DataProvider.js';
import { toStoredProject } from '../../classes/data-provider/DataProvider.utils.js';
import { getPartialProject } from '../../models/dataModel.js';
import { assertFileFits } from '../../services/project-service/project.archive.js';
import * as projectService from '../../services/project-service/project.service.js';
import { handleImageUpload } from '../../services/project-service/project.utils.js';
import { deleteFile } from '../../utils/fileManagement.js';

export async function patchCurrentProject(
  req: Request<unknown, unknown, Partial<DatabaseModel>>,
  res: Response<DatabaseModel>,
) {
  const newData = await projectService.patchCurrentProject(req.body);
  res.status(200).send(newData);
}

/**
 * Creates and loads a new project from the project fields in the request body and its `name`
 * Answers with the id and the name of the project
 */
export async function createProject(req: Request, res: Response<ProjectRef>) {
  const { name, ...project } = req.body;
  const created = await projectService.createProjectWithPatch(name, { project });

  res.status(200).send(created);
}

/**
 * Creates and loads a new project with partial DataBase data
 */
export async function quickProject(req: Request, res: Response<ProjectRef>) {
  const maybeProjectTitle: string | undefined = req.body.project?.title;
  const maybeTimeFormat: TimeFormat | undefined = req.body.settings?.timeFormat;
  const maybeLanguage: string | undefined = req.body.settings?.language;
  const maybeRundownTitle: string | undefined = req.body.rundown?.title;

  const projectTitle = maybeProjectTitle?.trim() || 'untitled';
  const project = getPartialProject('project');
  const settings = getPartialProject('settings');

  project.title = projectTitle;
  if (maybeTimeFormat) settings.timeFormat = maybeTimeFormat;
  if (maybeLanguage) settings.language = maybeLanguage;

  const created = await projectService.createProjectWithPatch(projectTitle, { project, settings }, maybeRundownTitle);

  res.status(200).send(created);
}

/** a name may hold characters a file name cannot, eg: a slash would cut it to what follows */
function toFileName(name: string): string {
  return sanitize(name, { replacement: '-' }).trim() || 'project';
}

/**
 * Answers the exported project: one file with everything the project owns, which POST /import brings back
 */
export async function exportProject(req: Request, res: Response) {
  await sendProjectArchive(res, req.params.id as string);
}

/**
 * Answers the export of the loaded project
 */
export async function exportCurrentProject(_req: Request, res: Response) {
  const { id } = await projectService.getCurrentProject();
  await sendProjectArchive(res, id);
}

async function sendProjectArchive(res: Response, id: string) {
  const { name, archive } = await projectService.exportProject(id);
  res
    .attachment(`${toFileName(name)}.ontime`)
    .type('application/zip')
    .send(archive);
}

/**
 * Reads a project in the current format
 * The file on disk is left as it is and the project is not loaded
 */
export async function readProject(req: Request, res: Response) {
  await sendProjectData(res, req.params.id as string);
}

/**
 * Reads the loaded project, with its pending changes
 */
export async function readCurrentProject(_req: Request, res: Response) {
  const { id } = await projectService.getCurrentProject();
  await sendProjectData(res, id);
}

/** without what processing derives: unprocessed it would read as real values, eg: a gap of 0 */
async function sendProjectData(res: Response, id: string) {
  res.status(200).send(toStoredProject(await projectService.readProject(id)));
}

/**
 * Brings back an exported project as it was, and loads it
 */
export async function importProject(req: Request, res: Response<ProjectRef | ErrorResponse>) {
  if (!req.file) {
    res.status(400).send({ message: 'File not found' });
    return;
  }

  const { originalname, buffer } = req.file;
  res.status(201).send(await projectService.importProject(buffer, originalname));
}

/**
 * Starts a new project from the data in a JSON file, and loads it
 * Answers with the project and what of the file it starts without
 */
export async function createProjectFromJson(req: Request, res: Response<ProjectFromJson | ErrorResponse>) {
  if (!req.file) {
    res.status(400).send({ message: 'File not found' });
    return;
  }

  const { originalname, buffer } = req.file;
  res.status(201).send(await projectService.createProjectFromJson(buffer.toString('utf-8'), originalname));
}

/**
 * Uploads an image file to be used as a project logo.
 * The image file is saved in the assets folder of the loaded project.
 */
export async function postProjectLogo(req: Request, res: Response<ProjectLogoResponse | ErrorResponse>) {
  if (!req.file) {
    res.status(400).send({ message: 'File not found' });
    return;
  }

  const { filename, path, size } = req.file;
  const { folder, assets } = projectService.getLoadedProjectPaths();
  try {
    // the logo it replaces is deleted when the new one is saved, so it does not count
    const { logo } = getDataProvider().getProjectData();
    await assertFileFits(folder, size, logo ? `assets/${logo}` : undefined);
  } catch (error) {
    // the upload is already on disk, and its folder is only cleared at the next start
    await deleteFile(path);
    throw error;
  }
  const logoFilename = await handleImageUpload(path, filename, assets);

  res.status(201).send({ logoFilename });
}

/**
 * Lists the projects in the projects folder, with those added or removed outside the app
 */
export async function listProjects(_req: Request, res: Response<ProjectListResponse>) {
  res.status(200).send(await projectService.getProjectList());
}

/**
 * Loads the project with the `id` of the request parameters
 */
export async function loadProject(req: Request, res: Response<ProjectRef>) {
  res.status(201).send(await projectService.loadProject(req.params.id as string));
}

/**
 * Loads the demo project
 */
export async function loadDemo(_req: Request, res: Response<ProjectRef>) {
  res.status(201).send(await projectService.loadDemoProject());
}

/**
 * Duplicates a project, with its folder
 * Receives the id of the original in the request parameters and the name of the duplicate in the body
 */
export async function duplicateProject(req: Request, res: Response<ProjectRef>) {
  const { name } = req.body;
  const duplicate = await projectService.duplicateProject(req.params.id as string, name);

  res.status(201).send(duplicate);
}

/**
 * Renames a project
 * Receives the id of the project in the request parameters and its new name in the body
 */
export async function renameProject(req: Request, res: Response<MessageResponse>) {
  const { name } = req.body;
  await projectService.renameProject(req.params.id as string, name);

  res.status(201).send({ message: `Renamed project to ${name}` });
}

/**
 * Deletes a project and its folder
 * Receives the id of the project in the request parameters
 */
export async function deleteProject(req: Request, res: Response<MessageResponse>) {
  const id = req.params.id as string;
  await projectService.deleteProject(id);

  res.status(200).send({ message: `Deleted project ${id}` });
}
