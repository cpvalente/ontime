import { readFile } from 'fs/promises';
import { extname, join } from 'path';

import { DatabaseModel } from 'ontime-types';
import { generateId } from 'ontime-utils';

import { dockerSafeRename, ensureDirectory, getFilesFromFolder, isNodeError } from '../../utils/fileManagement.js';

/**
 * Moves an uploaded image into the assets folder of a project
 * Each upload gets a unique filename, so a replaced logo never shares a name with the old one.
 * @param filePath where the upload is
 * @param name original file name, for its extension
 * @param assetsDir the assets folder of the project
 * @returns the generated filename
 */
export async function handleImageUpload(filePath: string, name: string, assetsDir: string): Promise<string> {
  ensureDirectory(assetsDir);
  const filename = `${generateId()}${extname(name).toLowerCase()}`;
  await dockerSafeRename(filePath, join(assetsDir, filename));
  return filename;
}

/**
 * Lists the project files in the folder a project to start with is placed in
 * A folder which does not exist has none
 */
export async function listSeedFiles(directory: string): Promise<string[]> {
  try {
    return (await getFilesFromFolder(directory)).filter(isLooseProjectFile);
  } catch (error) {
    if (isNodeError(error) && error.code === 'ENOENT') return [];
    throw error;
  }
}

/**
 * Whether a file name is a project file, which is a `.json` file
 * Dotfiles never are (eg: the temp files of a save)
 */
export function isLooseProjectFile(file: string): boolean {
  return !file.startsWith('.') && extname(file).toLowerCase() === '.json';
}

const maxNameLength = 100;
const untitledName = 'untitled';

/**
 * The one place a project name is cleaned: NFC, control characters and runs of whitespace become one space,
 * trimmed, at most 100 characters, and `untitled` when nothing is left
 */
export function normaliseName(value: unknown): string {
  const text = typeof value === 'string' ? value : '';
  const cleaned = text
    .normalize('NFC')
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return truncate(cleaned, maxNameLength).trim() || untitledName;
}

/** cuts a text without leaving half a character at its end, eg: of an emoji, which cannot be encoded in a URL */
function truncate(text: string, length: number): string {
  return text.slice(0, length).replace(/[\uD800-\uDBFF]$/, '');
}

/** Whether a project has the name, whatever the case */
export function isNameTaken(name: string, existing: string[]): boolean {
  const lower = normaliseName(name).toLowerCase();
  return existing.some((other) => normaliseName(other).toLowerCase() === lower);
}

/**
 * Gives a name a number when it is taken, whatever the case, and keeps the result within the name limit
 * @example uniqueName('show', ['Show', 'show (1)']) => 'show (2)'
 */
export function uniqueName(name: string, existing: string[]): string {
  // a longer number is part of the name, eg: a timestamp, and may be too large to count from
  const numbered = /^(.*) \((\d{1,6})\)$/.exec(name);
  const base = numbered ? numbered[1] : name;
  let count = numbered ? Number(numbered[2]) : 0;
  let candidate = name;
  while (isNameTaken(candidate, existing)) {
    count++;
    const suffix = ` (${count})`;
    candidate = `${truncate(base, maxNameLength - suffix.length).trimEnd()}${suffix}`;
  }
  return candidate;
}

/**
 * Appends a suffix to a name, a name which already ends in the suffix keeps a single one
 * The suffix may be followed by a uniqueness number, which is dropped (numbering is applied again by the caller)
 * @example appendToNameOnce('show (recovered) (1)', '(recovered)') => 'show (recovered)'
 */
export function appendToNameOnce(name: string, suffix: string): string {
  const escaped = suffix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const base = name.replace(new RegExp(`( ${escaped})+( \\(\\d+\\))?$`), '');
  return `${base} ${suffix}`;
}

/**
 * Parses a project file and returns the JSON object
 * @throws It will throw an error if it cannot read or parse the file
 */
export async function parseJsonFile(filePath: string): Promise<Partial<DatabaseModel>> {
  if (extname(filePath).toLowerCase() !== '.json') {
    throw new Error('Invalid file type');
  }

  const data = JSON.parse(await readFile(filePath, 'utf-8'));
  if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error('Not a project');
  return data;
}
