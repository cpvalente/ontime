import { basename } from 'node:path';

import { RefetchKey, type TranslationObject } from 'ontime-types';

import { defaultCss } from '../../bundle/bundledCss.js';
import { defaultTranslation } from '../../bundle/bundledTranslations.js';
import { notifyChange } from '../../services/change-service/change.service.js';
import { assertFileFits } from '../../services/project-service/project.archive.js';
import { getLoadedProjectPaths } from '../../services/project-service/project.service.js';
import { readTextIfExists, writeTextFile } from '../../utils/fileManagement.js';

/**
 * Reads the css override of the loaded project
 * A project without one gets the bundled default, which is not written until the user saves
 * @returns css contents in the file
 */
export async function readCssFile(): Promise<string> {
  const css = await readTextIfExists(getLoadedProjectPaths().css);
  return css ?? defaultCss;
}

/**
 * Writes the css override of the loaded project
 * @param css the updated css to write to file
 * @throws {ProjectTooLarge} it can hold fonts and images, so it counts
 */
export async function writeCssFile(css: string) {
  const { folder, css: filePath } = getLoadedProjectPaths();
  // restoring the default must work on a project which is already at the limit
  if (css !== defaultCss) await assertFileFits(folder, Buffer.byteLength(css), basename(filePath));
  await writeTextFile(filePath, css);
  notifyChange(RefetchKey.CssOverride);
}

/**
 * Reads the custom translations of the loaded project
 * Only string values are kept, since a view renders them as text
 * A project without a file, or with one which is not a JSON object, gets the bundled default
 * The default is not written until the user saves
 */
export async function readUserTranslation(): Promise<Record<string, string>> {
  const text = await readTextIfExists(getLoadedProjectPaths().translations);
  return parseTranslation(text) ?? JSON.parse(defaultTranslation);
}

function parseTranslation(text: string | null): Record<string, string> | null {
  if (text === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  return Object.fromEntries(Object.entries(parsed).filter(([, value]) => typeof value === 'string'));
}

/**
 * Writes the custom translations of the loaded project
 * @param translations the updated translations to write to file
 */
export async function writeUserTranslation(translations: TranslationObject) {
  await writeTextFile(getLoadedProjectPaths().translations, JSON.stringify(translations, null, 2));
  notifyChange(RefetchKey.Translation);
}
