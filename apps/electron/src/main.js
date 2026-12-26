const {
  app,
  BrowserWindow,
  Menu,
  clipboard,
  globalShortcut,
  dialog,
  ipcMain,
  shell,
  Notification,
  Tray,
  nativeTheme,
} = require('electron');
const fs = require('fs');
const path = require('path');

const { getApplicationMenu } = require('./menu/applicationMenu.js');
const { getTrayMenu } = require('./menu/trayMenu.js');
const { getNetworkAddresses } = require('./networkAddresses.js');
const { createOpenProject, getProjectFiles } = require('./openProject.js');
const { getUnavailablePort } = require('./portWarning.js');
const { createServerProcess } = require('./serverProcess.js');
const { getAvailableUpdate } = require('./updateCheck.js');

const electronConfig = require('./electron.config.js');
const {
  env,
  isProduction,
  isWindows,
  releaseTag,
  serverEntryPath,
  getClientUrl,
  appIcon,
  trayIcon,
  linkToDocs,
  linkToGitHub,
  linkToDiscord,
  crashLogPath,
} = require('./externals.js');

if (!isProduction) {
  console.log(`Electron running in ${env} environment`);
  console.log(`Ontime server at ${serverEntryPath}`);
  process.traceProcessWarnings = true;
}

/** the launcher grows to make room for a warning or an error */
const launcherSize = { width: 360, height: 600, heightWithBanner: 720 };

/** the only pages the launcher can open, by name */
const launcherLinks = { docs: linkToDocs, github: linkToGitHub, discord: linkToDiscord };

/** in development the server runs separately, on its default port */
const developmentServerPort = 4001;

/**
 * Flag whether user has confirmed a quit
 * Used to let the window close
 */
let isQuitting = false;

/** Flag whether the check for updates on startup has been done */
let hasCheckedForUpdates = false;

/** Resolves once the server has started for the first time */
const serverReady = Promise.withResolvers();

/** Imports of the projects the user opened with the app, one after the other since each loads its project */
let projectImports = serverReady.promise;

/** Files whose import has not started, opening one again while the app starts must not import it twice */
const waitingFiles = new Set();

/** @type {(file: string) => Promise<void>} set on every server start, which may change the port */
let openProject;

/** @type {BrowserWindow} */
let win;

/** @type {Tray} */
let tray;

/** @type {ReturnType<typeof createServerProcess> | null} */
let serverProcess = null;

/**
 * What the launcher page shows, sent to it on every change
 * @type {{
 *   status: 'starting' | 'running' | 'failed',
 *   error: string | null,
 *   port: number | null,
 *   addresses: string[],
 *   version: string,
 *   unavailablePort: number | null,
 *   update: { version: string, url: string } | null,
 * }}
 */
const launcherState = {
  status: 'starting',
  error: null,
  port: null,
  addresses: [],
  version: releaseTag,
  unavailablePort: null,
  update: null,
};

/**
 * @param {Partial<typeof launcherState>} changes
 */
function updateLauncher(changes) {
  Object.assign(launcherState, changes);
  if (isQuitting || !win) return;

  const hasBanner = launcherState.unavailablePort !== null || launcherState.status === 'failed';
  const height = hasBanner ? launcherSize.heightWithBanner : launcherSize.height;
  win.setContentSize(launcherSize.width, height);
  win.webContents.send('launcher:state', launcherState);

  const isRunning = launcherState.status === 'running';
  tray.setToolTip(isRunning ? `Ontime is running on port ${launcherState.port}` : 'Ontime is not running');
}

/**
 * Starts the server in its own process, running electron's binary as plain node
 */
function startBackend() {
  // in dev mode, we expect both UI and server to be running
  if (!isProduction) {
    onServerReady(developmentServerPort);
    return;
  }

  serverProcess = createServerProcess({
    nodeBin: process.execPath,
    entry: serverEntryPath,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    onReady: onServerReady,
    onError: escalateError,
    onQuit: appShutdown,
    onShowFolder: (folder) => {
      shell.openPath(folder);
    },
    onRestart: () => {
      updateLauncher({ status: 'starting', unavailablePort: null });
      showNotification('Ontime server stopped unexpectedly', 'Restarting the server');
    },
    onGiveUp: () => showFailure('The server stopped unexpectedly too many times.'),
  });
  serverProcess.start();
}

/**
 * @param {number} port - the port the server ended up on
 */
