const assert = require('node:assert/strict');
const { test } = require('node:test');

const { getUnavailablePort } = require('../portWarning.js');

test('reads the requested port from the server fallback error', () => {
  assert.equal(getUnavailablePort('Port unavailable port=4001 fallback=53812'), 4001);
});

test('ignores other errors', () => {
  assert.equal(getUnavailablePort('Could not load project file=demo.json'), null);
  assert.equal(getUnavailablePort('Ontime failed to start: Port unavailable port=4001'), null);
});
