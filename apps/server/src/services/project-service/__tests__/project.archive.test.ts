import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { buffer } from 'node:stream/consumers';

import { ZipFile } from 'yazl';

import {
  assertFileFits,
  isProjectPath,
  maxProjectFiles,
  maxProjectSize,
  packProject,
  readProjectFolder,
  unpackProject,
} from '../project.archive.js';
import { InvalidProjectArchive, ProjectTooLarge, TooManyProjectFiles } from '../project.errors.js';

const everyFile = {
  'project.json': '{"settings":{}}',
  'name.txt': 'Gala',
  'override.css': ':root {}',
  'translations.json': '{}',
  'assets/logo.png': 'logo',
  'views/stage-left/index.html': '<p>left</p>',
  'views/stage-left/fonts/Brand.woff2': 'font',
};

const toFiles = (files: Record<string, string>) =>
  new Map(Object.entries(files).map(([path, content]) => [path, Buffer.from(content)]));

/** a zip made by another tool, where any name goes */
function zipOf(files: Record<string, string>): Promise<Buffer> {
  const zip = new ZipFile();
  for (const [path, content] of Object.entries(files)) zip.addBuffer(Buffer.from(content), path);
  zip.end();
  return buffer(zip.outputStream);
}

/** renames an entry in place, to a name a zip library refuses to write */
function renameEntry(archive: Buffer, from: string, to: string): Buffer {
  expect(to).toHaveLength(from.length);
  return Buffer.from(archive.toString('latin1').replaceAll(from, to), 'latin1');
}

describe('packProject() and unpackProject()', () => {
  it('bring back every file as it was', async () => {
    const files = toFiles(everyFile);

    await expect(unpackProject(await packProject(files))).resolves.toEqual({ files, skipped: 0 });
  });

  it('leave out what does not belong to a project, and count it', async () => {
    const archive = await zipOf({
      ...everyFile,
      'notes.txt': 'notes',
      'assets/run.exe': 'x',
      'backups/project.json': '{}',
    });

    const { files, skipped } = await unpackProject(archive);

    expect([...files.keys()].sort()).toEqual(Object.keys(everyFile).sort());
    expect(skipped).toBe(3);
  });

  it.each([
    ['is not a zip', () => Buffer.from('{"settings":{}}')],
    ['is empty', () => Buffer.alloc(0)],
    ['has no project', () => zipOf({ 'name.txt': 'Gala' })],
    ['has its project in a folder', () => zipOf({ 'Gala/project.json': '{}' })],
    ['is cut short', async () => (await zipOf(everyFile)).subarray(0, 200)],
    ['has a path which leaves the folder', async () => renameEntry(await zipOf(everyFile), 'name.txt', '../e.txt')],
    [
      'has a damaged file',
      async () => {
        const zip = new ZipFile();
        zip.addBuffer(Buffer.from('{"title":"one"}'), 'project.json', { compress: false });
        zip.end();
        return renameEntry(await buffer(zip.outputStream), '"one"', '"two"');
      },
    ],
  ])('refuse a file which %s', async (_case, makeArchive) => {
    await expect(unpackProject(await makeArchive())).rejects.toThrow(InvalidProjectArchive);
  });

  it('refuse an archive which unpacks to more than a project can be', async () => {
    // 11MB of the same byte are a few KB in the archive
    const archive = await zipOf({ ...everyFile, 'assets/large.png': 'a'.repeat(maxProjectSize + 1) });
    expect(archive.length).toBeLessThan(100_000);

    await expect(unpackProject(archive)).rejects.toThrow(ProjectTooLarge);
  });

  it('take an archive with as many files as a project can have, and refuse one with more', async () => {
    const files = Object.fromEntries(Array.from({ length: maxProjectFiles - 1 }, (_, i) => [`views/a/${i}`, '']));
    const most = { 'project.json': '{}', ...files };
    expect((await unpackProject(await zipOf(most))).files.size).toBe(maxProjectFiles);

    // files which do not belong to a project cost memory too
    await expect(unpackProject(await zipOf({ ...most, 'notes.txt': '' }))).rejects.toThrow(TooManyProjectFiles);
  });

  it('keep one of the files which would overwrite each other where case is ignored', async () => {
    const archive = await zipOf({ ...everyFile, 'views/stage-left/INDEX.html': 'other' });

    await expect(unpackProject(archive)).resolves.toEqual({ files: toFiles(everyFile), skipped: 1 });
  });

  it('refuse an archive which declares less than it unpacks to', async () => {
    const archive = await zipOf({ 'project.json': '{}'.padEnd(5000) });
    const size = Buffer.alloc(4);
    size.writeUInt32LE(5000);
    const small = Buffer.alloc(4);
    small.writeUInt32LE(2);
    const lying = renameEntry(archive, size.toString('latin1'), small.toString('latin1'));

    await expect(unpackProject(lying)).rejects.toThrow(InvalidProjectArchive);
  });
});

