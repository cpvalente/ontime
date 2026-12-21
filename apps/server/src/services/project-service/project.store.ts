import type { Stats } from 'fs';
import { copyFile, readdir, stat } from 'fs/promises';
import { basename, join } from 'path';

import { LogOrigin } from 'ontime-types';
import { getErrorMessage } from 'ontime-utils';

import * as logger from '../../api-data/logs/logs.service.js';
import { parseRevision } from '../../api-data/rundown/rundown.parser.js';
import { InvalidInputError } from '../../middleware/errors.js';
import { isProjectId, makeProjectId } from '../../models/dataModel.js';
import { publicDir } from '../../setup/index.js';
import {
  copyDirectory,
  deleteDirectory,
  ensureDirectory,
  generateUniqueFileName,
  isNodeError,
  readTextIfExists,
  renameWithRetry,
  statIfExists,
  writeTextFile,
} from '../../utils/fileManagement.js';
import { ProjectExists, ProjectNotFound } from './project.errors.js';
import { isLooseProjectFile, isNameTaken, normaliseName, parseJsonFile, uniqueName } from './project.utils.js';

export type ProjectEntry = {
  id: string;
  /** what the user calls the project, kept in the project's folder and unique among projects whatever the case */
  name: string;
  title: string;
  revision: number;
  updatedAt: string;
};

/** the entry and the state of the project file it was read at */
type ProjectRecord = ProjectEntry & { mtimeMs: number; size: number };

/** a project as its file stores it, which is not the shape the app works with */
type StoredProject = ProjectFields & { projectId: string; [field: string]: unknown };
type ProjectFields = { projectId: string; project?: { title?: unknown }; revision?: unknown };

/** what a new project's folder starts with */
type FolderSource = {
  /** absolute path of a folder which is copied, resolved by the caller */
  folderFrom?: string;
  /** files copied into the assets folder, under their own names */
  assetFiles?: string[];
  /** the file the project was read from, kept as a backup when it was converted or repaired */
  original?: string;
  /** the index.html of custom views the folder starts with, by slug */
  views?: Record<string, string>;
};

type AddOptions = FolderSource & {
  name: string;
  /** keep the name as it is: a taken name throws, otherwise it gets a number */
  exact?: boolean;
};

type RenameOptions = {
  /** give the project a numbered name when the name is taken, otherwise a taken name throws */
  unique?: boolean;
};

/**
 * The only code that adds, renames, removes or copies project files and folders, and that joins project paths
 * (electron's reveal joins <projects>/<uuid> itself, with the same uuid check)
 * A project is the folder named by its id, which holds project.json: that file existing is what makes the project
 * The index lives in memory, so a scan only parses the files which changed
 */
