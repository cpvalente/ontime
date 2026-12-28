import type { EntryId, Rundown } from 'ontime-types';
import { reorderArray } from 'ontime-utils';
import { type Dispatch, type SetStateAction, useCallback, useEffect } from 'react';

import { useRundownScope } from '../../../common/context/RundownScopeContext';
import type { EntryActions } from '../../../common/hooks/useEntryAction';
import type { RundownMetadataObject } from '../../../common/utils/rundownMetadata';
import { getTargetScopeId } from './rundownDnd.utils';
import { useRundownDndContext } from './RundownDndContext';

interface UseRundownDndOptions {
  entries: Rundown['entries'];
  metadata: RundownMetadataObject;
  sortableData: EntryId[];
  setSortableData: Dispatch<SetStateAction<EntryId[]>>;
  getIsCollapsed: (groupId: EntryId) => boolean;
  handleCollapseGroup: (collapsed: boolean, groupId: EntryId | undefined) => void;
  entryActions: EntryActions;
}

export function useRundownDnd({
  entries,
  metadata,
  sortableData,
  setSortableData,
  getIsCollapsed,
  handleCollapseGroup,
  entryActions,
}: UseRundownDndOptions) {
  const { scopeId, rundownId, isLoaded } = useRundownScope();
  const { registerSide, dropTarget, isDraggingRef } = useRundownDndContext();

  const previewMove = useCallback(
    (fromIndex: number, toIndex: number) => {
      setSortableData((current) => reorderArray(current, fromIndex, toIndex));
      return () => setSortableData(sortableData);
    },
    [setSortableData, sortableData],
  );

  // register the list with the area, which reads both sides during a drag
  useEffect(
    () =>
      registerSide({
        scopeId,
        rundownId,
        isLoaded,
        entries,
        metadata,
        entryActions,
        getIsCollapsed,
        setCollapsed: handleCollapseGroup,
        previewMove,
      }),
    [
      registerSide,
      scopeId,
      rundownId,
      isLoaded,
      entries,
      metadata,
      entryActions,
      getIsCollapsed,
      handleCollapseGroup,
      previewMove,
    ],
  );

  return {
    isDraggingRef,
    dropTarget: dropTarget && getTargetScopeId(dropTarget) === scopeId ? dropTarget : null,
  };
}
