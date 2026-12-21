import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { readProjectData, writeProjectFolder } from '../../../__tests__/projectFolders.js';
import * as logger from '../../../api-data/logs/logs.service.js';
import { InvalidInputError } from '../../../middleware/errors.js';
import { makeProjectId } from '../../../models/dataModel.js';
import { ProjectExists, ProjectNotFound } from '../project.errors.js';
import { createProjectStore } from '../project.store.js';
import { parseJsonFile } from '../project.utils.js';

vi.mock('../project.utils.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../project.utils.js')>();
  return { ...actual, parseJsonFile: vi.fn(actual.parseJsonFile) };
});

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'ontime-store-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  vi.restoreAllMocks();
});

/** writes a project folder, with a modification time for its project file when given */
function writeProject(content: object, options: { id?: string; name?: string; mtimeSeconds?: number } = {}): string {
  const id = writeProjectFolder(root, content, options);
  if (options.mtimeSeconds !== undefined) {
    utimesSync(join(root, id, 'project.json'), options.mtimeSeconds, options.mtimeSeconds);
  }
  return id;
}

const names = (store: ReturnType<typeof createProjectStore>) => store.list().map((entry) => entry.name);

/** contents and times of the files of every project, to show a scan left them as they were */
function snapshot() {
  return readdirSync(root)
    .filter((name) => !name.startsWith('.') && statSync(join(root, name)).isDirectory())
    .map((id) => {
      const file = join(root, id, 'project.json');
      return [id, readFileSync(file, 'utf-8'), statSync(file).mtimeMs];
    });
}

