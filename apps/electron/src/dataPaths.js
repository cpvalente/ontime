const path = require('path');

/** v5 keeps its data in this subfolder of the v4 data folder */
const v5Folder = 'v5';

/**
 * The folder v4 keeps its data in
 * Keep in step with the server's setup/dataPaths.ts, ONTIME_DATA moves it as it does there
 * @param {NodeJS.Platform} platform
 * @param {Record<string, string | undefined>} env
 */
function getV4DataPath(platform = process.platform, env = process.env) {
  if (env.ONTIME_DATA) return path.join(env.ONTIME_DATA);

  switch (platform) {
    case 'darwin':
      return path.join(env.HOME, 'Library', 'Application Support', 'Ontime');
    case 'win32':
      return path.join(env.APPDATA, 'Ontime');
    case 'linux':
      return path.join(env.HOME, '.Ontime');
    default:
      return '';
  }
}

/** The folder everything v5 writes lives in */
function getAppDataPath(platform = process.platform, env = process.env) {
  const v4 = getV4DataPath(platform, env);
  return v4 ? path.join(v4, v5Folder) : '';
}

module.exports = { getV4DataPath, getAppDataPath };
