import { basename } from 'node:path';

import { RefetchKey, type TranslationObject, langEn } from 'ontime-types';

import { defaultCss } from '../../bundle/bundledCss.js';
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
  notifyChange({ target: RefetchKey.CssOverride });
}

/**
 * Reads the custom language of the loaded project
 * Only texts which the views still have are kept, a file can be edited by hand or be from an older version
 * A project without a file, or with one which is not a JSON object, has none
 */
export async function readUserTranslation(): Promise<TranslationObject> {
  const file = await readTextIfExists(getLoadedProjectPaths().translations);
  if (file === null) return {};
  try {
    const texts = Object.entries(JSON.parse(file) ?? {});
    return Object.fromEntries(texts.filter(([key, text]) => Object.hasOwn(langEn, key) && typeof text === 'string'));
  } catch {
    return {};
  }
}

/**
 * Replaces the custom language of the loaded project
 * @param translation the texts which are not in English
 */
export async function writeUserTranslation(translation: TranslationObject) {
  await writeTextFile(getLoadedProjectPaths().translations, JSON.stringify(translation, null, 2));
  notifyChange({ target: RefetchKey.Translation });
}
