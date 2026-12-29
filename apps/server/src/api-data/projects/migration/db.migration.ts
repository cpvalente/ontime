import { DatabaseModel, LogOrigin } from 'ontime-types';

import { ONTIME_VERSION } from '../../../ONTIME_VERSION.js';
import { is } from '../../../utils/is.js';
import * as logger from '../../logs/logs.service.js';
import * as v3 from './db.migration.v3.js';
import * as v5Automation from './db.migration.v5.automation.js';
import * as v5EndAction from './db.migration.v5.endAction.js';
import * as v5 from './db.migration.v5.js';

/** a version which cannot be read is NaN, which compares as neither older nor newer */
function parseVersion(version: unknown): { major: number; minor: number } {
  const [major, minor] = typeof version === 'string' ? version.split('.') : [];
  return { major: Number.parseInt(major, 10), minor: Number.parseInt(minor, 10) };
}

function getVersion(jsonData: Partial<DatabaseModel>) {
  return parseVersion(is.object(jsonData.settings) ? (jsonData.settings as { version?: unknown }).version : null);
}

/**
 * Whether a project file is from a newer Ontime, whose data this one would drop without knowing
 * A patch release does not change what a project stores
 */
export function isNewerProject(jsonData: Partial<DatabaseModel>): boolean {
  const file = getVersion(jsonData);
  const app = parseVersion(ONTIME_VERSION);
  return file.major > app.major || (file.major === app.major && file.minor > app.minor);
}

/** Whether a project file has a format from before v5, which only starting a new project from it can read */
export function isLegacyProject(jsonData: Partial<DatabaseModel>): boolean {
  return (
    getVersion(jsonData).major < 5 ||
    v5.shouldMigrateToV5(jsonData) ||
    v5Automation.shouldMigrateAutomations(jsonData) ||
    v5Automation.shouldMigrateEventTriggers(jsonData)
  );
}

/**
 * Converts a project file from v3 or v4 to the current format, the parser checks the result
 * @returns the project, and whether its events had end actions which wait for automations to be enabled
 * @throws the file cannot be converted
 */
export function migrateLegacyProject(jsonData: Partial<DatabaseModel>): {
  project: Partial<DatabaseModel>;
  hasInactiveEndActions: boolean;
} {
  if (getVersion(jsonData).major < 3) throw new Error('Projects from before v3 cannot be converted');
  const v4Data = v3.shouldUseThisMigration(jsonData) ? v3.migrateAllData(jsonData) : jsonData;
  const { db, inactive } = v5EndAction.migrateEndActions(
    migrateAutomations(v5.shouldMigrateToV5(v4Data) ? v5.migrateToV5(v4Data) : v4Data),
  );
  // the version says which format a file is in, a file without settings is refused by the parser
  const project = db.settings ? { ...db, settings: { ...db.settings, version: ONTIME_VERSION } } : db;
  return { project, hasInactiveEndActions: inactive > 0 };
}

/** Moves the triggers onto their automations, and gives the event triggers the same shape */
function migrateAutomations(jsonData: Partial<DatabaseModel>): Partial<DatabaseModel> {
  let migrated = jsonData;
  if (v5Automation.shouldMigrateAutomations(migrated)) {
    const { db, droppedTriggers } = v5Automation.migrateAutomations(migrated);
    if (droppedTriggers > 0) {
      logger.warning(LogOrigin.Server, 'Automation triggers dropped in migration', {
        reason: 'missing-automation',
        count: droppedTriggers,
      });
    }
    migrated = db;
  }
  return v5Automation.shouldMigrateEventTriggers(migrated) ? v5Automation.migrateEventTriggers(migrated) : migrated;
}
