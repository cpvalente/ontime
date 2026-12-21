import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { readProjectData } from '../../../__tests__/projectFolders.js';
import { makeNewProject, makeProjectId } from '../../../models/dataModel.js';
import { publicDir } from '../../../setup/index.js';
import { InvalidProjectFile } from '../project.errors.js';
import { importProject } from '../project.service.js';
import { projectStore } from '../project.store.js';

const uploadPath = (name: string) => join(publicDir.projectsDir, '..', `${name}.json`);

function writeSource(name: string, content: unknown): string {
  const path = uploadPath(name);
  writeFileSync(path, typeof content === 'string' ? content : JSON.stringify(content));
  return path;
}

function readStored(id: string) {
  return readProjectData(publicDir.projectsDir, id);
}

describe('importProject()', () => {
  it('keeps the id and revision of a project which brings its own', async () => {
    const id = makeProjectId();
    const file = writeSource('keeps', { ...makeNewProject(), projectId: id, revision: 7 });

    const entry = await importProject({ file }, { name: 'keeps', newIdentity: false });

    expect(entry).toMatchObject({ id, revision: 7, name: 'keeps' });
    expect(readStored(id)).toMatchObject({ projectId: id, revision: 7 });
  });

  it('gives a new id and revision 0 when asked for a new identity', async () => {
    const id = makeProjectId();
    const data = { ...makeNewProject(), projectId: id, revision: 7 };

    const entry = await importProject({ data }, { name: 'copy', newIdentity: true });

    expect(entry.id).not.toBe(id);
    expect(readStored(entry.id)).toMatchObject({ projectId: entry.id, revision: 0 });
  });

  it.each([
    ['is missing', undefined],
    ['is not a lowercase UUID', 'Not-A-UUID'],
  ])('gives a new id to a project whose id %s', async (_case, projectId) => {
    const data = { ...makeNewProject(), projectId };

    const entry = await importProject({ data }, { name: `no id ${_case}`, newIdentity: false });

    expect(entry.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(entry.id).not.toBe(projectId);
  });

  it('gives a new id to a project whose id is already in the store, numbering the name', async () => {
    const id = makeProjectId();
    const first = await importProject(
      { data: { ...makeNewProject(), projectId: id } },
      { name: 'taken', newIdentity: false },
    );

    const second = await importProject(
      { data: { ...makeNewProject(), projectId: id } },
      { name: 'taken', newIdentity: false },
    );

    expect(first.id).toBe(id);
    expect(second.id).not.toBe(id);
    expect(second.name).toBe('taken (1)');
    expect(projectStore.get(id)?.name).toBe('taken');
  });

  it.each([
    ['is not JSON', '{ not json'],
    ['is not an object', '[]'],
    ['has no settings', { projectId: makeProjectId(), rundowns: {} }],
  ])('refuses a file which %s, and leaves nothing behind', async (name, content) => {
    const before = { listed: projectStore.list(), files: readdirSync(publicDir.projectsDir).sort() };
    const file = writeSource('refused', content);

    await expect(importProject({ file }, { name: `refused ${name}`, newIdentity: false })).rejects.toThrow(
      InvalidProjectFile,
    );

    expect(projectStore.list()).toEqual(before.listed);
    expect(readdirSync(publicDir.projectsDir).sort()).toEqual(before.files);
  });

  it('refuses a project from an old version which cannot be converted, rather than storing an empty one', async () => {
    const file = writeSource('old', {
      settings: { app: 'ontime', version: '3.10.0' },
      project: { title: 'old show' },
      rundown: [{ id: 'a', type: 'event', title: 'one', cue: '1', custom: null }],
      customFields: {},
    });

    await expect(importProject({ file }, { name: 'old', newIdentity: false })).rejects.toThrow(InvalidProjectFile);
  });

  it('keeps the original of a file which was converted or repaired, and of no other', async () => {
    const good = JSON.parse(JSON.stringify(makeNewProject()));
    const damaged = { ...good, project: { ...good.project, custom: [{ title: 5 }] } };
    const v4 = { ...good, customFields: {} };
    const importAs = (name: string, content: object) =>
      importProject({ file: writeSource(name, content) }, { name, newIdentity: true });

    const repaired = await importAs('damaged', damaged);
    const converted = await importAs('v4', v4);
    const clean = await importAs('clean', good);

    const readBackup = (id: string) =>
      JSON.parse(readFileSync(join(projectStore.paths(id).backups, 'project.json'), 'utf-8'));
    expect(readBackup(repaired.id)).toEqual(damaged);
    expect(readBackup(converted.id)).toEqual(v4);
    expect(existsSync(projectStore.paths(clean.id).backups)).toBe(false);
  });

  it('turns the CSS override off, since a file does not bring the CSS', async () => {
    const styled = { ...makeNewProject(), viewSettings: { overrideStyles: true } };

    const entry = await importProject({ data: styled }, { name: 'styled file', newIdentity: true });

    expect(readStored(entry.id).viewSettings.overrideStyles).toBe(false);
  });

  describe('logo', () => {
    const withLogo = (logo: string) => {
      const data = makeNewProject();
      data.project.logo = logo;
      return data;
    };

    it('clears a logo which names a file the new project does not have', async () => {
      const entry = await importProject({ data: withLogo('dangling.png') }, { name: 'dangling', newIdentity: true });

      expect(readStored(entry.id).project.logo).toBeNull();
    });

    it('does not take the logo of the folder of a project which has the id, when the id is taken', async () => {
      const id = makeProjectId();
      await importProject({ data: { ...makeNewProject(), projectId: id } }, { name: 'owner', newIdentity: false });
      const { assets } = projectStore.paths(id);
      mkdirSync(assets, { recursive: true });
      writeFileSync(join(assets, 'theirs.png'), 'logo');

      const entry = await importProject(
        { data: { ...makeNewProject(), projectId: id, project: { ...makeNewProject().project, logo: 'theirs.png' } } },
        { name: 'second', newIdentity: false },
      );

      expect(entry.id).not.toBe(id);
      expect(readStored(entry.id).project.logo).toBeNull();
    });

    it('keeps a logo which is one of the asset files it starts with', async () => {
      const file = join(publicDir.projectsDir, '..', 'bundled.png');
      writeFileSync(file, 'logo');

      const entry = await importProject(
        { data: withLogo('bundled.png'), assetFiles: [file] },
        { name: 'bundled', newIdentity: true },
      );

      expect(readStored(entry.id).project.logo).toBe('bundled.png');
      expect(readFileSync(join(projectStore.paths(entry.id).assets, 'bundled.png'), 'utf-8')).toBe('logo');
    });
  });
});
