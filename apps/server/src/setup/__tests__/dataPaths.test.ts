import { join } from 'node:path';

import { getAppDataPath, getV4DataPath } from '../dataPaths.js';

describe('data folders', () => {
  const home = { HOME: '/home/user', APPDATA: 'C:\\Users\\user\\AppData\\Roaming' };

  test.each([
    ['darwin', join('/home/user', 'Library', 'Application Support', 'Ontime')],
    ['linux', join('/home/user', '.Ontime')],
    ['win32', join('C:\\Users\\user\\AppData\\Roaming', 'Ontime')],
  ] as const)('v5 is a v5 subfolder of the v4 folder on %s', (platform, v4) => {
    expect(getV4DataPath(platform, home)).toBe(v4);
    expect(getAppDataPath(platform, home)).toBe(join(v4, 'v5'));
  });

  test('ONTIME_DATA is the v4 folder and v5 lives inside it, on every platform', () => {
    const env = { ...home, ONTIME_DATA: '/data/' };
    for (const platform of ['darwin', 'linux', 'win32'] as const) {
      expect(getV4DataPath(platform, env)).toBe(join('/data/'));
      expect(getAppDataPath(platform, env)).toBe(join('/data', 'v5'));
    }
  });

  test('an unknown platform has no data folder', () => {
    expect(() => getAppDataPath('freebsd', home)).toThrow();
  });
});

describe('the public directory', () => {
  test('everything v5 writes is under the v5 folder, and the v4 folder is only exposed', async () => {
    const { publicDir, publicFiles, legacyDataDir } = await import('../index.js');
    const v5Root = join(process.env.ONTIME_DATA!, 'v5');

    expect(legacyDataDir).toBe(join(process.env.ONTIME_DATA!));
    expect(publicDir.root).toBe(v5Root);
    for (const path of [...Object.values(publicDir), ...Object.values(publicFiles)]) {
      expect(path.startsWith(v5Root)).toBe(true);
    }
  });
});