export function createProjectStore(root: string) {
  const index = new Map<string, ProjectRecord>();
  /** loose files and folders which cannot be read, which the last scan did not list */
  let skippedCount = 0;
  /** what was reported is not reported again on every scan */
  const warned = new Set<string>();
  let queue: Promise<unknown> = Promise.resolve();

  /** mutations run one at a time, so unique names and the index cannot race */
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = queue.then(task);
    queue = result.catch(() => {});
    return result;
  }

  function warnOnce(message: string, meta: { project: string; reason?: string; error?: string }) {
    const key = `${message}:${meta.project}`;
    if (warned.has(key)) return;
    warned.add(key);
    logger.warning(LogOrigin.Server, message, meta);
  }

  /**
   * Deletes a build folder, which is never a project
   * One which cannot be deleted, eg: a locked file, is left for the next scan and never stops the server
   */
  async function discard(partial: string) {
    await deleteDirectory(partial).catch((error) => {
      warnOnce('Project folder not deleted', { project: basename(partial), error: getErrorMessage(error) });
    });
  }

  /** the folder of a project, which holds everything it owns */
  function paths(id: string) {
    if (!isProjectId(id)) throw new InvalidInputError('Invalid project id');
    return layout(join(root, id));
  }

  function toEntry({ mtimeMs: _mtimeMs, size: _size, ...entry }: ProjectRecord): ProjectEntry {
    return entry;
  }

  function list(): ProjectEntry[] {
    return [...index.values()].map(toEntry);
  }

  function get(id: string): ProjectEntry | undefined {
    const record = index.get(id);
    return record && toEntry(record);
  }

  /** how many entries the last scan did not list */
  function skipped(): number {
    return skippedCount;
  }

  function names(except?: string): string[] {
    return [...index.values()].filter((record) => record.id !== except).map((record) => record.name);
  }

  /**
   * Builds a new project in its own build folder: a copy of another project's folder, files for its assets and views,
   * then the project file and the name, and renames it in, so a crash leaves a folder the next scan deletes
   */
  async function buildProject(id: string, data: StoredProject, name: string, source: FolderSource) {
    const { folder } = paths(id);
    const partial = `${folder}.tmp`;
    const build = layout(partial);
    await deleteDirectory(partial);
    try {
      await fillFolder(partial, source);
      await writeTextFile(build.file, JSON.stringify(data, null, 2));
      await writeTextFile(build.name, name);
      await renameWithRetry(partial, folder);
    } catch (error) {
      await discard(partial);
      throw error;
    }
  }

  async function fillFolder(partial: string, { folderFrom, assetFiles = [], original, views = {} }: FolderSource) {
    if (folderFrom && (await statIfExists(folderFrom)) !== null) {
      // the backups belong to the project they were made for, dotfiles are temp files of a save in progress
      const { backups } = layout(folderFrom);
      await copyDirectory(
        folderFrom,
        partial,
        (path) => path === folderFrom || (path !== backups && !basename(path).startsWith('.')),
      );
    }
    const build = layout(partial);
    if (assetFiles.length > 0) {
      const assets = build.assets;
      ensureDirectory(assets);
      for (const file of assetFiles) await copyFile(file, join(assets, basename(file)));
    }
    if (original) {
      ensureDirectory(build.backups);
      await copyFile(original, join(build.backups, 'project.json'));
    }
    for (const [slug, html] of Object.entries(views)) {
      await writeTextFile(join(build.views, slug, 'index.html'), html);
    }
  }

  /** the name of a project is its name file, or its title when the file is missing or empty */
  async function readName(id: string, title: string): Promise<string> {
    const text = await readTextIfExists(paths(id).name);
    return normaliseName(text?.trim() || title);
  }

  /** the name of a project which may not be listed, eg: its project file is gone, empty when nothing is known */
  async function findName(id: string): Promise<string> {
    const listed = index.get(id);
    if (listed) return listed.name;
    const text = await readTextIfExists(paths(id).name).catch(() => null);
    return text?.trim() ? normaliseName(text) : '';
  }

  function recordFor(id: string, name: string, fields: ProjectFields, stats: Stats): ProjectRecord {
    return {
      id,
      name,
      title: typeof fields.project?.title === 'string' ? fields.project.title : '',
      revision: parseRevision(fields.revision),
      updatedAt: stats.mtime.toISOString(),
      mtimeMs: stats.mtimeMs,
      size: stats.size,
    };
  }

  /**
   * reads the project, or reuses its record when the file is as the last scan saw it
   * the id in the file is not trusted, the folder names the project
   * @returns null for a folder without a project file
   */
  async function inspect(id: string): Promise<ProjectRecord | null> {
    const { file } = paths(id);
    const stats = await statIfExists(file);
    if (!stats?.isFile()) return null;
    const known = index.get(id);
    if (known && known.mtimeMs === stats.mtimeMs && known.size === stats.size) {
      return { ...known, name: await readName(id, known.title) };
    }

    const fields = await readFields(id, file);
    const title = typeof fields.project?.title === 'string' ? fields.project.title : '';
    // with the state from before the read, so a save in between is read again by the next scan
    return recordFor(id, await readName(id, title), fields, stats);
  }

  /** a damaged project is listed by its name, so the user can find it, delete it or see why it does not load */
  async function readFields(id: string, file: string): Promise<ProjectFields> {
    try {
      const fields = await parseJsonFile(file);
      return { ...fields, projectId: id };
    } catch (error) {
      // the disk refused the read, which says nothing about the file: the next scan tries again
      if (isNodeError(error)) throw error;
      warnOnce('Project file damaged', { project: id, error: getErrorMessage(error) });
      return { projectId: id };
    }
  }

  async function runScan() {
    ensureDirectory(root);
    const records: ProjectRecord[] = [];
    let skippedEntries = 0;
    const entries = await readdir(root, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile() && isLooseProjectFile(entry.name)) {
        skippedEntries++;
        warnOnce('Project skipped', { project: entry.name, reason: 'loose-file' });
      } else if (entry.isDirectory() && entry.name.endsWith('.tmp') && isProjectId(entry.name.slice(0, -4))) {
        // left by a crash while building or removing a project, it holds nothing the project folder does not
        await discard(join(root, entry.name));
      } else if (entry.isDirectory() && isProjectId(entry.name)) {
        try {
          const record = await inspect(entry.name);
          if (record) records.push(record);
          else warnOnce('Project folder without a project file', { project: entry.name });
        } catch (error) {
          skippedEntries++;
          warnOnce('Project skipped', { project: entry.name, reason: 'unreadable', error: getErrorMessage(error) });
        }
      }
    }
    records.sort(byName);

    skippedCount = skippedEntries;
    index.clear();
    records.forEach((record) => index.set(record.id, record));
  }

  function scan() {
    return enqueue(runScan);
  }

  /**
   * Adds a project: its folder, with the project file and the name, and a copy of another project's folder when given
   * A taken name gets a number, unless the name must be exact, and a taken id (or a folder of that id) gets a new id
   * @throws {ProjectExists} the name is taken and must be exact
   */
  function add(data: StoredProject, { name: rawName, exact = false, ...source }: AddOptions) {
    return enqueue(async () => {
      if (!isProjectId(data.projectId)) throw new InvalidInputError('Invalid project id');
      const name = normaliseName(rawName);
      if (exact && isNameTaken(name, names())) throw new ProjectExists(name);
      // decided in the queue, so two adds of the same id cannot both keep it
      // a folder which is there is never built over, whether or not it is a project
      const taken = index.has(data.projectId) || (await statIfExists(paths(data.projectId).folder)) !== null;
      const id = taken ? makeProjectId() : data.projectId;
      const stored = { ...data, projectId: id };
      const finalName = exact ? name : uniqueName(name, names());

      await buildProject(id, stored, finalName, source);

      const record = recordFor(id, finalName, stored, await stat(paths(id).file));
      index.set(id, record);
      return toEntry(record);
    });
  }

  /**
   * Renames a project by writing its name file, the project file is not touched
   * @throws {ProjectNotFound}
   * @throws {ProjectExists} another project has the name, whatever the case
   */
  function rename(id: string, rawName: string, { unique = false }: RenameOptions = {}) {
    return enqueue(async () => {
      const record = index.get(id);
      if (!record) throw new ProjectNotFound(id);
      const name = normaliseName(rawName);

      const others = names(id);
      if (!unique && isNameTaken(name, others)) throw new ProjectExists(name);
      const target = unique ? uniqueName(name, others) : name;
      await writeTextFile(paths(id).name, target);

      const renamed = { ...record, name: target };
      index.set(id, renamed);
      return toEntry(renamed);
    });
  }

  /** keeps a copy of the project's file in its own folder, under a name not taken there, eg: before the app repairs it */
  function backUp(id: string) {
    return enqueue(async () => {
      if (!index.has(id)) throw new ProjectNotFound(id);
      const { file, backups } = paths(id);
      ensureDirectory(backups);
      await copyFile(file, join(backups, generateUniqueFileName(backups, 'project.json')));
    });
  }

  /** the folder is renamed before it is deleted, so a crash never leaves half a project listed */
  function remove(id: string) {
    return enqueue(async () => {
      if (!index.has(id)) return;

      const { folder } = paths(id);
      const partial = `${folder}.tmp`;
      await deleteDirectory(partial);
      await renameWithRetry(folder, partial).catch((error) => {
        if (!(isNodeError(error) && error.code === 'ENOENT')) throw error;
      });
      // from here the project is gone, whether or not its files can be deleted now
      index.delete(id);
      await discard(partial);
    });
  }

  /** drops the entry of a project whose file is gone, what else it owns is left for whoever restores the file */
  function forget(id: string) {
    return enqueue(async () => {
      index.delete(id);
    });
  }

  return {
    paths,
    list,
    get,
    findName,
    skipped,
    scan,
    add,
    rename,
    remove,
    forget,
    backUp,
  };
}

/** the files and folders of a project in any folder, a project's own or the one it is built in */
export function layout(folder: string) {
  return {
    folder,
    /** the project's data, the data provider writes it */
    file: join(folder, 'project.json'),
    /** the project's name, plain text */
    name: join(folder, 'name.txt'),
    assets: join(folder, 'assets'),
    views: join(folder, 'views'),
    css: join(folder, 'override.css'),
    translations: join(folder, 'translations.json'),
    /** copies of the project's file from before the app converted or repaired it */
    backups: join(folder, 'backups'),
  };
}

function byName(a: ProjectRecord, b: ProjectRecord): number {
  return a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1);
}

export const projectStore = createProjectStore(publicDir.projectsDir);
