import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { hasLegacyProjects } from '../legacyProjects.js';

async function withLegacyDir(run: (legacyDataDir: string) => Promise<void>) {
  const legacyDataDir = await mkdtemp(join(tmpdir(), 'ontime-legacy-'));
  try {
    await run(legacyDataDir);
  } finally {
    await rm(legacyDataDir, { recursive: true, force: true });
  }
}

const hint = (legacyDataDir: string, options: Partial<Parameters<typeof hasLegacyProjects>[0]> = {}) =>
  hasLegacyProjects({ legacyDataDir, projectCount: 1, ...options });

describe('hasLegacyProjects()', () => {
  test('is true when the v4 projects folder holds a project file', () =>
    withLegacyDir(async (dir) => {
      await mkdir(join(dir, 'projects'));
      await writeFile(join(dir, 'projects', 'my show.json'), '{}');
      expect(await hint(dir)).toBe(true);
    }));

  test('is false when the folder is missing', () => withLegacyDir(async (dir) => expect(await hint(dir)).toBe(false)));

  test('is false when the folder has no project file', () =>
    withLegacyDir(async (dir) => {
      await mkdir(join(dir, 'projects', 'folder.json'), { recursive: true });
      await writeFile(join(dir, 'projects', 'notes.txt'), 'x');
      expect(await hint(dir)).toBe(false);
    }));

  describe('with a project file in the folder', () => {
    const withProject = (check: (dir: string) => Promise<void>) =>
      withLegacyDir(async (dir) => {
        await mkdir(join(dir, 'projects'));
        await writeFile(join(dir, 'projects', 'my show.json'), '{}');
        await check(dir);
      });

    test('is false when v5 already has another project', () =>
      withProject(async (dir) => expect(await hint(dir, { projectCount: 2 })).toBe(false)));

    test('is true on any start while the demo is the only project', () =>
      withProject(async (dir) => expect(await hint(dir, { projectCount: 1 })).toBe(true)));
  });
});
