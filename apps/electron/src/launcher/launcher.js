/**
 * Launcher window logic
 * Talks to the shell only through window.ontimeLauncher, exposed by the preload,
 * so the page does not change when the shell does
 */
const launcher = window.ontimeLauncher;

// the server accepts these ports, see validateServerPort
const minPort = 1024;
const maxPort = 65535;

const elements = {
  version: document.getElementById('version'),
  update: document.getElementById('update'),
  statusDot: document.getElementById('status-dot'),
  statusText: document.getElementById('status-text'),
  banner: document.getElementById('banner'),
  bannerTitle: document.getElementById('banner-title'),
  bannerText: document.getElementById('banner-text'),
  openEditor: document.getElementById('open-editor'),
  restart: document.getElementById('restart'),
  network: document.getElementById('network'),
  address: document.getElementById('address'),
  copyAddress: document.getElementById('copy-address'),
  portForm: document.getElementById('port-form'),
  portInput: document.getElementById('port'),
  applyPort: document.getElementById('apply-port'),
  portHelp: document.getElementById('port-help'),
  hide: document.getElementById('hide'),
  quit: document.getElementById('quit'),
  confirmPort: document.getElementById('confirm-port'),
  confirmPortTitle: document.getElementById('confirm-port-title'),
  confirmPortAction: document.getElementById('confirm-port-action'),
  confirmQuit: document.getElementById('confirm-quit'),
};

const statusText = { starting: 'Starting server', running: 'Server running', failed: 'Server stopped' };
const portHint = 'Changing the port restarts the server.';

/**
 * @type {{
 *   status: 'starting' | 'running' | 'failed',
 *   error: string | null,
 *   port: number | null,
 *   addresses: string[],
 *   version: string,
 *   unavailablePort: number | null,
 *   update: { version: string } | null,
 * }}
 */
let state = {
  status: 'starting',
  error: null,
  port: null,
  addresses: [],
  version: '',
  unavailablePort: null,
  update: null,
};

/**
 * @param {string} value
 * @returns {number | null} the port, or null when the value is not a valid port
 */
function parsePort(value) {
  if (!/^\d+$/.test(value.trim())) return null;
  const port = Number(value);
  return port >= minPort && port <= maxPort ? port : null;
}

function updatePortControls() {
  const value = elements.portInput.value;
  const port = parsePort(value);
  const isInvalid = value.trim() !== '' && port === null;

  elements.portInput.setAttribute('aria-invalid', String(isInvalid));
  elements.portHelp.textContent = isInvalid ? `Use a port between ${minPort} and ${maxPort}.` : portHint;
  elements.portHelp.toggleAttribute('data-error', isInvalid);
  elements.applyPort.disabled = state.status !== 'running' || port === null || port === state.port;
}

function renderBanner() {
  const isFailed = state.status === 'failed';
  const isPortTaken = state.status === 'running' && state.unavailablePort !== null;
  elements.banner.hidden = !isFailed && !isPortTaken;
  elements.banner.toggleAttribute('data-error', isFailed);
  if (isFailed) {
    elements.bannerTitle.textContent = 'Ontime is not running';
    elements.bannerText.textContent = state.error;
  } else if (isPortTaken) {
    elements.bannerTitle.textContent = `Port ${state.unavailablePort} is unavailable`;
    elements.bannerText.textContent =
      `Ontime could not open port ${state.unavailablePort} and now uses port ${state.port}. ` +
      `Devices set up with port ${state.unavailablePort} cannot connect.`;
  }
}

/** keeps the address the user picked while it is still there */
function renderAddresses() {
  const selected = elements.address.value;
  elements.network.hidden = state.addresses.length === 0;
  elements.address.replaceChildren(...state.addresses.map((address) => new Option(new URL(address).host, address)));
  if (state.addresses.includes(selected)) elements.address.value = selected;
}

function render() {
  const isRunning = state.status === 'running';
  elements.version.textContent = state.version;
  elements.update.hidden = state.update === null;
  if (state.update) {
    const label = `Ontime ${state.update.version} is available, download it`;
    elements.update.setAttribute('aria-label', label);
    elements.update.title = label;
  }
  elements.statusDot.dataset.status = state.status;
  elements.statusText.textContent = statusText[state.status];
  elements.openEditor.disabled = !isRunning;
  elements.openEditor.hidden = state.status === 'failed';
  elements.restart.hidden = state.status !== 'failed';
  renderBanner();
  renderAddresses();

  // follow the running port unless the user is typing a new one
  if (state.port !== null && document.activeElement !== elements.portInput) {
    elements.portInput.value = String(state.port);
  }
  updatePortControls();
}

launcher.onState((nextState) => {
  state = nextState;
  render();
});

launcher.onConfirmQuit(() => {
  if (!elements.confirmQuit.open) elements.confirmQuit.showModal();
});

elements.openEditor.addEventListener('click', () => launcher.openEditor());

elements.restart.addEventListener('click', () => launcher.restart());

elements.copyAddress.addEventListener('click', () => {
  launcher.copyAddress(elements.address.value);
  elements.copyAddress.textContent = 'Copied';
  setTimeout(() => (elements.copyAddress.textContent = 'Copy'), 1500);
});

elements.update.addEventListener('click', () => launcher.openUpdate());

elements.portInput.addEventListener('input', updatePortControls);

elements.portForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const port = parsePort(elements.portInput.value);
  if (port === null || elements.applyPort.disabled) return;

  elements.confirmPortTitle.textContent = `Change port to ${port}?`;
  elements.confirmPortAction.textContent = `Restart on ${port}`;
  elements.confirmPort.returnValue = '';
  elements.confirmPort.showModal();
});

elements.confirmPort.addEventListener('close', () => {
  if (elements.confirmPort.returnValue !== 'confirm') return;
  const port = parsePort(elements.portInput.value);
  if (port !== null) {
    elements.portInput.blur();
    launcher.setPort(port);
  }
});

elements.hide.addEventListener('click', () => launcher.hide());

document.getElementById('crash-logs').addEventListener('click', () => launcher.openCrashLogs());

for (const link of document.querySelectorAll('[data-link]')) {
  link.addEventListener('click', () => launcher.openLink(link.dataset.link));
}

elements.quit.addEventListener('click', () => {
  elements.confirmQuit.returnValue = '';
  elements.confirmQuit.showModal();
});

elements.confirmQuit.addEventListener('close', () => {
  if (elements.confirmQuit.returnValue === 'confirm') launcher.quit();
});

render();
