import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { readProjectData } from '../../../__tests__/projectFolders.js';
import { stringifyProjectFile } from '../../../classes/data-provider/DataProvider.utils.js';
import { makeNewProject, makeProjectId } from '../../../models/dataModel.js';
import { publicDir } from '../../../setup/index.js';
import { setLastLoaded } from '../../app-state-service/appState.service.js';
import { packProject } from '../project.archive.js';
import { InvalidProjectFile, LegacyProject, NewerProject, ProjectNotFound } from '../project.errors.js';
import {
  createProjectFromJson,
  deleteProject,
  exportProject,
  importProject,
  initialiseProject,
  loadProject,
} from '../project.service.js';
import { projectStore } from '../project.store.js';

const readStored = (id: string) => readProjectData(publicDir.projectsDir, id);

function makeArchive(project: unknown, files: Record<string, string> = {}): Promise<Buffer> {
  const content = typeof project === 'string' ? project : JSON.stringify(project);
  const entries = Object.entries({ 'project.json': content, ...files });
  return packProject(new Map(entries.map(([path, text]) => [path, Buffer.from(text)])));
}

/** what a refused project must leave as it was */
const snapshot = () => ({ listed: projectStore.list(), folders: readdirSync(publicDir.projectsDir).sort() });

const v4Project = { ...makeNewProject(), settings: { app: 'ontime', version: '4.15.0' }, customFields: {} };
/** the shape of its custom fields looks like v4, which must not decide what it is */
const newerProject = { ...makeNewProject(), settings: { version: '99.0.0' }, customFields: {} };

