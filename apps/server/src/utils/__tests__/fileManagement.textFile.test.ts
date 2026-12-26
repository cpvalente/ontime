import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { readTextIfExists, writeTextFile } from '../fileManagement.js';

describe('text files', () => {
  const root = mkdtempSync(join(tmpdir(), 'ontime-text-'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it('reads null for a file which does not exist, and an empty file as an empty string', async () => {
    expect(await readTextIfExists(join(root, 'missing.css'))).toBeNull();
    writeFileSync(join(root, 'empty.css'), '');
    expect(await readTextIfExists(join(root, 'empty.css'))).toBe('');
  });

  it('does not hide other read errors', async () => {
    // a directory cannot be read as a file
    await expect(readTextIfExists(root)).rejects.toThrow();
  });

  it('writes a file and the folder it lives in', async () => {
    await writeTextFile(join(root, 'new-folder', 'override.css'), 'a {}');
    expect(readFileSync(join(root, 'new-folder', 'override.css'), 'utf-8')).toBe('a {}');
  });
});
