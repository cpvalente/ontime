import { readFile, readdir, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { crc32 } from 'node:zlib';

import { type Entry, type ZipFile, fromBuffer } from 'yauzl';
import { ZipFile as ZipWriter } from 'yazl';

import { customViewIndexFilename, isValidCustomViewSlug } from '../../api-data/custom-views/customViews.utils.js';
import { isImageFileName, isLogoName } from '../../api-data/project-data/projectData.parser.js';
import { InvalidProjectArchive, ProjectTooLarge } from './project.errors.js';
import { type ProjectFiles, layout } from './project.store.js';

/** how large the files of a project can be together, for an export and for an import, so an export always imports */
export const maxProjectSize = 10_000_000;
/** a project of files which do not compress is a little larger as an archive */
export const maxArchiveSize = maxProjectSize + 100_000;

const root = layout('');
/** what file systems take, a longer name cannot be written */
const maxFileNameBytes = 255;
const singleFiles = new Set([root.file, root.name, root.css, root.translations]);

/**
 * Whether a path, relative to the project's folder, is a file which moves with the project
 * Backups, temp files and files Ontime does not know stay behind
 * An archive is untrusted: only a path which passes is ever joined to a folder and written
 */
export function isProjectPath(path: string): boolean {
  if (singleFiles.has(path)) return true;
  const [folder, name, file, ...rest] = path.split('/');
  if (rest.length > 0) return false;
  if (folder === root.assets) {
    // a colon names a drive or a data stream on Windows
    const isSafeName = isLogoName(name) && !/[:\p{Cc}]/u.test(name) && Buffer.byteLength(name) <= maxFileNameBytes;
    return file === undefined && isSafeName && isImageFileName(name);
  }
  return folder === root.views && isValidCustomViewSlug(name) && file === customViewIndexFilename;
}

/**
 * Reads the files of a project folder which move with the project
 * @returns the files, and how many were left out which the user may have put there
 * @throws {ProjectTooLarge}
 */
export async function readProjectFolder(folder: string): Promise<{ files: ProjectFiles; skipped: number }> {
  const files: ProjectFiles = new Map();
  let size = 0;
  let skipped = 0;
  for (const entry of await readdir(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const filePath = join(entry.parentPath, entry.name);
    const path = relative(folder, filePath).split(sep).join('/');
    if (!isProjectPath(path)) {
      if (!path.startsWith(`${root.backups}/`) && !entry.name.startsWith('.')) skipped++;
      continue;
    }
    size += (await stat(filePath)).size;
    if (size > maxProjectSize) throw new ProjectTooLarge(maxProjectSize);
    files.set(path, await readFile(filePath));
  }
  return { files, skipped };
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
 * @throws {ProjectTooLarge}
 */
export async function unpackProject(archive: Buffer): Promise<{ files: ProjectFiles; skipped: number }> {
  const files: ProjectFiles = new Map();
  let entries: Entry[];
  let zip: ZipFile;
  try {
    zip = await openZip(archive);
    entries = (await listEntries(zip)).filter((entry) => !entry.fileName.endsWith('/'));
  } catch (error) {
    throw new InvalidProjectArchive({ cause: error });
  }

  const projectEntries = entries.filter((entry) => isProjectPath(entry.fileName));
  // reading an entry stops at the size it declares, so this holds for what is unpacked too
  const size = projectEntries.reduce((total, entry) => total + entry.uncompressedSize, 0);
  if (size > maxProjectSize) throw new ProjectTooLarge(maxProjectSize);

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
