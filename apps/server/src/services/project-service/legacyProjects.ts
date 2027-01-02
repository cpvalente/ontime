import { join } from 'node:path';

import { config } from '../../setup/config.js';
import { readDirectoryEntries } from '../../utils/fileManagement.js';

type LegacyHintOptions = {
  /** the v4 data folder */
  legacyDataDir: string;
  /** how many projects the v5 store holds */
  projectCount: number;
};

/**
 * Whether to point a user with no projects of their own at the v4 projects, which the docs say how to import
 * Only the folder listing is read, never a v4 file
 * - a Cloud stage never has one: Cloud upgrades a stage within its major version, and a new stage starts empty
 * - the hint is for a v5 store with at most one project, the demo, whichever start it is
 */
export async function hasLegacyProjects({ legacyDataDir, projectCount }: LegacyHintOptions): Promise<boolean> {
  if (projectCount > 1) return false;

  const projectsDir = join(legacyDataDir, config.projects);
  try {
    const entries = await readDirectoryEntries(projectsDir);
    return entries.some((entry) => entry.isFile() && entry.name.endsWith('.json'));
  } catch (_error) {
    // the folder is not there, or cannot be read: there is nothing to point at
    return false;
  }
}
