import { isPlaybackActive } from 'ontime-utils';

import { importProject } from '../api/projects';
import { getPlayback } from '../api/runtime';
import { useDialogStore } from '../stores/dialogStore';
import { uploadProject } from './uploadProject';
import { validateExportedProject } from './uploadUtils';

interface OpenedFile {
  name: string;
  data: Uint8Array<ArrayBuffer>;
}

/**
 * Imports the project files which the user opens with the desktop app
 * We ask electron for them, so a file opened before the client loads, or before a login, waits for us
 */
export function importOpenedProjects() {
  if (window.process?.type !== 'renderer') return;

  let isImporting = false;

  const importWaiting = async () => {
    // each import loads its project, so they go one after the other
    if (isImporting) return;
    isImporting = true;
    try {
      let file = await takeFile();
      while (file) {
        await importFile(file);
        file = await takeFile();
      }
    } finally {
      // if electron fails to answer, files opened later must still import
      isImporting = false;
    }
  };

  window.ipcRenderer.on('project-file-waiting', importWaiting);
  importWaiting();
}

function takeFile() {
  return window.ipcRenderer.invoke<OpenedFile | null>('take-project-file');
}

function importFile({ name, data }: OpenedFile) {
  return uploadProject(new File([data], name), validateExportedProject, importWhenConfirmed, (reason) =>
    window.ipcRenderer.invoke('project-import-failed', name, reason),
  );
}

async function importWhenConfirmed(file: File) {
  // loading the imported project stops playback
  // we ask the server, the runtime store may not have its first data yet
  if (isPlaybackActive(await getPlayback())) {
    const isConfirmed = await window.ipcRenderer.invoke<boolean>('confirm-project-import', file.name);
    if (!isConfirmed) return;
  }

  await importProject(file);
  // the user has chosen a project, so the welcome dialog only stays for what it will not tell them again:
  // that the last project failed to load, or that their v4 projects are still around
  const { projectStartup, hasLegacyProjects, clearDialog } = useDialogStore.getState();
  if (projectStartup?.reason !== 'recovered' && !hasLegacyProjects) clearDialog();
}
