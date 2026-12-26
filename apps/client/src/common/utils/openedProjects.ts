import { useDialogStore } from '../stores/dialogStore';

/**
 * Closes the welcome dialog when the desktop app has imported a project file which the user opened
 * It stays for what it will not tell again: that the last project failed to load, or that v4 projects are still around
 */
export function closeWelcomeOnOpenedProject() {
  if (window.process?.type !== 'renderer') return;

  window.ipcRenderer.on('project-opened', () => {
    const { projectStartup, hasLegacyProjects, clearDialog } = useDialogStore.getState();
    if (projectStartup?.reason !== 'recovered' && !hasLegacyProjects) clearDialog();
  });
}
