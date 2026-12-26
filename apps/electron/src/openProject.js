const { readFile } = require('fs/promises');
const path = require('path');
const { fileURLToPath } = require('url');

const { requestFromServer } = require('./serverRequest.js');

/** the same as isPlaybackActive() in ontime-utils, which the desktop app does not bundle */
const activePlayback = ['play', 'pause', 'roll'];

/**
 * Finds the exported projects which the app was asked to open
 * Linux launchers may give a file as a URL, and a terminal may give a relative path
 * @param {string[]} args - launch arguments, which also hold switches from Electron
 * @param {string} workingDirectory
 * @returns {string[]} absolute paths
 */
function getProjectFiles(args, workingDirectory) {
  return args
    .filter((arg) => !arg.startsWith('-') && arg.toLowerCase().endsWith('.ontime'))
    .flatMap((arg) => {
      if (!arg.startsWith('file://')) return path.resolve(workingDirectory, arg);
      try {
        return fileURLToPath(arg);
      } catch {
        // a malformed URL must not stop the app from starting
        return [];
      }
    });
}

/**
 * Creates the handler which imports an exported project, and loads it
 * @param {string} baseUrl
 * @param {(name: string) => Promise<boolean>} confirmStop - asks before the import stops playback
 * @param {() => void} onImported
 * @param {(name: string, reason: string) => Promise<unknown>} showError - tells the user why a file was not imported
 */
function createOpenProject(baseUrl, confirmStop, onImported, showError) {
  return async function openProject(file) {
    const name = path.basename(file);
    try {
      const data = await readFile(file).catch(() => {
        throw new Error('This file could not be read');
      });

      // loading the imported project stops playback
      const { payload } = await (await requestFromServer(`${baseUrl}/api/poll`)).json();
      if (activePlayback.includes(payload.timer.playback) && !(await confirmStop(name))) return;

      const body = new FormData();
      body.append('project', new File([data], name));
      await requestFromServer(`${baseUrl}/data/projects/import`, { method: 'POST', body });
      onImported();
    } catch (error) {
      await showError(name, error.message);
    }
  };
}

module.exports = { createOpenProject, getProjectFiles };
