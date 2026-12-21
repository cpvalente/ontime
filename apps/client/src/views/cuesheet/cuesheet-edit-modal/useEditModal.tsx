import { EntryId } from 'ontime-types';
import { create } from 'zustand';

interface SelectedEntryState {
  selectedEntryId: EntryId | null;
  /** the rundown the entry belongs to, the modal must not edit any other */
  selectedRundownId: string | null;
  /** the scope which asked, two scopes on screen may show the same rundown */
  selectedScopeId: string | null;
  setEditableEntry: (entryId: EntryId, rundownId: string, scopeId: string) => void;
  clearSelection: () => void;
}

export const useEditModal = create<SelectedEntryState>((set) => ({
  selectedEntryId: null,
  selectedRundownId: null,
  selectedScopeId: null,
  setEditableEntry: (entryId, rundownId, scopeId) =>
    set({ selectedEntryId: entryId, selectedRundownId: rundownId, selectedScopeId: scopeId }),
  clearSelection: () => set({ selectedEntryId: null, selectedRundownId: null, selectedScopeId: null }),
}));