describe('scan()', () => {
  it('lists a folder with a project file as a project, whatever id the file holds', async () => {
    const id = writeProject({ project: { title: 'Show' }, revision: 3 }, { name: 'show' });
    // the folder names the project
    writeFileSync(join(root, id, 'project.json'), JSON.stringify({ projectId: makeProjectId(), revision: 3 }));
    const store = createProjectStore(root);

    await store.scan();

    expect(store.list()).toEqual([expect.objectContaining({ id, name: 'show', revision: 3 })]);
  });

  it('counts loose json files at the root as skipped, does not list them and writes nothing', async () => {
    const id = writeProject({ project: { title: 'Good' } }, { name: 'good', mtimeSeconds: 1000 });
    writeFileSync(join(root, 'alpha.json'), JSON.stringify({ projectId: makeProjectId() }));
    writeFileSync(join(root, 'Other.JSON'), '{}');
    writeFileSync(join(root, '._hidden.json'), '{}');
    writeFileSync(join(root, 'notes.txt'), 'notes');
    const warn = vi.spyOn(logger, 'warning');
    const before = snapshot();
    const store = createProjectStore(root);

    await store.scan();

    expect(store.list().map((entry) => entry.id)).toEqual([id]);
    expect(store.skipped()).toBe(2);
    expect(warn).toHaveBeenCalledWith(expect.anything(), 'Project skipped', {
      project: 'alpha.json',
      reason: 'loose-file',
    });
    expect(snapshot()).toEqual(before);
    expect(readdirSync(root).sort()).toEqual(['._hidden.json', 'Other.JSON', 'alpha.json', 'notes.txt', id].sort());
  });

  it('lists a project whose file is damaged by its name, and leaves the file as it is', async () => {
    const broken = writeProject({}, { name: 'gala' });
    writeFileSync(join(root, broken, 'project.json'), '{ not json');
    const array = writeProject({}, { name: 'rehearsal' });
    writeFileSync(join(root, array, 'project.json'), '[1]');
    const warn = vi.spyOn(logger, 'warning');
    const store = createProjectStore(root);

    await store.scan();
    await store.scan();

    expect(store.list()).toEqual([
      expect.objectContaining({ id: broken, name: 'gala', title: '' }),
      expect.objectContaining({ id: array, name: 'rehearsal', title: '' }),
    ]);
    expect(store.skipped()).toBe(0);
    expect(warn.mock.calls.filter(([, message]) => message === 'Project file damaged')).toHaveLength(2);
    expect(readFileSync(join(root, broken, 'project.json'), 'utf-8')).toBe('{ not json');
  });

  it('reads a project again after the disk refused a read', async () => {
    const id = writeProject({ project: { title: 'Show' } }, { name: 'show' });
    const store = createProjectStore(root);
    vi.mocked(parseJsonFile).mockRejectedValueOnce(Object.assign(new Error('busy'), { code: 'EBUSY' }));

    await store.scan();
    expect(store.skipped()).toBe(1);

    await store.scan();
    expect(store.get(id)).toMatchObject({ name: 'show', title: 'Show' });
  });

  it('names a project by its title when its name file is missing or empty', async () => {
    const titled = writeProject({ project: { title: 'Gala night' } });
    const empty = writeProject({ project: { title: 'Rehearsal' } }, { name: '  \n' });
    const untitled = writeProject({ project: {} });
    const store = createProjectStore(root);

    await store.scan();

    expect(store.get(titled)?.name).toBe('Gala night');
    expect(store.get(empty)?.name).toBe('Rehearsal');
    expect(store.get(untitled)?.name).toBe('untitled');
  });

  it('reads the name file on every scan, and the project file only when it changed', async () => {
    const id = writeProject({ project: { title: 'AAAA' } }, { name: 'before', mtimeSeconds: 1000 });
    const store = createProjectStore(root);
    await store.scan();

    // same size and time, different content
    writeProject({ project: { title: 'BBBB' } }, { id, name: ' after \n', mtimeSeconds: 1000 });
    await store.scan();
    expect(store.get(id)).toMatchObject({ name: 'after', title: 'AAAA' });

    writeProject({ project: { title: 'BBBB' } }, { id, name: 'after', mtimeSeconds: 2000 });
    await store.scan();
    expect(store.get(id)?.title).toBe('BBBB');
  });

  it('reads a project again when it was saved while the scan read it', async () => {
    const id = writeProject({ project: { title: 'Before' } }, { name: 'show', mtimeSeconds: 1000 });
    const store = createProjectStore(root);
    vi.mocked(parseJsonFile).mockImplementationOnce(async (file) => {
      const before = JSON.parse(readFileSync(file, 'utf-8'));
      writeProject({ project: { title: 'Saved since' } }, { id, name: 'show', mtimeSeconds: 2000 });
      return before;
    });
    await store.scan();

    await store.scan();

    expect(store.get(id)?.title).toBe('Saved since');
  });

  it('warns of a project folder without a project file once, and does not list or count it', async () => {
    const orphan = makeProjectId();
    mkdirSync(join(root, orphan, 'assets'), { recursive: true });
    const store = createProjectStore(root);
    const warn = vi.spyOn(logger, 'warning');

    await store.scan();
    await store.scan();

    expect(warn.mock.calls.filter(([, message]) => message === 'Project folder without a project file')).toHaveLength(
      1,
    );
    expect(store.list()).toEqual([]);
    expect(store.skipped()).toBe(0);
    expect(existsSync(join(root, orphan, 'assets'))).toBe(true);
  });

  it('deletes the build folder a crash left, and leaves the folder of the project and other folders', async () => {
    const id = writeProject({}, { name: 'show' });
    mkdirSync(join(root, `${id}.tmp`, 'assets'), { recursive: true });
    mkdirSync(join(root, 'something.tmp'), { recursive: true });
    mkdirSync(join(root, 'other'), { recursive: true });
    const store = createProjectStore(root);

    await store.scan();

    expect(existsSync(join(root, `${id}.tmp`))).toBe(false);
    expect(existsSync(join(root, id))).toBe(true);
    // what is not a project folder is not ours to delete
    expect(existsSync(join(root, 'something.tmp'))).toBe(true);
    expect(existsSync(join(root, 'other'))).toBe(true);
    expect(names(store)).toEqual(['show']);
  });
});