function onServerReady(port) {
  updateLauncher({ status: 'running', error: null, port, addresses: getNetworkAddresses(port) });
  openProject = createOpenProject(
    `http://localhost:${port}`,
    confirmStopPlayback,
    () => showNotification('Project opened', 'Click to open the editor', () => openInBrowser('/editor')),
    showImportError,
  );
  serverReady.resolve();
  checkForUpdates();
}

/**
 * The server is not running and will not restart by itself, the launcher offers to start it again
 * @param {string} error
 */
function showFailure(error) {
  updateLauncher({ status: 'failed', error, port: null, addresses: [], unavailablePort: null });
  bringToFront();
}

/**
 * @param {number} [port] - starts on a new port, which the server saves
 */
async function restartServer(port) {
  if (!serverProcess) {
    console.log('Electron cannot restart a server it did not start');
    return;
  }
  updateLauncher({ status: 'starting', error: null, unavailablePort: null });
  await serverProcess.restart(electronConfig.appIni.shutdownCode, port === undefined ? {} : { PORT: String(port) });
}

/**
 * @description utility function to create a notification
 * @param {string} title - Notification title
 * @param {string} body - Notification body
 * @param {() => void} [onClick]
 */
function showNotification(title, body, onClick) {
  const notification = new Notification({
    title,
    body,
    silent: true,
  });
  if (onClick) {
    notification.on('click', onClick);
  }
  notification.show();
}

/**
 * Opens a page of the running server in the default browser
 * In development the client has its own dev server, getClientUrl knows where
 * @param {string} location - path and query, eg: /editor
 */
function openInBrowser(location) {
  if (launcherState.port === null) return;
  const clientUrl = getClientUrl(isProduction ? launcherState.port : undefined);
  shell.openExternal(`${clientUrl}${location}`).catch(() => {
    /** unhandled error */
  });
}

/**
 * Opens the download page of the available update in the default browser
 */
function openUpdateDownload() {
  if (!launcherState.update) return;
  shell.openExternal(launcherState.update.url).catch(() => {
    /** unhandled error */
  });
}

/**
 * Tells the user once per launch when a newer release is available, clicking the notification opens its download
 */
async function checkForUpdates() {
  if (!isProduction || hasCheckedForUpdates) return;
  hasCheckedForUpdates = true;

  try {
    const update = await getAvailableUpdate();
    if (update) {
      updateLauncher({ update });
      showNotification('Update available', `Click to download Ontime ${update.version}`, openUpdateDownload);
    }
  } catch (_error) {
    /** the check is best effort, the user is not waiting for it */
  }
}

/**
 * Stops the server process and closes the electron app
 */
async function appShutdown() {
  if (isQuitting) {
    return;
  }
  isQuitting = true;

  // the server saves its state before exiting, the window goes away while it does
  win.hide();
  tray.destroy();
  await serverProcess?.stop(electronConfig.appIni.shutdownCode);

  win.destroy();
  app.quit();
}

/**
 * Sets Ontime window in focus
 */
function bringToFront() {
  if (win.isMinimized()) {
    win.restore();
  }
  win.show();
  win.focus();
}

/**
 * Asks the launcher to confirm before quitting
 */
function askToQuit() {
  bringToFront();
  win.webContents.send('launcher:confirm-quit');
}

/**
 * Allows processes to escalate errors to be shown in electron
 * @param {string} error
 * @param {boolean} unrecoverable
 */
function escalateError(error, unrecoverable = false) {
  if (unrecoverable) {
    showFailure(error);
    return;
  }

  // the launcher explains a port fallback itself
  const unavailablePort = getUnavailablePort(error);
  if (unavailablePort !== null) {
    updateLauncher({ unavailablePort });
    return;
  }

  dialog.showErrorBox('An error occurred', error);
}

/**
 * Imports exported projects once the server is ready
 * @param {string[]} files
 */
function openProjectFiles(files) {
  for (const file of files) {
    if (waitingFiles.has(file)) continue;
    waitingFiles.add(file);
    projectImports = projectImports.then(() => {
      waitingFiles.delete(file);
      return openProject(file);
    });
  }
}

/**
 * Asks the user before an import stops playback
 * @param {string} name
 * @returns {Promise<boolean>}
 */
