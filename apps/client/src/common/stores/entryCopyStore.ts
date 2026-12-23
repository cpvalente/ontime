import { EntryId, MaybeString } from 'ontime-types';
import { useCallback } from 'react';
import { create } from 'zustand';

import { useRundownScope } from '../context/RundownScopeContext';

type EntryCopyStore = {
  entryCopyIds: EntryId[];
  entryCopyRundownId: MaybeString;
  entryCopyMode: 'copy' | 'cut';
  setEntryCopyIds: (entryIds: EntryId[], rundownId: MaybeString, mode?: 'copy' | 'cut') => void;
};

/**
 * One clipboard for every rundown surface.
 * The source rundown is kept: entries paste into any rundown, a cut only moves within its own.
 */
export const useEntryCopy = create<EntryCopyStore>()((set) => ({
  entryCopyIds: [],
  entryCopyRundownId: null,
  entryCopyMode: 'copy',
  setEntryCopyIds: (entryCopyIds: EntryId[], entryCopyRundownId: MaybeString, mode: 'copy' | 'cut' = 'copy') =>
    set({ entryCopyIds, entryCopyRundownId, entryCopyMode: mode }),
}));

/** Whether an entry of the enclosing rundown scope is on the clipboard */
export function useIsEntryCopyTarget(entryId: string) {
  const { rundownId } = useRundownScope();
  // ids can repeat across rundowns, eg: in a duplicated rundown
  return useEntryCopy((state) => state.entryCopyRundownId === rundownId && state.entryCopyIds.includes(entryId));
}

/** Puts entries of the enclosing rundown scope on the clipboard, none clears it */
export function useSetEntryCopy() {
  const { rundownId } = useRundownScope();
  const setEntryCopyIds = useEntryCopy((state) => state.setEntryCopyIds);
  return useCallback(
    (entryIds: EntryId[], mode?: 'copy' | 'cut') => setEntryCopyIds(entryIds, rundownId, mode),
    [setEntryCopyIds, rundownId],
  );
}