describe('a folder which cannot be deleted', () => {
  /** a folder without write access keeps what is in it, as a locked file does on Windows */
  function lockViews(folder: string) {
    const views = join(folder, 'views', 'clock');
    mkdirSync(views, { recursive: true });
    writeFileSync(join(views, 'index.html'), 'view');
    chmodSync(views, 0o500);
  }

  const unlockViews = (folder: string) => chmodSync(join(folder, 'views', 'clock'), 0o700);

  it('does not stop a scan', async () => {
    const good = writeProject({ project: { title: 'Good' } });
    const leftover = join(root, `${makeProjectId()}.tmp`);
    lockViews(leftover);
    const store = createProjectStore(root);

    await store.scan();

    expect(store.list().map((entry) => entry.id)).toEqual([good]);
    unlockViews(leftover);
  });

  it('is no longer a project once it is removed', async () => {
    const store = createProjectStore(root);
    await store.scan();
    const { id } = await store.add({ projectId: makeProjectId() }, { name: 'show' });
    const { folder } = store.paths(id);
    lockViews(folder);

    await store.remove(id);

    expect(existsSync(folder)).toBe(false);
    await store.scan();
    expect(store.list()).toEqual([]);
    unlockViews(`${folder}.tmp`);
  });
});

describe('findName()', () => {
  it('knows the name of a project whose file is gone, and of none which is not there', async () => {
    const id = writeProject({}, { name: 'gala' });
    rmSync(join(root, id, 'project.json'));
    const store = createProjectStore(root);
    await store.scan();

    expect(store.list()).toEqual([]);
    expect(await store.findName(id)).toBe('gala');
    expect(await store.findName(makeProjectId())).toBe('');
  });
});