describe('isProjectPath()', () => {
  it.each(Object.keys(everyFile))('takes %s', (path) => {
    expect(isProjectPath(path)).toBe(true);
  });

  it.each([
    '',
    'assets',
    'assets/.hidden.png',
    'assets/notes.txt',
    'assets/deep/logo.png',
    'assets/../project.png',
    'assets/a\\b.png',
    'assets/C:logo.png',
    'views/stage/C:page.js',
    'assets/a\0.png',
    `assets/${'é'.repeat(130)}.png`,
    'views/index.html',
    'views/../index.html',
    'views/Stage/index.html',
    'views/script.js',
    'views/stage',
    'views/stage/',
    'views/stage/.env',
    'views/stage/.git/config',
    'views/stage/../../project.json',
    'views/stage/a//b.js',
    'views/stage/a\\b.js',
    'views/stage/a\n.js',
    'views/stage/nul.txt',
    `views/stage/${'a/'.repeat(130)}b.js`,
    'backups/project.json',
    '/project.json',
    './project.json',
    'PROJECT.JSON',
  ])('does not take %j', (path) => {
    expect(isProjectPath(path)).toBe(false);
  });
});

function writeFolder(files: Record<string, string>): string {
  const folder = mkdtempSync(join(tmpdir(), 'archive-'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), content);
  }
  return folder;
}

describe('readProjectFolder()', () => {
  it('reads what moves with the project, and counts only what the user may miss', async () => {
    const folder = writeFolder({
      ...everyFile,
      'backups/project.json': '{}',
      'assets/.DS_Store': 'x',
      '.project.json.tmp': '{',
      'assets/poster.pdf': 'pdf',
    });

    await expect(readProjectFolder(folder)).resolves.toEqual({ files: toFiles(everyFile), skipped: 1 });
  });

  it('refuses a project which would not import again', async () => {
    const folder = writeFolder({ ...everyFile, 'assets/large.png': 'a'.repeat(maxProjectSize) });

    await expect(readProjectFolder(folder)).rejects.toThrow(ProjectTooLarge);
  });
});

describe('unpackProject() with a path which is a file and a folder', () => {
  it('refuses the archive', async () => {
    const archive = await zipOf({ ...everyFile, 'views/demo/a': '1', 'views/demo/A/b': '2' });

    await expect(unpackProject(archive)).rejects.toThrow(InvalidProjectArchive);
  });
});

describe('assertFileFits()', () => {
  const view = 'views/stage/index.html';

  it('counts what is there, without the file which is replaced', async () => {
    const folder = writeFolder({ 'project.json': '{}', [view]: 'a'.repeat(6_000_000) });

    await expect(assertFileFits(folder, maxProjectSize - 6_000_002)).resolves.toBeUndefined();
    await expect(assertFileFits(folder, maxProjectSize - 6_000_001)).rejects.toThrow(ProjectTooLarge);
    await expect(assertFileFits(folder, 9_000_000, view)).resolves.toBeUndefined();
  });

  it('lets a project which is already too large get smaller', async () => {
    const folder = writeFolder({ 'project.json': 'a'.repeat(maxProjectSize), [view]: 'a'.repeat(100) });

    await expect(assertFileFits(folder, 50, view)).resolves.toBeUndefined();
    await expect(assertFileFits(folder, 101, view)).rejects.toThrow(ProjectTooLarge);
  });
});
