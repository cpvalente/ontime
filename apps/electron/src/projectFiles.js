const { readFile } = require('fs/promises');
const path = require('path');
const { fileURLToPath } = require('url');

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
 * Takes the next readable file out of the waiting ones
 * @param {Set<string>} waitingFiles
 * @param {(name: string, reason: string) => Promise<unknown>} reportUnreadable
 * @returns {Promise<{ name: string, data: Buffer } | null>} null when nothing is waiting
 */
async function takeProjectFile(waitingFiles, reportUnreadable) {
  for (const file of waitingFiles) {
    waitingFiles.delete(file);
    const name = path.basename(file);
    try {
      return { name, data: await readFile(file) };
    } catch {
      await reportUnreadable(name, 'This file could not be read');
    }
  }
  return null;
}

module.exports = { getProjectFiles, takeProjectFile };
