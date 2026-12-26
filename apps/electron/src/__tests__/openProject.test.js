const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const { createOpenProject, getProjectFiles } = require('../openProject.js');

const baseUrl = 'http://localhost:4001';
const imported = () => Response.json({ id: 'a', name: 'show' }, { status: 201 });

/** what happens when the user opens a file, while the server has a playback state and answers the import */
async function open(t, { playback = 'stop', isConfirmed = false, answer = imported, isMissing = false } = {}) {
  const directory = mkdtempSync(path.join(tmpdir(), 'ontime-open-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'show.ontime');
  if (!isMissing) writeFileSync(file, 'zip');

  const result = { asked: [], sent: [], notified: 0, errors: [] };
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url === `${baseUrl}/api/poll`) return Response.json({ payload: { timer: { playback } } });
    assert.equal(url, `${baseUrl}/data/projects/import`);
    const project = init.body.get('project');
    result.sent.push([project.name, await project.text()]);
    return answer();
  });
  const openProject = createOpenProject(
    baseUrl,
    async (name) => {
      result.asked.push(name);
      return isConfirmed;
    },
    () => result.notified++,
    async (name, reason) => result.errors.push([name, reason]),
  );
  await openProject(file);
  return result;
}

const sent = [['show.ontime', 'zip']];

test('finds only valid exported projects among the launch arguments', () => {
  const cwd = path.resolve('/shows');
  const absolute = path.resolve('/other', 'Gala night é.ontime');
  const args = ['.', '--allow-file-access', '--log=run.ontime', 'project.json', absolute, 'LOCAL.ONTIME'];
  assert.deepEqual(getProjectFiles(args, cwd), [absolute, path.join(cwd, 'LOCAL.ONTIME')]);
  assert.deepEqual(getProjectFiles(['file:///a%ZZ.ontime', pathToFileURL(absolute).href], cwd), [absolute]);
});

test('imports a project without asking when nothing is playing', async (t) => {
  assert.deepEqual(await open(t), { asked: [], sent, notified: 1, errors: [] });
});

for (const playback of ['play', 'pause', 'roll']) {
  test(`asks before it stops playback in ${playback}`, async (t) => {
    const asked = ['show.ontime'];
    assert.deepEqual(await open(t, { playback }), { asked, sent: [], notified: 0, errors: [] });
    assert.deepEqual(await open(t, { playback, isConfirmed: true }), { asked, sent, notified: 1, errors: [] });
  });
}

test('explains why a project was not imported', async (t) => {
  const missing = await open(t, { isMissing: true });
  assert.deepEqual(missing.errors, [['show.ontime', 'This file could not be read']]);

  const damaged = await open(t, { answer: () => Response.json({ message: 'It is damaged' }, { status: 422 }) });
  assert.deepEqual(damaged.errors, [['show.ontime', 'It is damaged']]);
  assert.equal(damaged.notified, 0);
});
