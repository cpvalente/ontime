import { randomUUID } from 'node:crypto';

import { Low } from 'lowdb';
import { JSONFile } from 'lowdb/node';
import { LogOrigin } from 'ontime-types';
import { getErrorMessage } from 'ontime-utils';

import * as logger from '../../api-data/logs/logs.service.js';
import { isProjectId } from '../../models/dataModel.js';
import { publicFiles } from '../../setup/index.js';
import { shouldCrashDev } from '../../utils/development.js';

interface ImportedSeed {
  /** the id in the seed */
  seedId: string;
  /** the id of the project it became, a new one when the seed's id was taken */
  projectId: string;
}

interface AppState {
  /** what the last start resumes, a state without a valid id resumes nothing */
  projectId?: string;
  rundownId?: string;
  /** the last project imported from the import folder */
  lastSeed?: ImportedSeed;
  showWelcomeDialog?: boolean;
  serverPort?: number;
  /** false while a session runs, until it shuts down cleanly */
  sessionEndedCleanly?: boolean;
  /** identifies this server, kept across restarts */
  nodeId?: string;
}

const adapter = new JSONFile<AppState>(publicFiles.appState);
const config = new Low<AppState>(adapter, {});
let reading: Promise<void> | undefined;

/**
 * The file is read once, memory is what this server knows from then on
 * Reading it again would race a write, and put back what the write replaced
 */
function ready(): Promise<void> {
  reading ??= config.read().catch((error) => {
    // what it holds can all be made again, a server which does not start is worse
    logger.warning(LogOrigin.Server, 'App state cannot be read', { error: getErrorMessage(error) });
  });
  return reading;
}

async function patch(state: Partial<AppState>): Promise<void> {
  await ready();
  Object.assign(config.data, state);
  await config.write();
}

export async function getLastLoaded(): Promise<Pick<AppState, 'projectId' | 'rundownId'>> {
  await ready();
  const { projectId, rundownId } = config.data;
  return { projectId: isProjectId(projectId) ? projectId : undefined, rundownId };
}

export async function setLastLoaded(projectId: string, rundownId?: string): Promise<void> {
  await patch({ projectId, rundownId });
}

export async function setLastLoadedRundown(rundownKey: string): Promise<void> {
  await patch({ rundownId: rundownKey });
}

export async function getLastSeed(): Promise<ImportedSeed | undefined> {
  await ready();
  return config.data.lastSeed;
}

export async function setLastSeed(lastSeed: ImportedSeed): Promise<void> {
  await patch({ lastSeed });
}

export async function getShowWelcomeDialog(): Promise<boolean> {
  await ready();
  return config.data.showWelcomeDialog ?? true; // default to  true
}

export async function setShowWelcomeDialog(show: boolean): Promise<boolean> {
  await patch({ showWelcomeDialog: show });
  return show;
}

/**
 * Marks this session as running, and tells whether the previous one ended cleanly
 * Creates the node id on the first start
 * A session which crashed or lost power never ends cleanly
 */
export async function startSession(): Promise<boolean> {
  await ready();
  const previousEndedCleanly = config.data.sessionEndedCleanly ?? true;
  await patch({ sessionEndedCleanly: false, nodeId: config.data.nodeId ?? randomUUID() });
  return previousEndedCleanly;
}

/**
 * Records that this session ended cleanly, the next start reads it
 */
export async function endSession(): Promise<void> {
  await patch({ sessionEndedCleanly: true });
}

export async function getServerPort(): Promise<number | undefined> {
  await ready();
  return config.data.serverPort;
}

export async function setServerPort(port: number): Promise<void> {
  await patch({ serverPort: port });
}

/**
 * Identifies this server, startSession creates it once and it is kept across restarts
 * A copied data folder carries it, so two servers may share one
 */
export function getNodeId(): string {
  // eslint-disable-next-line no-unused-labels -- dev code path
  DEV: shouldCrashDev(!config.data.nodeId, 'getNodeId should be called after startSession');

  return config.data.nodeId ?? '';
}
