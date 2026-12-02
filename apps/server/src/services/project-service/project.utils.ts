import { existsSync } from 'fs';
import { copyFile, readFile, stat } from 'fs/promises';
import { basename, extname, join } from 'path';

import { DatabaseModel, MaybeString, ProjectFile } from 'ontime-types';
import { generateId } from 'ontime-utils';

import { parseRevision } from '../../api-data/rundown/rundown.parser.js';
import { publicDir } from '../../setup/index.js';
import {
  dockerSafeRename,
  fileIsReadable,
  generateUniqueFileName,
  getFilesFromFolder,
  removeFileExtension,
} from '../../utils/fileManagement.js';

/**
 * Handles the upload of a new project file
 * @throws if the file already exits
 * @param filePath
 * @param name
 */
export async function handleProjectUploaded(filePath: string, name: string) {
  const newFilePath = join(publicDir.projectsDir, name);
  await dockerSafeRename(filePath, newFilePath);
}

/**
 * Handles the upload of a logo image
 * Each upload gets a unique filename so logos cannot conflict across projects.
 * @param filePath
 * @param name
 * @returns the generated filename
 */
export async function handleImageUpload(filePath: string, name: string): Promise<string> {
  const filename = `${generateId()}${extname(name)}`;
  const newFilePath = join(publicDir.logoDir, filename);
  await dockerSafeRename(filePath, newFilePath);
  return filename;
}

/**
 * Copies a logo image under a new unique filename, so a duplicated project owns its logo
 * @returns the new filename, or null if the logo file does not exist
 */
export async function duplicateLogo(logo: string): Promise<string | null> {
  if (basename(logo) !== logo) {
    return null;
  }

  const logoPath = join(publicDir.logoDir, logo);
  if (!(await fileIsReadable(logoPath))) {
    return null;
  }

  const filename = `${generateId()}${extname(logo)}`;
  await copyFile(logoPath, join(publicDir.logoDir, filename));
  return filename;
}

/**
 * Checks whether any project file references the given logo
 * We need this to make sure that old projects dont lose their logos
 * Once all projects manage their own logos this will not be needed
 */
export async function isLogoUsedInOtherProject(logo: string): Promise<boolean> {
  const projectFiles = filterProjectFiles(await getFilesFromFolder(publicDir.projectsDir));
  for (const file of projectFiles) {
    try {
      const projectFile = await parseJsonFile(join(publicDir.projectsDir, file));
      if (projectFile.project?.logo === logo) {
        return true;
      }
    } catch (_) {
      /* a file we cannot parse cannot be loaded either */
    }
  }
  return false;
}

/**
 * Asynchronously retrieves and returns an array of project files from the 'uploads' folder.
 * Each file in the 'uploads' folder is checked, and only those with a '.json' extension are processed.
 * For each qualifying file, its metadata is retrieved, including filename, creation time, and last modification time.
 *
 * @returns {Promise<Array<ProjectFile>>} A promise that resolves to an array of ProjectFile objects,
 *                                        each representing a file in the 'uploads' folder with its metadata.
 *                                        The metadata includes the filename, creation or overwriting time (updatedAt)
 *                                        and the id, title and revision saved in the file
 *
 * @throws {Error} Throws an error if there is an issue in reading the directory or fetching file statistics.
 */
export async function getProjectFiles(): Promise<ProjectFile[]> {
  const allFiles = await getFilesFromFolder(publicDir.projectsDir);
  const filteredFiles = filterProjectFiles(allFiles);

  return Promise.all(
    filteredFiles.map(async (file): Promise<ProjectFile> => {
      const filePath = join(publicDir.projectsDir, file);
      const filename = removeFileExtension(file);
      const [stats, identity] = await Promise.all([stat(filePath), readProjectIdentity(filePath)]);
      return { filename, updatedAt: stats.mtime.toISOString(), ...identity };
    }),
  );
}

/** a file which cannot be read is listed with empty values */
async function readProjectIdentity(filePath: string): Promise<Pick<ProjectFile, 'id' | 'title' | 'revision'>> {
  try {
    const { projectId, project, revision } = await parseJsonFile(filePath);
    return {
      id: typeof projectId === 'string' ? projectId : '',
      title: typeof project?.title === 'string' ? project.title : '',
      revision: parseRevision(revision),
    };
  } catch (_) {
    return { id: '', title: '', revision: 0 };
  }
}

/**
 * Checks whether a project of a given name exists
 * @param name
 */
export function doesProjectExist(name: string): MaybeString {
  const projectFilePath = getPathToProject(name);
  if (existsSync(projectFilePath)) {
    return projectFilePath;
  }
  return null;
}

/**
 * Returns the absolute path to a project file
 */
export function getPathToProject(name: string): string {
  return join(publicDir.projectsDir, name);
}

/**
 * Where a file is kept in a backup directory, eg: corrupted or migrated files
 * A file of the same name kept earlier stays, the new one gets a numbered name
 */
export function getBackupPath(directory: string, name: string): string {
  return join(directory, generateUniqueFileName(directory, name));
}

/**
 * Moves a file permanently to the corrupted directory
 */
export async function moveCorruptFile(filePath: string, name: string): Promise<void> {
  return dockerSafeRename(filePath, getBackupPath(publicDir.corruptDir, name));
}

/**
 * Given an array of file names, filters out any files that do not have a '.json' extension.
 * We assume these are project files
 */
export function filterProjectFiles(files: Array<string>): Array<string> {
  return files.filter((file) => {
    const ext = extname(file).toLowerCase();
    return ext === '.json';
  });
}

/**
 * Parses a project file and returns the JSON object
 * @throws It will throw an error if it cannot read or parse the file
 */
export async function parseJsonFile(filePath: string): Promise<Partial<DatabaseModel>> {
  if (!filePath.endsWith('.json')) {
    throw new Error('Invalid file type');
  }

  const rawdata = await readFile(filePath, 'utf-8');
  return JSON.parse(rawdata);
}
