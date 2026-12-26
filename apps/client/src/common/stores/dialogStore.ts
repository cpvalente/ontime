import { MaybeString, ProjectFromJson, ProjectStartup } from 'ontime-types';
import { create } from 'zustand';

interface DialogStore {
  showDialog: MaybeString;
  /** why the server loaded its project, only known when the server opened the dialog */
  projectStartup: ProjectStartup | null;
  /** v4 left projects behind, only told to a write client on a start while the store holds at most one project */
  hasLegacyProjects: boolean;
  /** a project started from a JSON file which did not bring everything, kept here since the dialog it came from closes */
  incompleteProject: ProjectFromJson | null;
  setIncompleteProject: (project: ProjectFromJson | null) => void;
  setDialog: (name: string, projectStartup?: ProjectStartup, hasLegacyProjects?: boolean) => void;
  clearDialog: () => void;
}

/**
 * Used to allow the server to show a dialog in the client
 */
export const useDialogStore = create<DialogStore>((set) => ({
  showDialog: null,
  projectStartup: null,
  hasLegacyProjects: false,
  incompleteProject: null,
  setIncompleteProject: (incompleteProject) => set({ incompleteProject }),
  clearDialog: () => set({ showDialog: null, projectStartup: null, hasLegacyProjects: false }),
  setDialog: (name, projectStartup, hasLegacyProjects) =>
    set({ showDialog: name, projectStartup: projectStartup ?? null, hasLegacyProjects: hasLegacyProjects ?? false }),
}));

/**
 * Allows setting a dialog to show (outside react)
 */
export function addDialog(name: string, projectStartup?: ProjectStartup, hasLegacyProjects?: boolean): void {
  useDialogStore.getState().setDialog(name, projectStartup, hasLegacyProjects);
}
