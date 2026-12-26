import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { copyDirectory } from '../fileManagement.js';

describe('copyDirectory()', () => {
  it('copies nested folders into a destination which does not exist', async () => {
    const root = mkdtempSync(join(tmpdir(), 'ontime-copy-'));
    try {
      mkdirSync(join(root, 'src/views/demo'), { recursive: true });
      writeFileSync(join(root, 'src/override.css'), 'css');
      writeFileSync(join(root, 'src/views/demo/index.html'), 'html');

      await copyDirectory(join(root, 'src'), join(root, 'dest'));

      expect(readFileSync(join(root, 'dest/override.css'), 'utf-8')).toBe('css');
      expect(readFileSync(join(root, 'dest/views/demo/index.html'), 'utf-8')).toBe('html');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
