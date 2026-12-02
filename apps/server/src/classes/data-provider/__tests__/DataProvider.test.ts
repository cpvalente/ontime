import { mkdtemp, readFile, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';

import { Low } from 'lowdb';

import { makeNewProject } from '../../../models/dataModel.js';
import { flushPendingWrites, getDataProvider, getFileToRead, initPersistence } from '../DataProvider.js';

describe('saving pending changes of the loaded project', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'ontime-data-provider-'));
  });

  afterEach(async () => {
    await flushPendingWrites();
    await rm(dir, { recursive: true, force: true });
  });

  it('saves changes still waiting to be written before switching to another project', async () => {
    const previous = join(dir, 'previous.json');
    await initPersistence(previous, makeNewProject());
    await getDataProvider().setProjectData({ title: 'edited just before switching' });

    await initPersistence(join(dir, 'next.json'), makeNewProject());

    const saved = JSON.parse(await readFile(previous, 'utf-8'));
    expect(saved.project.title).toBe('edited just before switching');
  });

  it('includes changes still waiting to be written in the file given to read, copy or move', async () => {
    await initPersistence(join(dir, 'loaded.json'), makeNewProject());
    await getDataProvider().setProjectData({ title: 'edited just before download' });

    const saved = JSON.parse(await readFile(await getFileToRead(), 'utf-8'));
    expect(saved.project.title).toBe('edited just before download');
  });

  it('waits for a forced save already in progress before returning the file to another reader', async () => {
    await initPersistence(join(dir, 'loaded.json'), makeNewProject());
    await getDataProvider().setProjectData({ title: 'saved for both readers' });

    let releaseWrite!: () => void;
    const writeGate = new Promise<void>((resolve) => {
      releaseWrite = resolve;
    });
    const originalWrite = Low.prototype.write;
    const write = vi.spyOn(Low.prototype, 'write').mockImplementationOnce(async function () {
      await writeGate;
      await originalWrite.call(this);
    });

    const firstRead = getFileToRead();
    let secondFinished = false;
    const secondRead = getFileToRead().then((path) => {
      secondFinished = true;
      return path;
    });

    try {
      // Let ready readers finish while the filesystem write remains blocked.
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(secondFinished).toBe(false);
    } finally {
      releaseWrite();
      await Promise.all([firstRead, secondRead]);
      write.mockRestore();
    }

    const saved = JSON.parse(await readFile(await secondRead, 'utf-8'));
    expect(saved.project.title).toBe('saved for both readers');
  });
});

describe('project revision', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'ontime-data-provider-'));
  });

  afterEach(async () => {
    await flushPendingWrites();
    await rm(dir, { recursive: true, force: true });
  });

  const readRevision = async (file: string) => JSON.parse(await readFile(file, 'utf-8')).revision;

  it('is not bumped by loading a project', async () => {
    const file = join(dir, 'loaded.json');
    await initPersistence(file, { ...makeNewProject(), revision: 3 });

    expect(await readRevision(file)).toBe(3);
    await flushPendingWrites();
    expect(await readRevision(file)).toBe(3);
  });

  it('is not bumped by a save which changes nothing', async () => {
    const file = join(dir, 'loaded.json');
    const project = makeNewProject();
    await initPersistence(file, { ...project, revision: 3 });

    await getDataProvider().setProjectData({ title: project.project.title });
    await flushPendingWrites();
    expect(await readRevision(file)).toBe(3);
  });

  it('is bumped once per save which changes the project', async () => {
    const file = join(dir, 'loaded.json');
    await initPersistence(file, makeNewProject());

    await getDataProvider().setProjectData({ title: 'first' });
    await getDataProvider().setProjectData({ title: 'second' });
    await flushPendingWrites();
    expect(await readRevision(file)).toBe(1);

    await getDataProvider().setProjectData({ title: 'third' });
    expect(await readRevision(await getFileToRead())).toBe(2);
    expect(getDataProvider().getData().revision).toBe(2);
  });
});
