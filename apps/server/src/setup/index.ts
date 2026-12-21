/**
 * This file handles resolving paths for the server resources
 * There are two main directories
 * - 1. the installation directory, exposed by __dirname
 * - 2. the public directory, exposed by getAppDataPath(), a v5 folder inside the v4 data folder
 */

import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

import { ensureDirectory } from '../utils/fileManagement.js';
import { config } from './config.js';
import { getAppDataPath, getV4DataPath } from './dataPaths.js';
import { isProduction } from './environment.js';

/**
 * 1. Paths relative to the installation (or source in development)
 * ------------------------------------------------------------------
 * src/
 * ├─ user/
 * │  ├─ logo/  (the logo of the demo project)
 */

/** resolve file URL in both CJS and ESM (build and dev) */
if (import.meta.url) {
  globalThis.__dirname = fileURLToPath(import.meta.url);
}

const currentDir = dirname(__dirname);

/**
 * path to server src folder
 * when running in dev, this file is located in src/setup, so we go one level up
 * */
const srcDirectory = isProduction ? currentDir : join(currentDir, '../');

export const srcDir = {
  root: srcDirectory,
  /** Path to the react app */
  clientDir: isProduction ? join(srcDirectory, 'client/') : join(srcDirectory, '../../client/build/'),
} as const;

export const srcFiles = {
  /** Path to start index.html */
  clientIndexHtml: join(srcDir.clientDir, 'index.html'),
  /** Path to login */
  login: join(srcDir.root, 'html/login.html'),
  /** Path to legacy timer for old browsers */
  timerLegacy: join(srcDir.root, 'html/timer-legacy.html'),
  /** Path to ontime-logo */
  logo: join(srcDir.root, config.user, config.logo, 'ontime-logo.png'),
};

/**
 * 2. Paths relative to the user public directory
 * ------------------------------------------------
 */

/**
 * The v4 data folder, never written: it is only listed for the welcome dialog's hint to the v4 projects
 * Nothing creates it, it may not exist
 */
export const legacyDataDir = getV4DataPath();

/** Resolve root to public directory */
const resolvePublicDirectory = getAppDataPath();
// Ensure directory tree is created
ensureDirectory(resolvePublicDirectory);

export const publicDir = {
  root: resolvePublicDirectory,
  /** path to crash reports folder */
  crashDir: join(resolvePublicDirectory, config.crash),
  /** path to projects folder */
  projectsDir: join(resolvePublicDirectory, config.projects),
  /** path to the folder a project to start with is placed in */
  importDir: join(resolvePublicDirectory, config.import),
  logsDir: join(resolvePublicDirectory, config.logs.directory),
  /** path to uploads folder */
  uploadsDir: join(resolvePublicDirectory, config.uploads),
} as const;

/**
 * Resolve path to specific files
 */
export const publicFiles = {
  /** path to app state file */
  appState: join(publicDir.root, config.appState),
  /** path to restore file */
  restoreFile: join(publicDir.root, config.restoreFile),
  logFile: join(publicDir.logsDir, config.logs.filename),
  previousLogFile: join(publicDir.logsDir, config.logs.previous),
} as const;
