const { apiRepoLatest, isMac, isWindows, linkToDownloads, version } = require('./externals.js');

/**
 * Resolves the name of a release artifact for the current platform
 * Names are defined in the electron-builder config
 * @param {string} releaseVersion - version of the release, without the v prefix
 * @returns {string}
 */
function getInstallerName(releaseVersion) {
  if (isWindows) {
    return `ontime-${releaseVersion}-win64.exe`;
  }
  if (isMac) {
    return `ontime-${releaseVersion}-macOS-${process.arch}.dmg`;
  }
  const arch = { x64: 'x86_64' }[process.arch] ?? process.arch;
  return `ontime-${releaseVersion}-linux-${arch}.AppImage`;
}

/**
 * Resolves the download page slug for the current platform
 * Slugs are a permanent contract with getontime.no/download/<slug>
 * @returns {string}
 */
function getDownloadSlug() {
  if (isWindows) {
    return 'windows';
  }
  if (isMac) {
    return `macos-${process.arch}`;
  }
  const arch = { x64: 'x64', arm64: 'arm64', arm: 'armv7' }[process.arch] ?? process.arch;
  return `linux-${arch}`;
}

/**
 * Checks the latest GitHub release against the running version
 * An update is only offered once the installer for this platform has been uploaded
 * @returns {Promise<{ version: string, url: string } | null>} - null if there is no update to offer
 */
async function getAvailableUpdate() {
  const response = await fetch(apiRepoLatest, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) {
    throw new Error(`Failed to fetch latest release: ${response.status}`);
  }

  const release = await response.json();
  const releaseVersion = release.tag_name.replace(/^v/, '');
  if (releaseVersion === version) {
    return null;
  }

  const installerName = getInstallerName(releaseVersion);
  const hasInstaller = release.assets?.some((asset) => asset.name === installerName);
  if (!hasInstaller) {
    return null;
  }

  // pinned to the version we announce, the download page may still be caching the previous release
  const url = `${linkToDownloads}/${getDownloadSlug()}?version=${encodeURIComponent(release.tag_name)}`;
  return { version: release.tag_name, url };
}

module.exports = { getAvailableUpdate };