describe('importProject()', () => {
  it('stores the project as it was exported: id, revision, name, logo and CSS override', async () => {
    const project = { ...makeNewProject(), projectId: makeProjectId(), revision: 7 };
    project.project.logo = 'logo.png';
    project.viewSettings.overrideStyles = true;
    const archive = await makeArchive(project, {
      'name.txt': 'Gala',
      'assets/logo.png': 'logo',
      'override.css': ':root {}',
      'views/stage/index.html': '<p>stage</p>',
    });

    const imported = await importProject(archive, 'whatever the browser called it (2).ontime');

    expect(imported).toEqual({ id: project.projectId, name: 'Gala' });
    expect(readStored(imported.id)).toEqual(JSON.parse(stringifyProjectFile(project)));
    const { assets, css, views } = projectStore.paths(imported.id);
    expect(readFileSync(join(assets, 'logo.png'), 'utf-8')).toBe('logo');
    expect(readFileSync(css, 'utf-8')).toBe(':root {}');
    expect(readFileSync(join(views, 'stage', 'index.html'), 'utf-8')).toBe('<p>stage</p>');
  });

  it('gives a new id and a numbered name to a project which is already in the store, and leaves that one alone', async () => {
    const project = { ...makeNewProject(), projectId: makeProjectId(), revision: 3 };
    const archive = await makeArchive(project, { 'name.txt': 'twice' });
    const first = await importProject(archive, 'twice.ontime');

    const second = await importProject(archive, 'twice.ontime');

    expect(first.id).toBe(project.projectId);
    expect(second.id).not.toBe(first.id);
    expect(second.name).toBe('twice (1)');
    expect(readStored(second.id)).toMatchObject({ projectId: second.id, revision: 3 });
    expect(projectStore.get(first.id)?.name).toBe('twice');
  });

  it.each([
    ['is missing', undefined],
    ['is not a lowercase UUID', 'Not-A-UUID'],
  ])('gives a new id to a project whose id %s', async (name, projectId) => {
    const archive = await makeArchive({ ...makeNewProject(), projectId });

    const { id } = await importProject(archive, `id ${name}.ontime`);

    expect(id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('takes the name of the file when the archive has none', async () => {
    const archive = await makeArchive(makeNewProject());

    await expect(importProject(archive, 'From a file.ontime')).resolves.toMatchObject({ name: 'From a file' });
  });

  it('repairs a damaged project on load, and keeps what was imported in its backups', async () => {
    const project = JSON.parse(JSON.stringify(makeNewProject()));
    project.project.custom = [{ title: 5 }];

    const imported = await importProject(await makeArchive(project, { 'name.txt': 'damaged' }), 'damaged.ontime');

    expect(imported.name).toBe('damaged (recovered)');
    const backup = readFileSync(join(projectStore.paths(imported.id).backups, 'project.json'), 'utf-8');
    expect(JSON.parse(backup).project.custom).toEqual([{ title: 5 }]);
  });

  it.each([
    ['is not JSON', '{ not json', InvalidProjectFile],
    ['is not an object', '[]', InvalidProjectFile],
    ['has no settings', { rundowns: {} }, InvalidProjectFile],
    ['is from v4', v4Project, LegacyProject],
    ['is from a newer version', newerProject, NewerProject],
  ])('refuses an archive whose project %s, and leaves nothing behind', async (_case, project, error) => {
    const before = snapshot();

    await expect(importProject(await makeArchive(project), 'refused.ontime')).rejects.toThrow(error);

    expect(snapshot()).toEqual(before);
  });
});

describe('exportProject()', () => {
  it.each([
    ['is damaged', '{ not json', InvalidProjectFile],
    ['is from v4', JSON.stringify(v4Project), LegacyProject],
  ])('refuses a project which %s, since it would not import again', async (name, content, error) => {
    const { id } = await projectStore.add({ ...makeNewProject(), projectId: makeProjectId() }, { name });
    writeFileSync(projectStore.paths(id).file, content);

    await expect(exportProject(id)).rejects.toThrow(error);
  });

  it('waits for a delete in progress, and finds the project gone', async () => {
    const { id } = await projectStore.add({ ...makeNewProject(), projectId: makeProjectId() }, { name: 'deleted' });

    const deleted = deleteProject(id);

    await expect(exportProject(id)).rejects.toThrow(ProjectNotFound);
    await deleted;
  });

  it('refuses a project which is not in the store', async () => {
    await expect(exportProject(makeProjectId())).rejects.toThrow(ProjectNotFound);
  });
});

describe('createProjectFromJson()', () => {
  it('starts a new project at revision 0 with its own id, however often the file is used', async () => {
    const project = { ...makeNewProject(), projectId: makeProjectId(), revision: 7 };
    project.project.title = 'Gala night';
    const file = JSON.stringify(project);

    const first = await createProjectFromJson(file, 'reused.json');
    const second = await createProjectFromJson(file, 'reused.json');

    expect(first.leftOut).toEqual([]);
    expect([first.name, second.name]).toEqual(['reused', 'reused (1)']);
    expect(new Set([project.projectId, first.id, second.id]).size).toBe(3);
    expect(readStored(first.id)).toMatchObject({ projectId: first.id, revision: 0, project: { title: 'Gala night' } });
  });

  it('marks a project which lost damaged entries as recovered, and keeps the file it came from in its backups', async () => {
    const project = JSON.parse(JSON.stringify(makeNewProject()));
    project.project.custom = [{ title: 5 }, { title: 'kept', value: 'x', url: '' }];
    const file = JSON.stringify(project);

    const { id, name, leftOut } = await createProjectFromJson(file, 'lossy.json');

    expect(name).toBe('lossy (recovered)');
    expect(leftOut).toEqual(['unreadable']);
    expect(readStored(id).project.custom).toEqual([{ title: 'kept', value: 'x', url: '' }]);
    expect(readFileSync(join(projectStore.paths(id).backups, 'project.json'), 'utf-8')).toBe(file);
  });

  it('starts without the logo and the CSS override, since the file does not bring them, and says so of the CSS', async () => {
    const project = makeNewProject();
    project.project.logo = 'logo.png';
    project.viewSettings.overrideStyles = true;

    const { id, leftOut } = await createProjectFromJson(JSON.stringify(project), 'styled.json');

    expect(leftOut).toEqual(['css']);
    expect(readStored(id).project.logo).toBeNull();
    expect(readStored(id).viewSettings.overrideStyles).toBe(false);
  });

  it.each([
    { enabledAutomations: false, expected: ['endActions'] },
    { enabledAutomations: true, expected: [] },
  ])(
    'says that end actions do not run if automations are disabled: $enabledAutomations',
    async ({ enabledAutomations, expected }) => {
      const project = JSON.parse(JSON.stringify(makeNewProject()));
      project.settings.version = '4.0.0';
      project.automation.enabledAutomations = enabledAutomations;
      project.rundowns.default = {
        ...project.rundowns.default,
        order: ['a'],
        entries: { a: { id: 'a', type: 'event', cue: '1', endAction: 'play-next' } },
      };

      const { leftOut } = await createProjectFromJson(JSON.stringify(project), 'end-actions.json');

      expect(leftOut).toEqual(expected);
    },
  );

  it.each([
    ['is not JSON', '{ not json'],
    ['is not an object', '[]'],
    ['has no settings', '{"rundowns":{}}'],
    ['is an exported project', 'PK\u0003\u0004'],
    ['is from before v3', '{"settings":{"app":"ontime","version":"2.28.0"}}'],
    [
      'is from v3 and cannot be converted',
      JSON.stringify({
        settings: { app: 'ontime', version: '3.10.0' },
        project: { title: 'old show' },
        rundown: [{ id: 'a', type: 'event', title: 'one', cue: '1', custom: null }],
        customFields: {},
      }),
    ],
  ])('refuses a file which %s, and leaves nothing behind', async (_case, content) => {
    const before = snapshot();

    await expect(createProjectFromJson(content, 'refused.json')).rejects.toThrow(InvalidProjectFile);

    expect(snapshot()).toEqual(before);
  });

  it('refuses a file from a newer version, and leaves nothing behind', async () => {
    const before = snapshot();

    await expect(createProjectFromJson(JSON.stringify(newerProject), 'newer.json')).rejects.toThrow(NewerProject);

    expect(snapshot()).toEqual(before);
  });
});

describe('a stored project from a newer version', () => {
  it('is refused when it is loaded and when Ontime starts, and stays as it was', async () => {
    const projectId = makeProjectId();
    const { id, name } = await projectStore.add({ ...newerProject, projectId }, { name: 'from the future' });
    const { file, backups } = projectStore.paths(id);
    const before = readFileSync(file, 'utf-8');

    await expect(loadProject(id)).rejects.toThrow(NewerProject);
    await setLastLoaded(id);
    await expect(initialiseProject()).resolves.toMatchObject({ reason: 'recovered', failedProject: name });

    expect(readFileSync(file, 'utf-8')).toBe(before);
    expect(projectStore.get(id)?.name).toBe(name);
    expect(existsSync(backups)).toBe(false);
  });
});
