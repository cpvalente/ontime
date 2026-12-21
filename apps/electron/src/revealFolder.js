const fs = require('fs');
const path = require('path');

/** Keep in step with the server's isProjectId, the id names the project's folder */
const projectIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Creates the handler which shows the folder of one project in the file manager
 * The renderer sends a project id, which is never trusted: only a uuid is joined into the path
 * A project whose folder is not there (eg: it was removed by hand) opens the projects folder
 * @param {string} projectsPath - the folder holding the projects
 * @param {(path: string) => Promise<string>} openPath - opens a path in the file manager
 */
function createRevealProjectFolder(projectsPath, openPath) {
  return async function revealProjectFolder(id) {
    if (typeof id !== 'string' || !projectIdPattern.test(id)) return false;
    const folder = path.join(projectsPath, id);
    const error = await openPath(fs.existsSync(folder) ? folder : projectsPath);
    return error === '';
  };
}

module.exports = { createRevealProjectFolder };
