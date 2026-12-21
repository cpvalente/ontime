import { type Dirent, PathLike, type Stats, constants, existsSync, mkdirSync } from 'fs';
import { access, copyFile, cp, mkdir, readFile, readdir, rename, rm, stat, unlink } from 'fs/promises';
import { basename, dirname, join, parse } from 'path';

import { TextFile } from 'lowdb/node';
import { LogOrigin } from 'ontime-types';
import { getErrorMessage } from 'ontime-utils';

import * as logger from '../api-data/logs/logs.service.js';
import { consoleError } from './console.js';
import { is } from './is.js';

/**
 * @description Creates a directory if it doesn't exist
 * @param {string} directory - directory that should exist or will be created
 */
export function ensureDirectory(directory: string): void {
  if (!existsSync(directory)) {
    try {
      mkdirSync(directory, { recursive: true });
    } catch (err) {
      throw new Error(`Could not create directory: ${err}`);
    }
  }
}

/**
 * Lists all files in a directory
 */
export async function getFilesFromFolder(folderPath: string): Promise<string[]> {
  return readdir(folderPath);
}

/**
 * @description Takes a filename and removes the extension
 * @param {string} filename - filename with extension
 */
export const removeFileExtension = (filename: string): string => {
  return parse(filename).name;
};

/**
 * Generates a unique file name within the specified directory.
 * If a file with the same name already exists, appends a counter to the filename.
 */
export function generateUniqueFileName(directory: string, filename: string): string {
  let uniqueFilename = filename;

  while (fileExists(uniqueFilename)) {
    // Append counter to filename if the file exists.
    uniqueFilename = incrementProjectNumber(uniqueFilename);
  }

  return uniqueFilename;

  function fileExists(name: string) {
    return existsSync(join(directory, name));
  }
}

/**
 * Utility naively checks for paths on whether it includes directories
 */
export function isPath(filePath: string): boolean {
  return filePath !== basename(filePath);
}

/**
 * Recursively copies a directory and its contents.
 * @param {string} src - The source directory.
 * @param {string} dest - The destination directory.
 * @param {Function} filter - Called with each path, a path it answers false for is not copied.
 */
export async function copyDirectory(src: string, dest: string, filter?: (source: string) => boolean) {
  await cp(src, dest, { recursive: true, filter });
}

/**
 * @throws if the file already exits
 * workaround avoids origin errors in docker deployments
 * EXDEV cross-device link not permitted
 */
export async function dockerSafeRename(oldPath: PathLike, newPath: PathLike) {
  try {
    await copyFile(oldPath, newPath, constants.COPYFILE_EXCL);
    await unlink(oldPath);
  } catch (error) {
    // for securely reasons we should not let the error or fs leak server file path up the error chain
    if (is.object(error) && 'code' in error && error.code === 'EEXIST') {
      consoleError(`rename error: File already exists ${newPath}`);
      throw new Error(`File already exists`);
    }
    consoleError(`rename error ${error}`);
    throw new Error('Unknown file rename error');
  }
}

/**
 * finds potential file index number in our (*) format and increments
 * the number section (*) must be separated from the name by a space
 * @example incrementProjectNumber('test(1).json') -> 'test(1).json'
 * @example incrementProjectNumber('test (1).json') -> 'test(2).json'
 */
export function incrementProjectNumber(path: string): string {
  const { dir, name, ext } = parse(path);

  if (!name.endsWith(')')) return join(dir, `${name} (1)${ext}`);

  const openingParenIndex = name.lastIndexOf(' (');
  if (openingParenIndex === -1) return join(dir, `${name} (1)${ext}`);

  const maybeNumber = Number(name.slice(openingParenIndex + 2, -1));
  if (isNaN(maybeNumber)) return join(dir, `${name} (1)${ext}`);

  return join(dir, `${name.slice(0, openingParenIndex)} (${maybeNumber + 1})${ext}`);
}

/**
 * @description Delete file from system
 */
export const deleteFile = async (filePath: string) => {
  return await unlink(filePath).catch((error) => {
    logger.warning(LogOrigin.Server, 'File delete failed', { error: getErrorMessage(error) });
  });
};

export function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error;
}

/**
 * Returns file stats, or null if the path does not exist.
 * Re-throws any error that is not ENOENT.
 */
export async function statIfExists(filePath: string): Promise<Stats | null> {
  try {
    return await stat(filePath);
  } catch (error) {
    if (isNodeError(error) && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

/**
 * Reads a text file, or returns null if the path does not exist.
 * Re-throws any error that is not ENOENT.
 */
export async function readTextIfExists(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, { encoding: 'utf8' });
  } catch (error) {
    if (isNodeError(error) && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

/**
 * Writes a text file, creating the directory it lives in if needed.
 * The write is atomic (temp file and rename), so a reader never sees half a file
 */
export async function writeTextFile(filePath: string, content: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await new TextFile(filePath).write(content);
}

/**
 * Recursively deletes a directory and all its contents.
 * No-op if the directory does not exist.
 */
export async function deleteDirectory(directoryPath: string): Promise<void> {
  await rm(directoryPath, { recursive: true, force: true });
}

/**
 * Returns directory entries with file type information.
 */
export async function readDirectoryEntries(directoryPath: string): Promise<Dirent[]> {
  return readdir(directoryPath, { withFileTypes: true });
}

/**
 * Returns true if the file exists and is readable, false if it does not exist.
 * Re-throws any error that is not ENOENT.
 */
export async function fileIsReadable(filePath: string): Promise<boolean> {
  try {
    await access(filePath, constants.R_OK);
    return true;
  } catch (error) {
    if (isNodeError(error) && error.code === 'ENOENT') return false;
    throw error;
  }
}

const retriedRenameCodes = new Set(['EPERM', 'EACCES', 'EBUSY']);
/** about 1.5 s in all */
const renameBackoffMs = [50, 100, 200, 400, 750];

/**
 * Renames a file or folder, retrying while another program holds a handle on it (antivirus and indexers on Windows)
 * @throws the last error, when the rename still fails after the retries or for any other reason
 */
export async function renameWithRetry(
  from: string,
  to: string,
  { renameFn = rename, backoff = renameBackoffMs }: { renameFn?: typeof rename; backoff?: number[] } = {},
): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await renameFn(from, to);
    } catch (error) {
      if (!(isNodeError(error) && retriedRenameCodes.has(error.code ?? '')) || attempt >= backoff.length) throw error;
      await new Promise((resolve) => setTimeout(resolve, backoff[attempt]));
    }
  }
}
