import { useDroppable } from '@dnd-kit/core';
import type { EntryId, Rundown } from 'ontime-types';
import { reorderArray } from 'ontime-utils';
import { type Dispatch, type SetStateAction, useCallback, useEffect } from 'react';

import { useRundownScope } from '../../../common/context/RundownScopeContext';
import type { EntryActions } from '../../../common/hooks/useEntryAction';
import type { RundownMetadataObject } from '../../../common/utils/rundownMetadata';
import type { ListDropData } from './rundownCollision';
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

/** Takes part in the drag and drop of the area this list is in, see RundownDndArea */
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
  const { setNodeRef } = useDroppable({
    id: `list-${scopeId}`,
    data: { scopeId, kind: 'list' } satisfies ListDropData,
  });

  const previewMove = useCallback(
    (fromIndex: number, toIndex: number) => {
      setSortableData((current) => reorderArray(current, fromIndex, toIndex));
      return () => setSortableData(sortableData);
    },
    [setSortableData, sortableData],
  );

  // the area reads the rundown of either side when an entry is dropped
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
    setListRef: setNodeRef,
    isDraggingRef,
    dropTarget: dropTarget?.scopeId === scopeId ? dropTarget : null,
  };
}

/** The table takes no entries, but knows that they are over it and not over the list beside it */
export function useTableDrop(isTable: boolean) {
  const { scopeId } = useRundownScope();
  const { setNodeRef } = useDroppable({
    id: `table-${scopeId}`,
    data: { scopeId, kind: 'table' } satisfies ListDropData,
    disabled: !isTable,
  });
  return setNodeRef;
}
