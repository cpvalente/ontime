import { initAssets, setHostActions, shutdown, startIntegrations, startServer } from './app.js';
import { consoleError } from './utils/console.js';
import { is } from './utils/is.js';

/**
 * Process entry for the desktop app, which runs the server as a child process
 * The parent talks to us over the node IPC channel
 */

/** messages the server sends to the desktop app */
export type DesktopServerMessage =
  | { type: 'ready'; port: number; message: string }
  | { type: 'error'; message: string; unrecoverable: boolean }
  | { type: 'quit' }
  | { type: 'show-folder'; path: string };

/** messages the desktop app sends to the server */
type DesktopParentMessage = { type: 'shutdown'; code: number };

function sendToParent(message: DesktopServerMessage) {
  if (process.send && process.connected) {
    process.send(message);
  }
}

function escalateError(message: string, unrecoverable: boolean) {
  sendToParent({ type: 'error', message, unrecoverable });
}

function isShutdownRequest(message: unknown): message is DesktopParentMessage {
  return (
    is.object(message) &&
    is.objectWithKeys(message, ['type', 'code']) &&
    message.type === 'shutdown' &&
    is.number(message.code)
  );
}

setHostActions({
  // the app stops the server as it quits, if only the server stopped the app would restart it
  shutdown: () => sendToParent({ type: 'quit' }),
  showFolder: (path) => sendToParent({ type: 'show-folder', path }),
});

process.on('message', (message) => {
  if (isShutdownRequest(message)) {
    shutdown(message.code);
  }
});

// the desktop app is gone, eg: it crashed, we must not keep holding the port
process.on('disconnect', () => shutdown(0));

async function startOntime() {
  try {
    await initAssets(escalateError);
    const { message, serverPort } = await startServer();
    await startIntegrations();
    sendToParent({ type: 'ready', port: serverPort, message });
  } catch (error) {
    const message = `Ontime failed to start: ${String(error)}`;
    consoleError(message);
    escalateError(message, true);
    await shutdown(1);
  }
}

startOntime();
