import { DatabaseModel } from 'ontime-types';

import { ONTIME_VERSION } from '../../../ONTIME_VERSION.js';
import { is } from '../../../utils/is.js';
import * as v3 from './db.migration.v3.js';
import * as v5 from './db.migration.v5.js';

function getMajorVersion(jsonData: Partial<DatabaseModel>): number {
  const version: unknown = is.object(jsonData.settings) ? (jsonData.settings as { version?: unknown }).version : null;
  return typeof version === 'string' ? Number.parseInt(version, 10) : NaN;
}

/** Whether a project file is from before v5, which only starting a new project from it can read */
export function isLegacyProject(jsonData: Partial<DatabaseModel>): boolean {
  return getMajorVersion(jsonData) < 5 || v5.shouldMigrateToV5(jsonData);
}

/**
 * Converts a project file from v3 or v4 to the current format, the parser checks the result
 * @throws the file cannot be converted
 */
export function migrateLegacyProject(jsonData: Partial<DatabaseModel>): Partial<DatabaseModel> {
  if (getMajorVersion(jsonData) < 3) throw new Error('Projects from before v3 cannot be converted');
  const v4Data = v3.shouldUseThisMigration(jsonData) ? v3.migrateAllData(jsonData) : jsonData;
  const v5Data = v5.shouldMigrateToV5(v4Data) ? v5.migrateToV5(v4Data) : v4Data;
  // the version says which format a file is in, a file without settings is refused by the parser
  return v5Data.settings ? { ...v5Data, settings: { ...v5Data.settings, version: ONTIME_VERSION } } : v5Data;
}