describe('add()', () => {
  it('makes a project its own folder, with the project file and the name', async () => {
    const store = createProjectStore(root);
    await store.scan();
    const id = makeProjectId();

    const entry = await store.add({ projectId: id, project: { title: 'Show' } }, { name: 'my show' });

    expect(entry).toMatchObject({ id, name: 'my show', title: 'Show' });
    expect(readdirSync(root)).toEqual([id]);
    expect(readdirSync(join(root, id)).sort()).toEqual(['name.txt', 'project.json']);
    expect(readFileSync(join(root, id, 'name.txt'), 'utf-8')).toBe('my show');
    expect(readProjectData(root, id)).toMatchObject({ projectId: id, project: { title: 'Show' } });
  });

  it('writes the id of the folder in the project file', async () => {
    const store = createProjectStore(root);
    await store.scan();
    const taken = await store.add({ projectId: makeProjectId() }, { name: 'first' });

    const second = await store.add({ projectId: taken.id }, { name: 'second' });

    expect(second.id).not.toBe(taken.id);
    expect(readProjectData(root, second.id).projectId).toBe(second.id);
  });

  it('serialises concurrent adds of the same name into unique names', async () => {
    const store = createProjectStore(root);
    await store.scan();

    const entries = await Promise.all([
      store.add({ projectId: makeProjectId() }, { name: 'show' }),
      store.add({ projectId: makeProjectId() }, { name: 'show' }),
      store.add({ projectId: makeProjectId() }, { name: 'show' }),
    ]);

    expect(entries.map((entry) => entry.name).sort()).toEqual(['show', 'show (1)', 'show (2)']);
  });

  it('gives a project added with an id which is taken a new id, however the adds race', async () => {
    const store = createProjectStore(root);
    await store.scan();
    const id = makeProjectId();

    const entries = await Promise.all([
      store.add({ projectId: id }, { name: 'first' }),
      store.add({ projectId: id }, { name: 'second' }),
    ]);

    expect(entries.filter((entry) => entry.id === id)).toHaveLength(1);
    expect(store.list()).toHaveLength(2);
    expect(readProjectData(root, entries[0].id).projectId).toBe(entries[0].id);
    expect(readProjectData(root, entries[1].id).projectId).toBe(entries[1].id);
  });

  it('numbers a taken name, whatever its case', async () => {
    const store = createProjectStore(root);
    await store.scan();
    await store.add({ projectId: makeProjectId() }, { name: 'show' });

    const second = await store.add({ projectId: makeProjectId() }, { name: 'SHOW' });
    const third = await store.add({ projectId: makeProjectId() }, { name: 'Show' });

    expect(second.name).toBe('SHOW (1)');
    expect(third.name).toBe('Show (2)');
  });

  it('refuses a taken name when the name must be exact, whatever its case', async () => {
    const store = createProjectStore(root);
    await store.scan();
    await store.add({ projectId: makeProjectId() }, { name: 'show' });

    await expect(store.add({ projectId: makeProjectId() }, { name: 'show', exact: true })).rejects.toThrow(
      ProjectExists,
    );
    await expect(store.add({ projectId: makeProjectId() }, { name: 'SHOW', exact: true })).rejects.toThrow(
      'A project named "SHOW" already exists',
    );
    expect(store.list()).toHaveLength(1);
    expect(readdirSync(root)).toHaveLength(1);
  });

  it('refuses two exact adds of one name racing, and keeps the first', async () => {
    const store = createProjectStore(root);
    await store.scan();

    const results = await Promise.allSettled([
      store.add({ projectId: makeProjectId() }, { name: 'race', exact: true }),
      store.add({ projectId: makeProjectId() }, { name: 'race', exact: true }),
    ]);

    expect(results.map((result) => result.status)).toEqual(['fulfilled', 'rejected']);
    expect(store.list()).toHaveLength(1);
  });

  it('never lists the build folder a crash left before the project appeared, and the next scan deletes it', async () => {
    const store = createProjectStore(root);
    await store.scan();
    const id = makeProjectId();
    // a crash after the build and before the rename leaves exactly this
    mkdirSync(join(root, `${id}.tmp`));
    writeFileSync(join(root, `${id}.tmp`, 'project.json'), JSON.stringify({ projectId: id }));
    writeFileSync(join(root, `${id}.tmp`, 'name.txt'), 'half');

    await store.scan();

    expect(store.list()).toEqual([]);
    expect(readdirSync(root)).toEqual([]);
  });

  it('leaves no folder, build folder or entry when building the folder fails', async () => {
    const store = createProjectStore(root);
    await store.scan();

    await expect(
      store.add({ projectId: makeProjectId() }, { name: 'broken', assetFiles: [join(root, 'missing.png')] }),
    ).rejects.toThrow();

    expect(readdirSync(root)).toEqual([]);
    expect(store.list()).toEqual([]);
  });

  it('add() gives a new id when the folder of the id already exists, and leaves that folder as it is', async () => {
    const store = createProjectStore(root);
    await store.scan();
    const id = makeProjectId();
    mkdirSync(join(root, id, 'assets'), { recursive: true });
    writeFileSync(join(root, id, 'assets', 'logo.png'), 'logo');

    const entry = await store.add({ projectId: id }, { name: 'back' });

    expect(entry.id).not.toBe(id);
    expect(readFileSync(join(root, id, 'assets', 'logo.png'), 'utf-8')).toBe('logo');
    expect(existsSync(join(root, id, 'project.json'))).toBe(false);
    expect(store.get(id)).toBeUndefined();
  });

  it('gives a project which has no name, or an empty one, the name untitled', async () => {
    const store = createProjectStore(root);
    await store.scan();

    const first = await store.add({ projectId: makeProjectId() }, { name: undefined as unknown as string });
    const second = await store.add({ projectId: makeProjectId() }, { name: '  ' });

    expect(first.name).toBe('untitled');
    expect(second.name).toBe('untitled (1)');
  });

  it('cleans the name it stores, and renames with a clean name', async () => {
    const store = createProjectStore(root);
    await store.scan();

    const entry = await store.add({ projectId: makeProjectId() }, { name: ' the\u0000  show\n' });
    const renamed = await store.rename(entry.id, undefined as unknown as string);

    expect(entry.name).toBe('the show');
    expect(readFileSync(store.paths(entry.id).name, 'utf-8')).toBe('untitled');
    expect(renamed.name).toBe('untitled');
  });

  it('copies the folder it is given, by path, into a new project', async () => {
    const store = createProjectStore(root);
    await store.scan();
    const source = mkdtempSync(join(tmpdir(), 'ontime-template-'));
    onTestFinished(() => rmSync(source, { recursive: true, force: true }));
    mkdirSync(join(source, 'assets'));
    writeFileSync(join(source, 'assets', 'logo.png'), 'logo');
    writeFileSync(join(source, 'name.txt'), 'the source');
    writeFileSync(join(source, 'project.json'), '{"projectId":"source"}');

    const entry = await store.add({ projectId: makeProjectId() }, { name: 'from path', folderFrom: source });

    expect(readFileSync(join(store.paths(entry.id).assets, 'logo.png'), 'utf-8')).toBe('logo');
    // the copy is its own project
    expect(readFileSync(store.paths(entry.id).name, 'utf-8')).toBe('from path');
    expect(readProjectData(root, entry.id).projectId).toBe(entry.id);
  });

  it('does not copy the backups of the folder it is given', async () => {
    const store = createProjectStore(root);
    await store.scan();
    const source = mkdtempSync(join(tmpdir(), 'ontime-template-'));
    onTestFinished(() => rmSync(source, { recursive: true, force: true }));
    mkdirSync(join(source, 'assets'));
    writeFileSync(join(source, 'assets', 'logo.png'), 'logo');
    mkdirSync(join(source, 'backups'));
    writeFileSync(join(source, 'backups', 'old.json'), '{}');

    const entry = await store.add({ projectId: makeProjectId() }, { name: 'no backups', folderFrom: source });

    expect(existsSync(join(store.paths(entry.id).assets, 'logo.png'))).toBe(true);
    expect(existsSync(store.paths(entry.id).backups)).toBe(false);
  });

  it('does not copy the temp files of the folder it is given, at any depth', async () => {
    const store = createProjectStore(root);
    await store.scan();
    const source = mkdtempSync(join(tmpdir(), 'ontime-template-'));
    onTestFinished(() => rmSync(source, { recursive: true, force: true }));
    mkdirSync(join(source, 'views', 'one'), { recursive: true });
    writeFileSync(join(source, 'views', 'one', 'index.html'), '<p>');
    writeFileSync(join(source, 'views', 'one', '.index.html.tmp'), 'partial');
    writeFileSync(join(source, '.project.json.tmp'), 'partial');

    const entry = await store.add({ projectId: makeProjectId() }, { name: 'clean copy', folderFrom: source });

    const { folder, views } = store.paths(entry.id);
    expect(existsSync(join(views, 'one', 'index.html'))).toBe(true);
    expect(existsSync(join(views, 'one', '.index.html.tmp'))).toBe(false);
    expect(existsSync(join(folder, '.project.json.tmp'))).toBe(false);
  });
});

