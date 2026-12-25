const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');

const { createServerProcess } = require('../serverProcess.js');

const entry = path.join(__dirname, 'fixtures', 'fakeServer.cjs');
const fastTiming = { restartDelayMs: 10, stableAfterMs: 5000, maxQuickRestarts: 3, stopGraceMs: 200 };

/** builds a server process for a fake behaviour, recording what the app is told */
function setup(behaviour) {
  const calls = { ready: [], errors: [], requests: [], restarts: 0, gaveUp: false };
  let onGiveUp = () => {};
  const gaveUp = new Promise((resolve) => (onGiveUp = resolve));
  let onFirstReady = () => {};
  const firstReady = new Promise((resolve) => (onFirstReady = resolve));

  const server = createServerProcess({
    nodeBin: process.execPath,
    entry,
    env: { ...process.env, FAKE_SERVER: behaviour },
    timing: fastTiming,
    onReady: (port, message) => {
      calls.ready.push({ port, message });
      onFirstReady();
    },
    onError: (message, unrecoverable) => calls.errors.push({ message, unrecoverable }),
    onQuit: () => calls.requests.push('quit'),
    onShowFolder: (folder) => calls.requests.push(folder),
    onRestart: () => (calls.restarts += 1),
    onGiveUp: () => {
      calls.gaveUp = true;
      onGiveUp();
    },
  });
  return { server, calls, gaveUp, firstReady };
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('reports the port once the server is ready and stops it cleanly', async () => {
  const { server, calls, firstReady } = setup('ready');
  server.start();
  await firstReady;

  assert.deepEqual(calls.ready, [{ port: 4001, message: 'Ontime is running' }]);
  await server.stop(0);
  assert.equal(calls.restarts, 0);
});

test('restarts a crashing server and gives up after too many quick crashes', async () => {
  const { server, calls, gaveUp } = setup('crash');
  server.start();
  await gaveUp;

  assert.equal(calls.restarts, 3);
  await server.stop(0);
});

test('does not restart after the server reports an unrecoverable error', async () => {
  const { server, calls } = setup('unrecoverable');
  server.start();
  await wait(300);

  assert.deepEqual(calls.errors, [{ message: 'broken project', unrecoverable: true }]);
  assert.equal(calls.restarts, 0);
  await server.stop(0);
});

test('passes on what the user asks for in the editor', async () => {
  const { server, calls, firstReady } = setup('requests');
  server.start();
  await firstReady;

  assert.deepEqual(calls.requests, ['/projects/one', 'quit']);
  await server.stop(0);
});

test('starts again after giving up', async () => {
  const { server, calls, gaveUp, firstReady } = setup('crash');
  server.start();
  await gaveUp;
  await server.restart(0, { FAKE_SERVER: 'ready' });
  await firstReady;

  assert.equal(calls.ready.length, 1);
  await server.stop(0);
});

test('kills a server that does not exit after being asked to stop', async () => {
  const { server, firstReady } = setup('ignore-shutdown');
  server.start();
  await firstReady;

  const startedAt = Date.now();
  await server.stop(0);
  assert.ok(Date.now() - startedAt >= fastTiming.stopGraceMs);
});

test('reports a missing node binary as unrecoverable', async () => {
  const errors = [];
  const server = createServerProcess({
    nodeBin: path.join(__dirname, 'missing-node'),
    entry,
    timing: fastTiming,
    onReady: () => {},
    onError: (message, unrecoverable) => errors.push(unrecoverable),
    onRestart: () => assert.fail('must not restart'),
    onGiveUp: () => assert.fail('must not give up'),
  });
  server.start();
  await wait(100);

  assert.deepEqual(errors, [true]);
  await server.stop(0);
});

test('restarts on request with the new environment', async () => {
  const ready = [];
  let onSecondReady = () => {};
  const secondReady = new Promise((resolve) => (onSecondReady = resolve));
  const server = createServerProcess({
    nodeBin: process.execPath,
    entry,
    env: { ...process.env, FAKE_SERVER: 'ready' },
    timing: fastTiming,
    onReady: (port) => {
      ready.push(port);
      if (ready.length === 2) onSecondReady();
    },
    onError: () => {},
    onRestart: () => assert.fail('a requested restart is not a crash'),
    onGiveUp: () => {},
  });
  server.start();
  await wait(200);
  await server.restart(0, { PORT: '4002' });
  await secondReady;

  assert.deepEqual(ready, [4001, 4002]);
  await server.stop(0);
});
