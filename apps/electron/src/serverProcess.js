/**
 * Runs the Ontime server as a child process and keeps it running
 * Plain node on purpose, no electron imports: a future shell reuses it as is
 * If the app exits without calling stop(), the server sees the IPC channel close and shuts itself down
 */
const { spawn } = require('child_process');

const defaultTiming = {
  /** wait before restarting after an unexpected exit */
  restartDelayMs: 1000,
  /** a server that runs this long counts as stable and resets the quick restart count */
  stableAfterMs: 30_000,
  /** give up after this many quick restarts in a row */
  maxQuickRestarts: 3,
  /** the server forces its own exit after 10 s, we only kill it when that failed too */
  stopGraceMs: 12_000,
};

/**
 * @param {object} options
 * @param {string} options.nodeBin - path to the node binary
 * @param {string} options.entry - path to the server desktop entry
 * @param {NodeJS.ProcessEnv} [options.env]
 * @param {(port: number, message: string) => void} options.onReady - called after every (re)start
 * @param {(message: string, unrecoverable: boolean) => void} options.onError - errors the server escalates
 * @param {() => void} options.onQuit - the user asked to quit in the editor
 * @param {(path: string) => void} options.onShowFolder - the user asked to see a folder in the file manager
 * @param {() => void} options.onRestart - the server exited unexpectedly and is being restarted
 * @param {() => void} options.onGiveUp - the server kept crashing, we stopped restarting it
 * @param {Partial<typeof defaultTiming>} [options.timing]
 */
function createServerProcess({
  nodeBin,
  entry,
  env = process.env,
  onReady,
  onError,
  onQuit,
  onShowFolder,
  onRestart,
  onGiveUp,
  timing,
}) {
  const { restartDelayMs, stableAfterMs, maxQuickRestarts, stopGraceMs } = { ...defaultTiming, ...timing };
  let childEnv = env;

  /** @type {import('child_process').ChildProcess | null} */
  let child = null;
  let isStopping = false;
  /** an unrecoverable error is handled by the app, the exit that follows is not a crash to restart from */
  let hasFailedUnrecoverably = false;
  let quickRestarts = 0;
  /** @type {NodeJS.Timeout | null} */
  let stableTimer = null;
  /** @type {NodeJS.Timeout | null} */
  let restartTimer = null;
  /** @type {Promise<void> | null} */
  let stopPromise = null;

  function start() {
    const thisChild = spawn(nodeBin, [entry], {
      env: { ...childEnv, ONTIME_HOST: 'desktop' },
      stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    });
    child = thisChild;

    thisChild.on('message', (message) => {
      if (message?.type === 'ready') {
        onReady(message.port, message.message);
      } else if (message?.type === 'error') {
        if (message.unrecoverable) {
          hasFailedUnrecoverably = true;
        }
        onError(message.message, message.unrecoverable);
      } else if (message?.type === 'quit') {
        onQuit();
      } else if (message?.type === 'show-folder') {
        onShowFolder(message.path);
      }
    });

    // eg: the node binary is missing, there is nothing to restart
    thisChild.on('error', (error) => {
      if (thisChild.pid !== undefined) return;
      clearTimeout(stableTimer);
      child = null;
      hasFailedUnrecoverably = true;
      onError(`Could not start the Ontime server: ${error.message}`, true);
    });

    stableTimer = setTimeout(() => {
      quickRestarts = 0;
    }, stableAfterMs);

    thisChild.on('exit', () => {
      clearTimeout(stableTimer);
      child = null;

      if (isStopping || hasFailedUnrecoverably) {
        return;
      }

      quickRestarts += 1;
      if (quickRestarts > maxQuickRestarts) {
        onGiveUp();
        return;
      }

      onRestart();
      restartTimer = setTimeout(start, restartDelayMs);
    });
  }

  /**
   * Asks the server to shut down cleanly, kills it if it does not exit in time
   * @param {number} code - exit code for the server
   * @returns {Promise<void>} resolves once the server process is gone
   */
  function stop(code) {
    if (stopPromise) {
      return stopPromise;
    }
    isStopping = true;
    clearTimeout(restartTimer);

    const thisChild = child;
    if (!thisChild) {
      stopPromise = Promise.resolve();
      return stopPromise;
    }

    stopPromise = new Promise((resolve) => {
      const killTimer = setTimeout(() => thisChild.kill('SIGKILL'), stopGraceMs);
      thisChild.once('exit', () => {
        clearTimeout(killTimer);
        resolve();
      });

      if (thisChild.connected) {
        thisChild.send({ type: 'shutdown', code });
      } else {
        thisChild.kill();
      }
    });
    return stopPromise;
  }

  /**
   * Stops the server and starts it again, eg: to apply a new port
   * @param {number} code - exit code for the server
   * @param {NodeJS.ProcessEnv} [envChanges] - variables to set for this and later starts
   */
  async function restart(code, envChanges = {}) {
    await stop(code);
    childEnv = { ...childEnv, ...envChanges };
    isStopping = false;
    stopPromise = null;
    hasFailedUnrecoverably = false;
    quickRestarts = 0;
    start();
  }

  return { start, stop, restart };
}

module.exports = { createServerProcess };
