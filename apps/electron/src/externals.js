/**
 * This file contains a list of constants that may need to be resolved at runtime
 */
const path = require('path');

const { version } = require('../package.json');

const { getAppDataPath } = require('./dataPaths.js');
const electronConfig = require('./electron.config.js');

// external links
const linkToDocs = 'https://docs.getontime.no/';
const linkToGitHub = 'https://github.com/cpvalente/ontime';
const linkToDiscord = 'https://discord.com/invite/eje3CSUEXm';
const apiRepoLatest = 'https://api.github.com/repos/cpvalente/ontime/releases/latest';
const linkToDownloads = 'https://getontime.no/download';

// environment and platform constants
const env = process.env.NODE_ENV || 'production';
const isProduction = env === 'production';
const isMac = process.platform === 'darwin';
const isWindows = process.platform === 'win32';

const releaseTag = `v${version}`;

/** path to the server desktop entry, which runs in its own process */
const serverEntryPath = isProduction
  ? path.join(__dirname, electronConfig.server.pathToEntrypoint)
  : path.join(__dirname, '../../server/dist/desktop.cjs');

/**
 * Resolves correct URL for client
 * @param {number | undefined} port - the port at which the server is running
 * @returns {string}
 */
const getClientUrl = (port) =>
  isProduction ? electronConfig.reactAppUrl.production(port) : electronConfig.reactAppUrl.development(port);

/** where the server writes crash reports */
const crashLogPath = path.join(getAppDataPath(), 'crash logs');

/** path to tray icon */
const trayIcon = path.join(__dirname, electronConfig.assets.pathToAssets, 'background.png');
/** path to app icon directory */
const appIcon = path.join(__dirname, electronConfig.assets.pathToAssets, 'icon.png');

module.exports = {
  linkToDocs,
  linkToGitHub,
  linkToDiscord,
  apiRepoLatest,
  linkToDownloads,
  env,
  isProduction,
  isMac,
  isWindows,
  releaseTag,
  version,
  serverEntryPath,
  getClientUrl,
  crashLogPath,
  trayIcon,
  appIcon,
};
