/** Browsers and loaders have no error type for this, only their own messages */
const loadErrorMessages = [
  'Failed to fetch dynamically imported module', // Chromium
  'error loading dynamically imported module', // Firefox
  'Importing a module script failed', // Safari
  'systemjs/blob/main/docs/errors.md#3)', // legacy build
  'Unable to preload CSS', // Vite
  'Could not load the styles', // loadableView
];

/** Whether the code or styles of a view failed to load, as opposed to an error in running it */
export function isLoadError(error: unknown): boolean {
  return error instanceof Error && loadErrorMessages.some((message) => error.message.includes(message));
}

/**
 * Requests the code and styles of the page again, rejects if the server cannot be reached.
 * WebKit remembers a script which failed to load, even across reloads, until something else requests the file
 */
async function refetchFiles() {
  const links = document.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"], link[rel="stylesheet"]');
  await Promise.all(Array.from(links, (link) => fetch(link.href)));
}

function reload() {
  if (window.process?.type === 'renderer') {
    window.ipcRenderer.send('reload');
  } else {
    window.location.reload();
  }
}

/** Reloads because the user asked to, whether or not the server can be reached */
export function reloadInterface() {
  refetchFiles().then(reload, reload);
}

/** Reloads only if the server can be reached: offline, we would be replaced by the error page of the browser */
export function recoverInterface() {
  refetchFiles().then(reload, () => undefined);
}

/** Opens an email with the details, for the user to send */
export function sendReport(content: string) {
  window.location.href = `mailto:mail@getontime.no?subject=Error%20Report&body=${encodeURIComponent(content)}`;
}
