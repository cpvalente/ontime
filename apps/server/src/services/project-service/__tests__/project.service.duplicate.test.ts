import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

import { writeProjectFolder } from '../../../__tests__/projectFolders.js';
import { makeNewProject } from '../../../models/dataModel.js';
import { publicDir } from '../../../setup/index.js';
import { InvalidProjectFile, ProjectNotFound } from '../project.errors.js';
import { duplicateProjectFile } from '../project.service.js';
import { projectStore } from '../project.store.js';
import { parseJsonFile } from '../project.utils.js';

vi.mock('../project.utils.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../project.utils.js')>();
  return { ...actual, parseJsonFile: vi.fn(actual.parseJsonFile) };
});

/** writes a project named `name`, which the store lists after a scan */
async function writeProject(name: string, logo: string | null): Promise<string> {
  const project = makeNewProject();
  project.project.logo = logo;
  const id = writeProjectFolder(publicDir.projectsDir, project, { name });
  await projectStore.scan();
  return id;
}

const idOf = (name: string) => projectStore.list().find((entry) => entry.name === name)!.id;

describe('duplicateProjectFile', () => {
  it('answers not found when the source is deleted while it is read', async () => {
    await writeProject('vanishing', null);
    const id = idOf('vanishing');
    vi.mocked(parseJsonFile).mockRejectedValueOnce(Object.assign(new Error('gone'), { code: 'ENOENT' }));

    await expect(duplicateProjectFile(id, 'vanishing copy')).rejects.toThrow(ProjectNotFound);
  });

  it('copies the file as it is, with what the parser would drop from a damaged project', async () => {
    const id = await writeProject('damaged', 'missing-logo.png');
    const { file } = projectStore.paths(id);
    const damaged = { ...JSON.parse(readFileSync(file, 'utf-8')), customFields: undefined, unknown: 'kept' };
    writeFileSync(file, JSON.stringify(damaged));

    const copy = await duplicateProjectFile(id, 'damaged copy');

    expect(JSON.parse(readFileSync(projectStore.paths(copy.id).file, 'utf-8'))).toEqual({
      ...JSON.parse(JSON.stringify(damaged)),
      projectId: copy.id,
      revision: 0,
    });
  });

  it('refuses a file which is not JSON, and leaves nothing behind', async () => {
    const id = await writeProject('refused', null);
    writeFileSync(projectStore.paths(id).file, '{ not json');
    const before = readdirSync(publicDir.projectsDir).sort();

    await expect(duplicateProjectFile(id, 'refused-copy')).rejects.toThrow(InvalidProjectFile);

    expect(readdirSync(publicDir.projectsDir).sort()).toEqual(before);
  });

  it('answers with the id and the name of the duplicate', async () => {
    await writeProject('answers', null);

    const duplicate = await duplicateProjectFile(idOf('answers'), 'answers copy');

    expect(duplicate).toEqual({ id: idOf('answers copy'), name: 'answers copy' });
  });
});
