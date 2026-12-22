import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { buffer } from 'node:stream/consumers';

import { ZipFile } from 'yazl';

import { isProjectPath, maxProjectSize, packProject, readProjectFolder, unpackProject } from '../project.archive.js';
import { InvalidProjectArchive, ProjectTooLarge } from '../project.errors.js';

const everyFile = {
  'project.json': '{"settings":{}}',
  'name.txt': 'Gala',
  'override.css': ':root {}',
  'translations.json': '{}',
  'assets/logo.png': 'logo',
  'views/stage-left/index.html': '<p>left</p>',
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
    'assets/a\0.png',
    `assets/${'é'.repeat(130)}.png`,
    'views/index.html',
    'views/../index.html',
    'views/Stage/index.html',
    'views/stage/script.js',
    'views/stage/index.html/x',
    'backups/project.json',
    '/project.json',
    './project.json',
    'PROJECT.JSON',
  ])('does not take %j', (path) => {
    expect(isProjectPath(path)).toBe(false);
  });
});

describe('readProjectFolder()', () => {
  function writeFolder(files: Record<string, string>): string {
    const folder = mkdtempSync(join(tmpdir(), 'archive-'));
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(folder, path)), { recursive: true });
      writeFileSync(join(folder, path), content);
    }
    return folder;
  }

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
