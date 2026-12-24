const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const { getProjectFiles, takeProjectFile } = require('../projectFiles.js');

test('finds only valid exported projects among the launch arguments', () => {
  const cwd = path.resolve('/shows');
  const absolute = path.resolve('/other', 'Gala night é.ontime');
  const args = ['.', '--allow-file-access', '--log=run.ontime', 'project.json', absolute, 'LOCAL.ONTIME'];
  assert.deepEqual(getProjectFiles(args, cwd), [absolute, path.join(cwd, 'LOCAL.ONTIME')]);
  assert.deepEqual(getProjectFiles(['file:///a%ZZ.ontime', pathToFileURL(absolute).href], cwd), [absolute]);
});

test('reports a file which cannot be read, and moves on to the next', async (t) => {
  const directory = mkdtempSync(path.join(tmpdir(), 'ontime-open-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const readable = path.join(directory, 'show.ontime');
  writeFileSync(readable, 'zip');
  const waiting = new Set([path.join(directory, 'gone.ontime'), readable]);
  const unreadable = [];
  const report = async (name) => unreadable.push(name);

  assert.deepEqual(await takeProjectFile(waiting, report), { name: 'show.ontime', data: Buffer.from('zip') });
  assert.deepEqual(unreadable, ['gone.ontime']);
  assert.equal(await takeProjectFile(waiting, report), null);
});
