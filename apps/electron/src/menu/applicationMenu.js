const { Menu } = require('electron');

const { isMac } = require('../externals.js');

/**
 * The launcher has no menu options of its own
 * macOS keeps its standard app and Edit menus: without them Cmd+Q, Cmd+H
 * and copy and paste in the port field stop working
 * @param {function} askToQuit - asks the launcher to confirm quitting
 * @returns {Menu | null} - null removes the menu bar
 */
function getApplicationMenu(askToQuit) {
  if (!isMac) {
    return null;
  }

  return Menu.buildFromTemplate([
    {
      label: 'Ontime',
      submenu: [
        { role: 'about', label: 'About Ontime' },
        { type: 'separator' },
        { role: 'hide', label: 'Hide Ontime' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { label: 'Quit Ontime', click: askToQuit, accelerator: 'Cmd+Q' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
  ]);
}

module.exports = { getApplicationMenu };
