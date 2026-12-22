import type { Request, Response } from 'express';
import {
  DatabaseModel,
  ErrorResponse,
  MessageResponse,
  ProjectListResponse,
  ProjectLogoResponse,
  ProjectRef,
  TimeFormat,
} from 'ontime-types';
import sanitize from 'sanitize-filename';

import { getPartialProject } from '../../models/dataModel.js';
import * as projectService from '../../services/project-service/project.service.js';
import { handleImageUpload } from '../../services/project-service/project.utils.js';

export async function patchPartialProject(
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

  const projectTitle = maybeProjectTitle?.trim() || 'untitled';
  const project = getPartialProject('project');
  const settings = getPartialProject('settings');

  project.title = projectTitle;
  if (maybeTimeFormat) settings.timeFormat = maybeTimeFormat;
  if (maybeLanguage) settings.language = maybeLanguage;

  const created = await projectService.createProjectWithPatch(projectTitle, { project, settings });

  res.status(200).send(created);
}

/**
 * Allows downloading of current project file
 */
export async function currentProjectDownload(_req: Request, res: Response) {
  const { id } = await projectService.getCurrentProject();
  await sendProjectFile(res, id);
}

/**
 * Allows downloading of a project file by id
 */
export async function projectDownload(req: Request, res: Response) {
  await sendProjectFile(res, req.params.id as string);
}

async function sendProjectFile(res: Response, id: string) {
  const { name, filePath } = await projectService.getProjectFileToRead(id);
  res.download(filePath, `${toFileName(name)}.json`, { dotfiles: 'allow' });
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
export async function readProject(req: Request, res: Response<DatabaseModel>) {
  res.status(200).send(await projectService.readProject(req.params.id as string));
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
 * Starts a new project from the data in a project file, and loads it
 */
export async function createProjectFromFile(req: Request, res: Response<ProjectRef | ErrorResponse>) {
  if (!req.file) {
    res.status(400).send({ message: 'File not found' });
    return;
  }

  const { originalname, buffer } = req.file;
  res.status(201).send(await projectService.createProjectFromFile(buffer.toString('utf-8'), originalname));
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

  const { filename, path } = req.file;
  const logoFilename = await handleImageUpload(path, filename, projectService.getLoadedProjectPaths().assets);

  res.status(201).send({ logoFilename });
}

/**
 * Lists the projects in the projects folder, with those added or removed outside the app
 */
export async function listProjects(_req: Request, res: Response<ProjectListResponse>) {
  res.status(200).send(await projectService.getProjectList());
}

/**
 * Receives the `id` of a project in the request body and loads it
 */
export async function loadProject(req: Request, res: Response<ProjectRef>) {
  res.status(201).send(await projectService.loadProject(req.body.id));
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
