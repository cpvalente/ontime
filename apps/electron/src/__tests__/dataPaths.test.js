const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { getAppDataPath, getV4DataPath } = require('../dataPaths.js');

const env = { HOME: '/home/me', APPDATA: 'C:\\Users\\me\\AppData\\Roaming' };

test('resolves the v4 folder and the v5 folder inside it on every platform', () => {
  assert.equal(getV4DataPath('darwin', env), path.join('/home/me', 'Library', 'Application Support', 'Ontime'));
  assert.equal(getV4DataPath('linux', env), path.join('/home/me', '.Ontime'));
  assert.equal(getAppDataPath('linux', env), path.join('/home/me', '.Ontime', 'v5'));
  assert.equal(getAppDataPath('win32', env), path.join(env.APPDATA, 'Ontime', 'v5'));
});

test('ONTIME_DATA moves the v4 folder, and the v5 folder with it, as it does for the server', () => {
  const moved = { ...env, ONTIME_DATA: '/data/ontime' };
  assert.equal(getV4DataPath('darwin', moved), path.join('/data/ontime'));
  assert.equal(getAppDataPath('darwin', moved), path.join('/data/ontime', 'v5'));
});

test('an unknown platform has no folder', () => {
  assert.equal(getAppDataPath('freebsd', env), '');
});
