const { test } = require('node:test');
const assert = require('node:assert/strict');

const { createExportProject } = require('../exportProject.js');

const url = 'http://localhost:4001/data/projects/current/export';

/** what the user gets when the server answers the export with a response */
async function exportWith(t, respond) {
  t.mock.method(globalThis, 'fetch', async () => respond());
  const downloads = [];
  const errors = [];
  const exportProject = createExportProject(
    (target) => downloads.push(target),
    (message) => errors.push(message),
  );
  await exportProject(url);
  return { downloads, errors };
}

test('downloads a project which the server exports', async (t) => {
  assert.deepEqual(await exportWith(t, () => new Response('zip')), { downloads: [url], errors: [] });
});

test('shows why the server refused, and downloads nothing', async (t) => {
  const refuse = () => Response.json({ message: 'A project can be up to 10MB' }, { status: 413 });
  assert.deepEqual(await exportWith(t, refuse), { downloads: [], errors: ['A project can be up to 10MB'] });
});

test('shows an error when the server does not answer', async (t) => {
  const fail = () => {
    throw new Error('net::ERR_CONNECTION_REFUSED');
  };
  assert.deepEqual(await exportWith(t, fail), { downloads: [], errors: ['Could not reach Ontime'] });
});
