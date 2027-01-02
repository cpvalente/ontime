import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

import { type CustomViewSummary } from 'ontime-types';
import { isValidCustomViewSlug } from 'ontime-utils';

import { defaultDemoHtml, demoViewSlug } from '../../bundle/bundledDemoHtml.js';
import { assertFileFits } from '../../services/project-service/project.archive.js';
import { getLoadedProjectPaths } from '../../services/project-service/project.service.js';
import {
  deleteDirectory,
  ensureDirectory,
  fileIsReadable,
  isNodeError,
  readDirectoryEntries,
  statIfExists,
  writeTextFile,
} from '../../utils/fileManagement.js';
import { generateShareUrl, hashedPassword, hashedReadPassword } from '../session/session.service.js';
import {
  CustomViewExistsError,
  CustomViewFileError,
  CustomViewNameError,
  CustomViewNotFoundError,
} from './customViews.errors.js';
import { customViewIndexFilename } from './customViews.utils.js';

/**
 * Patterns that indicate external resource loading.
 * Custom views must be self-contained single HTML files with only inline CSS and JavaScript.
 */
const forbiddenHtmlPatterns: { pattern: RegExp; message: string }[] = [
  { pattern: /<script[^>]+src\s*=/i, message: 'External scripts are not allowed. Use inline <script> instead.' },
  {
    pattern: /<link[^>]+rel\s*=\s*["']?stylesheet["']?/i,
    message: 'External stylesheets are not allowed. Use inline <style> instead.',
  },
  { pattern: /<iframe[\s>]/i, message: 'Iframes are not allowed.' },
];

export function validateHtmlContent(content: string): void {
  const htmlDoctype = /^\s*<!doctype\s+html[\s>]/i;
  const htmlTag = /^\s*<html[\s>]/i;
  if (!htmlDoctype.test(content) && !htmlTag.test(content)) {
    throw new CustomViewFileError(
      'File does not appear to be valid HTML. Expected <!DOCTYPE html> or <html> at the start.',
    );
  }

  for (const { pattern, message } of forbiddenHtmlPatterns) {
    if (pattern.test(content)) {
      throw new CustomViewFileError(message);
    }
  }
}

/** the folder of the views of the loaded project */
function getViewsFolder(): string {
  return getLoadedProjectPaths().views;
}

export function resolveCustomViewDirectory(slug: string): string {
  if (!isValidCustomViewSlug(slug)) {
    throw new CustomViewNameError();
  }

  return resolve(getViewsFolder(), slug);
}

export function getPathToCustomView(slug: string): string {
  return join(resolveCustomViewDirectory(slug), customViewIndexFilename);
}

export interface CustomViewUploadFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export const customViewMaxFileSize = 4_000_000; // 4MB
export function validateCustomViewUpload(file: CustomViewUploadFile | undefined): CustomViewUploadFile {
  if (!file) {
    throw new CustomViewFileError('File not found');
  }

  const fileName = file.originalname.trim().toLowerCase();
  if (fileName !== customViewIndexFilename) {
    throw new CustomViewFileError('Only index.html uploads are supported');
  }

  if (file.size === 0) {
    throw new CustomViewFileError('Uploaded file is empty');
  }

  if (file.size > customViewMaxFileSize) {
    throw new CustomViewFileError(`File size limit (${customViewMaxFileSize / 1_000_000}MB) exceeded`);
  }

  const content = file.buffer.toString('utf-8');
  validateHtmlContent(content);
  // everyone who can open the view would get it, eg: from a page saved in the browser instead of downloaded
  if ([hashedPassword, hashedReadPassword].some((token) => token && content.includes(token))) {
    throw new CustomViewFileError(
      'The page holds an access token of Ontime. Remove it: a view finds its token in window.ontimeToken. To change a view, start from its download, not from a page saved in the browser.',
    );
  }

  return file;
}

export async function listCustomViews(): Promise<CustomViewSummary[]> {
  const folder = getViewsFolder();
  // a project which never had a view has no folder, and listing does not create it
  if ((await statIfExists(folder)) === null) return [];

  const entries = await readDirectoryEntries(folder);
  const views: CustomViewSummary[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || !isValidCustomViewSlug(entry.name)) continue;

    const indexStats = await statIfExists(getPathToCustomView(entry.name));
    if (!indexStats?.isFile()) continue;

    views.push({ slug: entry.name });
  }

  return views.sort((a, b) => a.slug.localeCompare(b.slug));
}

/**
 * A link which opens a view on a screen without a login
 * Views show data, so the link only gives read access when the server has a read password
 */
export function getCustomViewLink(slug: string, baseUrl: string): string {
  return generateShareUrl(baseUrl, `external/${slug}/`, {
    authenticate: true,
    lockConfig: false,
    lockNav: false,
    hash: hashedReadPassword ?? hashedPassword,
  }).toString();
}

/**
 * A view is replaced atomically, so a failed write keeps the old one
 * @throws {CustomViewExistsError} the name is taken and the caller did not ask to replace the view
 * @throws {ProjectTooLarge | TooManyProjectFiles} with this view the project could not be exported
 */
export async function uploadCustomView(
  slug: string,
  file: CustomViewUploadFile | undefined,
  replace: boolean,
): Promise<CustomViewSummary> {
  const uploadFile = validateCustomViewUpload(file);
  const filePath = getPathToCustomView(slug);
  await assertFileFits(getLoadedProjectPaths().folder, uploadFile.size, `views/${slug}/${customViewIndexFilename}`);

  if (replace) {
    await writeTextFile(filePath, uploadFile.buffer.toString('utf-8'));
    return { slug };
  }

  ensureDirectory(dirname(filePath));
  // the file system refuses a name which exists, so two uploads at once cannot both have it
  await writeFile(filePath, uploadFile.buffer, { flag: 'wx' }).catch((error) => {
    throw isNodeError(error) && error.code === 'EEXIST' ? new CustomViewExistsError(slug) : error;
  });
  return { slug };
}

export async function getCustomViewDownloadPath(slug: string): Promise<string> {
  const indexFile = getPathToCustomView(slug);

  if (!(await fileIsReadable(indexFile))) {
    throw new CustomViewNotFoundError(slug);
  }

  return indexFile;
}

/** Line endings are read as \n, so a text of a page made on Windows is found again */
export async function readCustomView(slug: string): Promise<string> {
  const html = await readFile(await getCustomViewDownloadPath(slug), 'utf-8');
  return html.replaceAll('\r\n', '\n');
}

export async function restoreDemoView(): Promise<CustomViewSummary> {
  await writeTextFile(getPathToCustomView(demoViewSlug), defaultDemoHtml);
  return { slug: demoViewSlug };
}

/** A view which is not there is already deleted */
export async function deleteCustomView(slug: string): Promise<void> {
  await deleteDirectory(resolveCustomViewDirectory(slug));
}
