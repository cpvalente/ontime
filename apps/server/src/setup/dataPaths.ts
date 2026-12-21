import { join } from 'path';

type DataPathEnv = { ONTIME_DATA?: string; HOME?: string; APPDATA?: string };

/** v5 keeps its data in this subfolder of the v4 data folder, so v4's own files are never touched */
const v5Folder = 'v5';

/**
 * The folder v4 keeps its data in, depending on OS
 * v5 never writes here, it is only listed for the welcome dialog's hint to the v4 projects
 */
export function getV4DataPath(platform: NodeJS.Platform = process.platform, env: DataPathEnv = process.env): string {
  /**
   * If we are running in docker, the ONTIME_DATA environment variable
   * allows moving the data directory to a user defined location
   */
  if (env.ONTIME_DATA) {
    return join(env.ONTIME_DATA);
  }

  switch (platform) {
    case 'darwin': {
      return join(env.HOME!, 'Library', 'Application Support', 'Ontime');
    }
    case 'win32': {
      return join(env.APPDATA!, 'Ontime');
    }
    case 'linux': {
      return join(env.HOME!, '.Ontime');
    }
    default: {
      throw new Error('Could not resolve public folder for platform');
    }
  }
}

/** The folder everything v5 writes lives in */
export function getAppDataPath(platform: NodeJS.Platform = process.platform, env: DataPathEnv = process.env): string {
  return join(getV4DataPath(platform, env), v5Folder);
}
