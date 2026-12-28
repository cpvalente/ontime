import { useQueryClient } from '@tanstack/react-query';
import { MaybeString, Rundown } from 'ontime-types';
import {
  PropsWithChildren,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

import { getRundownCacheKey } from '../api/constants';
import { useProjectRundowns } from '../hooks-query/useProjectRundowns';
import { useRundownById } from '../hooks-query/useRundownById';
import { useEntryActions } from '../hooks/useEntryAction';
import { selectKeyboardScopeId, useActiveRundownScopeStore } from '../stores/activeRundownScopeStore';
import { createEventSelectionStore, type EventSelectionStoreApi } from '../stores/eventSelectionStore';
import { EntryActionsProvider } from './EntryActionsContext';

export type RundownScopeValue = {
  /** identifies this scope, two scopes may target the same rundown */
  scopeId: string;
  /** the rundown this subtree operates on */
  rundownId: string;
  /** whether this scope targets the rundown the runtime is playing */
  isLoaded: boolean;
  /** false for a rundown chosen beside the loaded one, eg: the split side */
  followsLoaded: boolean;
  /** selection and cursor, scoped to this rundown */
  selectionStore: EventSelectionStoreApi;
};

const RundownScopeContext = createContext<RundownScopeValue | null>(null);

interface RundownScopeProviderProps extends PropsWithChildren {
  /** rundown to operate on, null follows the loaded rundown */
  rundownId: MaybeString;
}

/**
 * Declares which rundown an editing surface works on.
 *
 * Data, selection and entry actions all resolve their rundown from here,
 * so components never need to know which rundown they operate on,
 * and data and actions cannot disagree.
 */
export function RundownScopeProvider({ children, rundownId }: RundownScopeProviderProps) {
  const queryClient = useQueryClient();
  const scopeId = useId();
  const {
    data: { loaded },
  } = useProjectRundowns();

  const targetId = rundownId ?? loaded;
  const followsLoaded = rundownId === null;

  // the store reads the rundown lazily, the ref keeps it pointing at the current target
  const targetIdRef = useRef(targetId);

  const [selectionStore] = useState(() =>
    createEventSelectionStore(() => queryClient.getQueryData<Rundown>(getRundownCacheKey(targetIdRef.current))),
  );

  // a selection refers to entries of a single rundown, it cannot survive a change of target
  useEffect(() => {
    targetIdRef.current = targetId;
    selectionStore.getState().clearSelectedEvents();
  }, [selectionStore, targetId]);

  // the scope is on screen, it may own the keyboard
  useEffect(() => {
    const { register, unregister } = useActiveRundownScopeStore.getState();
    register(scopeId, followsLoaded);
    return () => unregister(scopeId);
  }, [scopeId, followsLoaded]);

  // the rundown can be replaced under the same id, eg: loading a project from the settings
  const { data: rundown } = useRundownById(targetId);
  useEffect(() => {
    // the placeholder has no entries yet, it is not a replacement
    if (rundown.revision === -1) return;
    const { cursor, selectedEvents, unselect, clearSelectedEvents } = selectionStore.getState();
    const isMissing = (id: string) => !(id in rundown.entries);
    const selection = cursor ? [...selectedEvents, cursor] : [...selectedEvents];
    const missing = selection.filter(isMissing);
    if (missing.length === 0) return;
    // a selection of the previous rundown is dropped, entries deleted from this one are unselected
    if (missing.length === selection.length) {
      clearSelectedEvents();
    } else {
      missing.forEach(unselect);
    }
  }, [rundown, selectionStore]);

  const value = useMemo(
    (): RundownScopeValue => ({
      scopeId,
      rundownId: targetId,
      // an unresolved target is not the loaded rundown, it is not yet any rundown
      isLoaded: Boolean(loaded) && targetId === loaded,
      followsLoaded,
      selectionStore,
    }),
    [scopeId, targetId, loaded, followsLoaded, selectionStore],
  );

  const actions = useEntryActions(targetId);

  return (
    <RundownScopeContext.Provider value={value}>
      <EntryActionsProvider actions={actions} isLoaded={value.isLoaded} loadedRundownId={loaded}>
        {children}
      </EntryActionsProvider>
    </RundownScopeContext.Provider>
  );
}

export function useRundownScope(): RundownScopeValue {
  const context = useContext(RundownScopeContext);

  if (!context) {
    throw new Error('useRundownScope must be used within a RundownScopeProvider');
  }

  return context;
}

/** Whether this scope owns the keyboard: the scope the user last worked in, otherwise the first on screen */
export function useIsActiveRundownScope(): boolean {
  const { scopeId } = useRundownScope();
  return useActiveRundownScopeStore((state) => selectKeyboardScopeId(state) === scopeId);
}

/** Whether this scope owns the keyboard, read when called: for effects which move focus, without a subscription per row */
export function useReadIsActiveRundownScope(): () => boolean {
  const { scopeId } = useRundownScope();
  return useCallback(() => selectKeyboardScopeId(useActiveRundownScopeStore.getState()) === scopeId, [scopeId]);
}

/** Props for an element of this scope: clicking or tabbing into it gives this scope the keyboard */
export function useActivateRundownScopeProps() {
  const { scopeId } = useRundownScope();
  const activate = useActiveRundownScopeStore((state) => state.activate);
  const activateScope = useCallback(() => activate(scopeId), [activate, scopeId]);
  return { onPointerDownCapture: activateScope, onFocusCapture: activateScope };
}
