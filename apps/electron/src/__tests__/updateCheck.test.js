const { afterEach, test } = require('node:test');
const assert = require('node:assert/strict');

const { build } = require('../../package.json');
const { getAvailableUpdate } = require('../updateCheck.js');

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** the file electron-builder makes for this platform */
function builtFile(version) {
  const platform = { win32: build.nsis, darwin: build.dmg }[process.platform] ?? build.linux;
  const arch = process.platform === 'linux' && process.arch === 'x64' ? 'x86_64' : process.arch;
  return platform.artifactName.replace('${version}', version).replace('${arch}', arch);
}

function latestReleaseIs(tag, ...files) {
  const release = { tag_name: tag, assets: files.map((name) => ({ name })) };
  globalThis.fetch = async () => Response.json(release);
}

test('offers a release once the file for this platform is uploaded', async () => {
  latestReleaseIs('v99.1.0', builtFile('99.1.0'));
  const update = await getAvailableUpdate();
  assert.equal(update.version, 'v99.1.0');
  assert.match(update.url, /\?version=v99\.1\.0$/);
});

test('offers nothing while the file for this platform is missing', async () => {
  latestReleaseIs('v99.1.0', 'ontime-99.1.0-other.zip');
  assert.equal(await getAvailableUpdate(), null);
});