async function confirmStopPlayback(name) {
  const { response } = await dialog.showMessageBox(win, {
    type: 'question',
    message: `Import "${name}" and stop playback?`,
    buttons: ['Import', 'Cancel'],
    defaultId: 1,
    cancelId: 1,
    // Windows would show Import as a large command link instead of a button
    noLink: true,
  });
  return response === 0;
}

/**
 * Tells the user why a file was not imported
 * @param {string} name
 * @param {string} reason
 */
function showImportError(name, reason) {
  return dialog.showMessageBox(win, { type: 'error', message: `Could not open "${name}"`, detail: reason });
}

const launchFiles = getProjectFiles(process.argv.slice(1), process.cwd());

// Ensure there isn't another instance of the app running already
const lock = app.requestSingleInstanceLock();
if (!lock) {
  // the running instance opens our files
  if (launchFiles.length === 0) {
    dialog.showErrorBox('Multiple instances', 'An instance of the App is already running.');
  }
  // unlike quit, exit does not go on to start the app
  app.exit();
} else {
  openProjectFiles(launchFiles);
  app.on('second-instance', (_event, argv, workingDirectory) => {
    // Someone tried to run a second instance, we should focus our window.
    if (win) {
      bringToFront();
    }
    openProjectFiles(getProjectFiles(argv, workingDirectory));
  });
}

// macOS gives files in an event, which comes before ready when the file launches the app
app.on('open-file', (event, file) => {
  event.preventDefault();
  if (win) {
    bringToFront();
  }
  openProjectFiles(getProjectFiles([file], '/'));
});

/**
 * Creates the launcher window
 */
function createWindow() {
  win = new BrowserWindow({
    width: launcherSize.width,
    height: launcherSize.height,
    useContentSize: true,
    frame: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    title: 'Ontime',
    backgroundColor: '#171719',
    icon: appIcon,
    show: false,
    darkTheme: true,
    webPreferences: {
      preload: path.join(__dirname, './preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.setMenu(null);
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'launcher', 'launcher.html'));

  // closing the launcher stops Ontime, so it asks first
  win.on('close', (event) => {
    if (isQuitting) return;
    event.preventDefault();
    askToQuit();
  });

  // the machine may have changed network since the server started
  win.on('focus', () => {
    if (launcherState.port !== null) updateLauncher({ addresses: getNetworkAddresses(launcherState.port) });
  });

  // the launcher is a single local page, it never opens or navigates elsewhere
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
}

app.disableHardwareAcceleration();
app.whenReady().then(() => {
  nativeTheme.themeSource = 'dark';
  // Set app title in windows
  if (isWindows) {
    app.setAppUserModelId(app.name);
  }

  Menu.setApplicationMenu(getApplicationMenu(askToQuit));
  createWindow();
  tray = new Tray(trayIcon);
  tray.setContextMenu(getTrayMenu(bringToFront, askToQuit));
  startBackend();

  app.on('activate', () => {
    win.show();
  });
});

/**
 * Unregister shortcuts before quitting
 */
app.once('will-quit', () => {
  globalShortcut.unregisterAll();
});

// the page asks for the state once it can show it
ipcMain.on('launcher:ready', () => updateLauncher({}));

ipcMain.on('launcher:open-editor', () => openInBrowser('/editor'));

ipcMain.on('launcher:open-update', () => openUpdateDownload());

// the folder is only created on the first crash, so it may not exist yet
ipcMain.on('launcher:open-crash-logs', async () => {
  try {
    await fs.promises.mkdir(crashLogPath, { recursive: true });
    await shell.openPath(crashLogPath);
  } catch (_error) {
    /** unhandled error */
  }
});

ipcMain.on('launcher:open-link', (_event, name) => {
  if (!Object.hasOwn(launcherLinks, name)) return;
  shell.openExternal(launcherLinks[name]).catch(() => {
    /** unhandled error */
  });
});

// some Linux desktops show no tray, there opening Ontime again brings the launcher back
ipcMain.on('launcher:hide', () => {
  win.hide();
  showNotification('Launcher hidden', 'Ontime is still running, open it from the tray icon', bringToFront);
});

ipcMain.on('launcher:set-port', (_event, port) => {
  if (Number.isInteger(port)) {
    restartServer(port);
  }
});

ipcMain.on('launcher:restart', () => restartServer());

ipcMain.on('launcher:copy-address', (_event, address) => {
  if (launcherState.addresses.includes(address)) clipboard.writeText(address);
});

// the page has already asked the user to confirm
ipcMain.on('launcher:quit', () => appShutdown());
