import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { initPersistence } from '../../../classes/data-provider/DataProvider.js';
import { InvalidInputError } from '../../../middleware/errors.js';
import { makeNewProject } from '../../../models/dataModel.js';
import { publicDir } from '../../../setup/index.js';
import { editCurrentProjectData } from '../projectData.dao.js';

vi.mock('../../../services/change-service/change.service.js', () => ({
  notifyChange: vi.fn(),
}));

const assets = join(publicDir.projectsDir, 'loaded-id', 'assets');

vi.mock('../../../services/project-service/project.service.js', () => ({
  getLoadedProjectPaths: () => ({ assets }),
}));

function makeProjectWithLogo(logo: string) {
  const project = makeNewProject();
  project.project.logo = logo;
  return project;
}

describe('editCurrentProjectData', () => {
  beforeAll(() => {
    mkdirSync(assets, { recursive: true });
  });

  it('deletes the replaced logo from the assets of the project', async () => {
    writeFileSync(join(assets, 'old.png'), 'logo');
    writeFileSync(join(assets, 'new.png'), 'logo');
    await initPersistence(join(publicDir.projectsDir, 'replace.json'), makeProjectWithLogo('old.png'));

    await editCurrentProjectData({ logo: 'new.png' });

    expect(existsSync(join(assets, 'old.png'))).toBe(false);
    expect(existsSync(join(assets, 'new.png'))).toBe(true);
  });

  it('deletes the logo when it is removed', async () => {
    writeFileSync(join(assets, 'removed.png'), 'logo');
    await initPersistence(join(publicDir.projectsDir, 'remove.json'), makeProjectWithLogo('removed.png'));

    await editCurrentProjectData({ logo: null });

    expect(existsSync(join(assets, 'removed.png'))).toBe(false);
  });

  it('does nothing when the logo file is already gone', async () => {
    await initPersistence(join(publicDir.projectsDir, 'gone.json'), makeProjectWithLogo('gone.png'));

    await expect(editCurrentProjectData({ logo: null })).resolves.toMatchObject({ logo: null });
  });

  it('keeps the logo when other fields change', async () => {
    writeFileSync(join(assets, 'kept.png'), 'logo');
    await initPersistence(join(publicDir.projectsDir, 'kept.json'), makeProjectWithLogo('kept.png'));

    await editCurrentProjectData({ title: 'New title' });

    expect(existsSync(join(assets, 'kept.png'))).toBe(true);
  });

  it('refuses a logo which is a path, and deletes nothing', async () => {
    writeFileSync(join(publicDir.projectsDir, 'victim.json'), '{}');
    await initPersistence(join(publicDir.projectsDir, 'path.json'), makeProjectWithLogo('old.png'));

    await expect(editCurrentProjectData({ logo: '../../victim.json' })).rejects.toThrow(InvalidInputError);
    expect(existsSync(join(publicDir.projectsDir, 'victim.json'))).toBe(true);
  });
});