describe('rename()', () => {
  it('writes only the name file, and the project file stays as it was byte for byte', async () => {
    const id = writeProject({ project: { title: 'Show' } }, { name: 'before', mtimeSeconds: 1000 });
    const store = createProjectStore(root);
    await store.scan();
    const file = join(root, id, 'project.json');
    const content = readFileSync(file);
    const mtimeMs = statSync(file).mtimeMs;

    const renamed = await store.rename(id, 'after');

    expect(renamed).toMatchObject({ id, name: 'after' });
    expect(readFileSync(join(root, id, 'name.txt'), 'utf-8')).toBe('after');
    expect(readFileSync(file).equals(content)).toBe(true);
    expect(statSync(file).mtimeMs).toBe(mtimeMs);
    expect(readdirSync(join(root, id)).sort()).toEqual(['name.txt', 'project.json']);
    // a scan of another start reads the same name
    const fresh = createProjectStore(root);
    await fresh.scan();
    expect(fresh.get(id)?.name).toBe('after');
  });

  it('refuses a name taken by another project, whatever the case', async () => {
    const store = createProjectStore(root);
    await store.scan();
    const first = await store.add({ projectId: makeProjectId() }, { name: 'first' });
    await store.add({ projectId: makeProjectId() }, { name: 'second' });

    await expect(store.rename(first.id, 'second')).rejects.toThrow(ProjectExists);
    await expect(store.rename(first.id, 'SECOND')).rejects.toThrow(ProjectExists);
    expect(store.get(first.id)?.name).toBe('first');
  });

  it('numbers a taken name on request, and refuses an unknown project', async () => {
    const store = createProjectStore(root);
    await store.scan();
    const first = await store.add({ projectId: makeProjectId() }, { name: 'first' });
    await store.add({ projectId: makeProjectId() }, { name: 'second' });

    await expect(store.rename(makeProjectId(), 'third')).rejects.toThrow(ProjectNotFound);
    expect((await store.rename(first.id, 'second', { unique: true })).name).toBe('second (1)');
    expect(readFileSync(store.paths(first.id).name, 'utf-8')).toBe('second (1)');
  });

  it('allows a project to change the case of its own name', async () => {
    const store = createProjectStore(root);
    await store.scan();
    const entry = await store.add({ projectId: makeProjectId(), project: { title: 'Show' } }, { name: 'show' });

    const renamed = await store.rename(entry.id, 'Show');

    expect(renamed).toMatchObject({ id: entry.id, name: 'Show' });
    expect(readProjectData(root, entry.id).project.title).toBe('Show');
  });
});

