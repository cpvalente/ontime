import { readFile, readdir, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { crc32 } from 'node:zlib';

import sanitize from 'sanitize-filename';
import { type Entry, type ZipFile, fromBuffer } from 'yauzl';
import { ZipFile as ZipWriter } from 'yazl';

import { isValidCustomViewSlug } from '../../api-data/custom-views/customViews.utils.js';
import { isImageFileName } from '../../api-data/project-data/projectData.parser.js';
import { InvalidProjectArchive, ProjectTooLarge, TooManyProjectFiles } from './project.errors.js';
import { type ProjectFiles, layout } from './project.store.js';

/** how large the files of a project can be together, for an export and for an import, so an export always imports */
export const maxProjectSize = 10_000_000;
/** a project of files which do not compress is larger as an archive, mostly by what names each file in it */
export const maxArchiveSize = maxProjectSize + 1_000_000;
/** the size does not limit empty files, and each one costs memory and a write */
export const maxProjectFiles = 1000;

const root = layout('');
/** of a whole path, so an archive cannot ask for folders nested deeper than file systems take */
const maxPathBytes = 255;
const singleFiles = new Set([root.file, root.name, root.css, root.translations]);

/**
 * Whether a path, relative to the project's folder, is a file which moves with the project
 * Backups, temp files and files Ontime does not know stay behind
 * An archive is untrusted: only a path which passes is ever joined to a folder and written
 */
export function isProjectPath(path: string): boolean {
  if (singleFiles.has(path)) return true;
  if (Buffer.byteLength(path) > maxPathBytes) return false;
  const [folder, name = '', ...rest] = path.split('/');
  if (folder === root.assets) {
    return rest.length === 0 && isPortableFileName(name) && isImageFileName(name);
  }
  // a view is served with whatever the user put next to its page, eg: images and fonts
  return folder === root.views && isValidCustomViewSlug(name) && rest.length > 0 && rest.every(isPortableFileName);
}

/** a name which can be written on any system the project moves to, eg: a colon names a data stream on Windows */
function isPortableFileName(name: string): boolean {
  return name !== '' && !name.startsWith('.') && sanitize(name) === name;
}

/** Tells which paths move, and of paths which are one file where case is ignored only the first */
function createPathFilter(): (path: string) => boolean {
  const taken = new Set<string>();
  return (path) => {
    const key = path.normalize('NFC').toLowerCase();
    if (!isProjectPath(path) || taken.has(key)) return false;
    taken.add(key);
    return true;
  };
}

function hasPathClash(paths: string[]): boolean {
  const files = new Set(paths.map((path) => path.normalize('NFC').toLowerCase()));
  return [...files].some((path) => {
    const parts = path.split('/');
    return parts.some((_, index) => index > 0 && files.has(parts.slice(0, index).join('/')));
  });
}

/** @throws {ProjectTooLarge | TooManyProjectFiles} */
function assertWithinLimits(sizes: number[]) {
  if (sizes.length > maxProjectFiles) throw new TooManyProjectFiles(maxProjectFiles);
  if (sizes.reduce((total, size) => total + size, 0) > maxProjectSize) throw new ProjectTooLarge(maxProjectSize);
}

type ProjectFile = { path: string; filePath: string; size: number };

/** @returns the files which move with the project, and how many were left out which the user may have put there */
async function listProjectFiles(folder: string): Promise<{ files: ProjectFile[]; skipped: number }> {
  const files: ProjectFile[] = [];
  const moves = createPathFilter();
  let skipped = 0;
  for (const entry of await readdir(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const filePath = join(entry.parentPath, entry.name);
    const path = relative(folder, filePath).split(sep).join('/');
    if (moves(path)) files.push({ path, filePath, size: (await stat(filePath)).size });
    else if (!path.startsWith(`${root.backups}/`) && !entry.name.startsWith('.')) skipped++;
  }
  return { files, skipped };
}

/**
 * Reads the files of a project folder which move with the project
 * @returns the files, and how many were left out which the user may have put there
 * @throws {ProjectTooLarge | TooManyProjectFiles}
 */
export async function readProjectFolder(folder: string): Promise<{ files: ProjectFiles; skipped: number }> {
  const { files, skipped } = await listProjectFiles(folder);
  assertWithinLimits(files.map(({ size }) => size));
  const contents: ProjectFiles = new Map();
  for (const { path, filePath } of files) contents.set(path, await readFile(filePath));
  return { files: contents, skipped };
}

/**
 * Refuses a file which would make a project too large to export, while the user can still act on it
 * @param size of the file about to be written
 * @param replaces path in the project's folder of the file it takes the place of
 * @throws {ProjectTooLarge | TooManyProjectFiles}
 */
export async function assertFileFits(folder: string, size: number, replaces?: string): Promise<void> {
  const { files } = await listProjectFiles(folder);
  const replaced = files.find(({ path }) => path === replaces);
  // a project which is already too large can still be made smaller
  if (replaced && size <= replaced.size) return;
  assertWithinLimits([...files.filter((file) => file !== replaced).map((file) => file.size), size]);
}

/** Packs the files of a project into a zip, with the files at its root */
export function packProject(files: ProjectFiles): Promise<Buffer> {
  const zip = new ZipWriter();
  for (const [path, content] of files) zip.addBuffer(content, path);
  zip.end();
  return buffer(zip.outputStream);
}

/**
 * Reads the files of a project from an archive, which is untrusted
 * @returns the files as they were packed, and how many were left out
 * @throws {InvalidProjectArchive} it is not a zip, it is damaged, or it has no project
 * @throws {ProjectTooLarge | TooManyProjectFiles}
 */
export async function unpackProject(archive: Buffer): Promise<{ files: ProjectFiles; skipped: number }> {
  const files: ProjectFiles = new Map();
  let zip: ZipFile;
  let entries: Entry[];
  try {
    zip = await openZip(archive);
  } catch (error) {
    throw new InvalidProjectArchive({ cause: error });
  }
  // before the entries are listed, which is what takes memory: the library reads no more than this count
  if (zip.entryCount > maxProjectFiles) throw new TooManyProjectFiles(maxProjectFiles);
  try {
    entries = (await listEntries(zip)).filter((entry) => !entry.fileName.endsWith('/'));
  } catch (error) {
    throw new InvalidProjectArchive({ cause: error });
  }

  const moves = createPathFilter();
  const projectEntries = entries.filter((entry) => moves(entry.fileName));
  // a path cannot be a file and also the folder of another, writing it would fail half way
  if (hasPathClash(projectEntries.map((entry) => entry.fileName))) throw new InvalidProjectArchive();
  // reading an entry stops at the size it declares, so this holds for what is unpacked too
  assertWithinLimits(projectEntries.map((entry) => entry.uncompressedSize));

  try {
    for (const entry of projectEntries) files.set(entry.fileName, await readEntry(zip, entry));
  } catch (error) {
    throw new InvalidProjectArchive({ cause: error });
  }
  if (!files.has(root.file)) throw new InvalidProjectArchive();
  return { files, skipped: entries.length - projectEntries.length };
}

function openZip(archive: Buffer): Promise<ZipFile> {
  return new Promise((resolve, reject) => {
    const options = { lazyEntries: true, autoClose: false, strictFileNames: true, validateEntrySizes: true };
    fromBuffer(archive, options, (error, zip) => (error ? reject(error) : resolve(zip)));
  });
}

function listEntries(zip: ZipFile): Promise<Entry[]> {
  return new Promise((resolve, reject) => {
    const entries: Entry[] = [];
    zip.on('entry', (entry: Entry) => {
      entries.push(entry);
      zip.readEntry();
    });
    zip.on('end', () => resolve(entries));
    zip.on('error', reject);
    zip.readEntry();
  });
}

async function readEntry(zip: ZipFile, entry: Entry): Promise<Buffer> {
  const content = await new Promise<Buffer>((resolve, reject) => {
    zip.openReadStream(entry, (error, stream) => (error ? reject(error) : resolve(buffer(stream))));
  });
  // the library leaves the checksum to us
  if (crc32(content) !== entry.crc32) throw new Error(`Damaged file in archive: ${entry.fileName}`);
  return content;
}
