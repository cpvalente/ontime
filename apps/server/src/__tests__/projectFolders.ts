import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { isProjectId, makeProjectId } from '../models/dataModel.js';

type ProjectFolderOptions = {
  /** the id the folder is named by, a new one by default */
  id?: string;
  /** what name.txt holds, none by default is no name file */
  name?: string;
};

/**
 * Writes a project the way the store keeps it: <projects>/<id>/project.json and name.txt
 * @returns the id of the project, which is the name of its folder
 */
export function writeProjectFolder(projectsDir: string, data: object, { id, name }: ProjectFolderOptions = {}): string {
  const projectId = id ?? makeProjectId();
  if (!isProjectId(projectId)) throw new Error('Not a project id');

  const folder = join(projectsDir, projectId);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'project.json'), JSON.stringify({ ...data, projectId }));
  if (name !== undefined) writeFileSync(join(folder, 'name.txt'), name);
  return projectId;
}

/** the project data a project folder holds, as the file has it */
export function readProjectData<T = Record<string, any>>(projectsDir: string, id: string): T {
  return JSON.parse(readFileSync(join(projectsDir, id, 'project.json'), 'utf-8'));
}
