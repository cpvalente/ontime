import { ConflictError } from '../../middleware/errors.js';

/** What the process running the server can do on its machine */
type HostActions = {
  shutdown: () => void;
  /** only the desktop app can open a folder in the file manager */
  showFolder?: (path: string) => void;
};

/** The server does not run in the desktop app */
class HostActionUnavailable extends ConflictError {
  constructor() {
    super('Only available in the Ontime desktop app');
  }
}

let actions: Partial<HostActions> = {};

/** Called by the process entry, which owns the process */
export function setHostActions(hostActions: HostActions) {
  actions = hostActions;
}

export function requestShutdown() {
  actions.shutdown?.();
}

export function canShowFolders(): boolean {
  return actions.showFolder !== undefined;
}

export function showFolder(path: string) {
  if (!actions.showFolder) throw new HostActionUnavailable();
  actions.showFolder(path);
}
