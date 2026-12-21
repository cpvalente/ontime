const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdirSync, mkdtempSync, rmSync, readdirSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');

const { createRevealProjectFolder } = require('../revealFolder.js');

function folder(t) {
  const directory = mkdtempSync(path.join(tmpdir(), 'ontime-reveal-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

const projectId = '3f2c9a52-7d1e-4b6a-9c3d-0e5f8a1b2c4d';

test('opens the folder of a project', async (t) => {
  const projects = folder(t);
  mkdirSync(path.join(projects, projectId));
  const opened = [];
  const reveal = createRevealProjectFolder(projects, async (target) => {
    opened.push(target);
    return '';
  });
  assert.equal(await reveal(projectId), true);
  assert.deepEqual(opened, [path.join(projects, projectId)]);
});

test('opens the projects folder, and creates nothing, when the project has no folder yet', async (t) => {
  const projects = folder(t);
  const opened = [];
  const reveal = createRevealProjectFolder(projects, async (target) => {
    opened.push(target);
    return '';
  });
  assert.equal(await reveal(projectId), true);
  assert.deepEqual(opened, [projects]);
  assert.deepEqual(readdirSync(projects), []);
});

test('only joins a project id into the path', async (t) => {
  const projects = folder(t);
  const opened = [];
  const reveal = createRevealProjectFolder(projects, async (target) => {
    opened.push(target);
    return '';
  });
  const invalid = [
    '..',
    '../escape',
    `${projectId}/..`,
    `${projectId}/extra`,
    projectId.toUpperCase(),
    projectId.slice(1),
    '',
    undefined,
    null,
    42,
    { id: projectId },
  ];
  for (const value of invalid) {
    assert.equal(await reveal(value), false);
  }
  assert.deepEqual(opened, []);
  assert.deepEqual(readdirSync(projects), []);
});

test('reports a failure to open a project folder', async (t) => {
  const reveal = createRevealProjectFolder(folder(t), async () => 'failed to open');
  assert.equal(await reveal(projectId), false);
});
