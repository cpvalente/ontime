/**
 * The launcher page's only way to reach the shell
 * Another shell provides the same window.ontimeLauncher and the page works unchanged
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ontimeLauncher', {
  /** @param {(state: object) => void} callback - called with the launcher state on every change */
  onState: (callback) => {
    ipcRenderer.on('launcher:state', (_event, state) => callback(state));
    ipcRenderer.send('launcher:ready');
  },
  /** @param {() => void} callback - the user asked to quit from outside the page, eg: closing the window */
  onConfirmQuit: (callback) => ipcRenderer.on('launcher:confirm-quit', () => callback()),
  openEditor: () => ipcRenderer.send('launcher:open-editor'),
  openUpdate: () => ipcRenderer.send('launcher:open-update'),
  /** @param {'docs' | 'github' | 'discord'} name */
  openLink: (name) => ipcRenderer.send('launcher:open-link', name),
  openCrashLogs: () => ipcRenderer.send('launcher:open-crash-logs'),
  /** @param {number} port */
  setPort: (port) => ipcRenderer.send('launcher:set-port', port),
  restart: () => ipcRenderer.send('launcher:restart'),
  /** @param {string} address - one of the addresses in the state */
  copyAddress: (address) => ipcRenderer.send('launcher:copy-address', address),
  hide: () => ipcRenderer.send('launcher:hide'),
  quit: () => ipcRenderer.send('launcher:quit'),
});