describe('remove(), forget() and backUp()', () => {
  it('removes a project and leaves nothing of it', async () => {
    const store = createProjectStore(root);
    await store.scan();
    const entry = await store.add({ projectId: makeProjectId() }, { name: 'show' });
    mkdirSync(store.paths(entry.id).assets, { recursive: true });
    writeFileSync(join(store.paths(entry.id).assets, 'logo.png'), 'logo');

    await store.remove(entry.id);

    expect(readdirSync(root)).toEqual([]);
    expect(store.list()).toEqual([]);
  });

  it('removes nothing for a project it does not have', async () => {
    const store = createProjectStore(root);
    await store.scan();
    const kept = await store.add({ projectId: makeProjectId() }, { name: 'show' });

    await expect(store.remove(makeProjectId())).resolves.toBeUndefined();

    expect(store.list()).toEqual([expect.objectContaining({ id: kept.id })]);
  });

  it('removes a project whose project file is already gone, with its folder', async () => {
    const store = createProjectStore(root);
    await store.scan();
    const entry = await store.add({ projectId: makeProjectId() }, { name: 'show' });
    rmSync(store.paths(entry.id).file);

    await store.remove(entry.id);

    expect(existsSync(store.paths(entry.id).folder)).toBe(false);
    expect(store.list()).toEqual([]);
  });

  it('forgets a project whose file is gone, leaving its folder', async () => {
    const store = createProjectStore(root);
    await store.scan();
    const entry = await store.add({ projectId: makeProjectId() }, { name: 'show' });
    mkdirSync(store.paths(entry.id).assets, { recursive: true });
    rmSync(store.paths(entry.id).file);

    await store.forget(entry.id);

    expect(store.list()).toEqual([]);
    expect(existsSync(store.paths(entry.id).folder)).toBe(true);
  });

  it('backs up a project in its own folder under a name which is free there, leaving the store as it was', async () => {
    const store = createProjectStore(root);
    await store.scan();
    const entry = await store.add({ projectId: makeProjectId(), project: { title: 'Show' } }, { name: 'show' });

    await store.backUp(entry.id);
    await store.backUp(entry.id);

    const { backups } = store.paths(entry.id);
    expect(readdirSync(backups).sort()).toEqual(['project (1).json', 'project.json']);
    expect(JSON.parse(readFileSync(join(backups, 'project.json'), 'utf-8')).project.title).toBe('Show');
    expect(names(store)).toEqual(['show']);
  });

  it('refuses to back up a project it does not have', async () => {
    const store = createProjectStore(root);
    await store.scan();
    await expect(store.backUp(makeProjectId())).rejects.toThrow(ProjectNotFound);
  });
});

describe('paths()', () => {
  it('only builds paths for project ids', () => {
    const store = createProjectStore(root);
    expect(() => store.paths('../etc')).toThrow('Invalid project id');
    expect(() => store.paths('../etc')).toThrow(InvalidInputError);
  });

  it('puts the project file and the name in the folder named by the id', () => {
    const store = createProjectStore(root);
    const id = makeProjectId();
    expect(store.paths(id)).toMatchObject({
      folder: join(root, id),
      file: join(root, id, 'project.json'),
      name: join(root, id, 'name.txt'),
    });
  });
});
