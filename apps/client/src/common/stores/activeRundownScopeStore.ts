import { create } from 'zustand';

type ActiveRundownScopeStore = {
  /** scopes on screen, the ones which follow the loaded rundown first */
  scopeIds: string[];
  /** the scope the user last worked in, if it is still on screen */
  activeScopeId: string | null;
  register: (scopeId: string, followsLoaded: boolean) => void;
  unregister: (scopeId: string) => void;
  activate: (scopeId: string) => void;
};

export const useActiveRundownScopeStore = create<ActiveRundownScopeStore>((set) => ({
  scopeIds: [],
  activeScopeId: null,
  // a scope nested in another mounts before it, so the mount order cannot tell which owns the keyboard at first
  register: (scopeId, followsLoaded) =>
    set((state) => ({ scopeIds: followsLoaded ? [scopeId, ...state.scopeIds] : [...state.scopeIds, scopeId] })),
  unregister: (scopeId) =>
    set((state) => ({
      scopeIds: state.scopeIds.filter((id) => id !== scopeId),
      activeScopeId: state.activeScopeId === scopeId ? null : state.activeScopeId,
    })),
  activate: (scopeId) => set((state) => (state.activeScopeId === scopeId ? state : { activeScopeId: scopeId })),
}));

/** The scope which owns the keyboard: the one the user last worked in, otherwise the first on screen */
export function selectKeyboardScopeId(state: ActiveRundownScopeStore): string | null {
  return state.activeScopeId ?? state.scopeIds[0] ?? null;
}
