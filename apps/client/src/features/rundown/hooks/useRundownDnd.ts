import {
  type Active,
  type Data,
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
  type Over,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { type EntryId, type Rundown, SupportedEntry } from 'ontime-types';
import { reorderArray } from 'ontime-utils';
import { Dispatch, SetStateAction, useCallback, useMemo, useRef, useState } from 'react';

import type { EntryActions } from '../../../common/hooks/useEntryAction';
import { canDrop, getDropDestination } from '../rundown.utils';
import { useIsAltPressed } from './useIsAltPressed';

type Placement = 'before' | 'after';

interface DropTarget {
  id: EntryId;
  placement: Placement;
}

function getPlacement(fromIndex: number, toIndex: number): Placement {
  return fromIndex < toIndex ? 'after' : 'before';
}

interface UseRundownDndOptions {
  rundownId: string;
  entries: Rundown['entries'];
  sortableData: EntryId[];
  setSortableData: Dispatch<SetStateAction<EntryId[]>>;
  getIsCollapsed: (groupId: EntryId) => boolean;
  handleCollapseGroup: (collapsed: boolean, groupId: EntryId | undefined) => void;
  entryActions: EntryActions;
}

export function useRundownDnd({
  rundownId,
  entries,
  sortableData,
  setSortableData,
  getIsCollapsed,
  handleCollapseGroup,
  entryActions,
}: UseRundownDndOptions) {
  const { reorderEntry, pasteEntries } = entryActions;
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 10 } }));
  const isDraggingRef = useRef(false);

  // dnd-kit clears active data when its virtualized source unmounts.
  const activeDataRef = useRef<Data | null>(null);
  const [activeId, setActiveId] = useState<EntryId | null>(null);
  const [isValidDrop, setIsValidDrop] = useState(true);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  // holding Alt clones the entry instead of moving it, what counts is the key when it is dropped
  const { isAltPressed, isAltPressedRef } = useIsAltPressed(activeId !== null);

  // Restore the source group's original expanded state after the drag.
  const forceCollapsedGroupRef = useRef<EntryId | null>(null);

  const getActiveData = useCallback((active: Active): Data | null => {
    return active.data.current?.sortable ? active.data.current : activeDataRef.current;
  }, []);

  const canDropOver = useCallback(
    (active: Active, activeData: Data | null, over: Over | null): boolean => {
      if (!activeData?.sortable || !over?.data.current) {
        return true;
      }

      if (activeData.type !== SupportedEntry.Group) {
        return true;
      }

      // a group cannot be dropped inside itself
      if (over.data.current.parent === active.id || over.id === `end-${active.id}`) {
        return false;
      }

      const placement = getPlacement(activeData.sortable.index, over.data.current.sortable.index);
      return canDrop(over.data.current.type, over.data.current.parent, placement, getIsCollapsed(over.id as EntryId));
    },
    [getIsCollapsed],
  );

  const endDrag = useCallback(() => {
    isDraggingRef.current = false;
    activeDataRef.current = null;
    setActiveId(null);
    setIsValidDrop(true);
    setDropTarget(null);

    const forceCollapsedGroup = forceCollapsedGroupRef.current;
    forceCollapsedGroupRef.current = null;
    if (forceCollapsedGroup) {
      handleCollapseGroup(false, forceCollapsedGroup);
    }
  }, [handleCollapseGroup]);

  const handleOnDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      const activeData = getActiveData(active);
      const isCloning = isAltPressedRef.current;
      endDrag();

      // an entry cannot move beside itself, but its clone goes there
      if (!over?.id || (active.id === over.id && !isCloning)) {
        return;
      }

      if (!activeData?.sortable || !over.data.current) {
        return;
      }

      const fromIndex: number = activeData.sortable.index;
      const toIndex: number = over.data.current.sortable.index;
      const placement = active.id === over.id ? 'after' : getPlacement(fromIndex, toIndex);

      // prevent dropping a group inside another
      if (!canDropOver(active, activeData, over)) {
        return;
      }

      const { destinationId, order } = getDropDestination(
        over.id as EntryId,
        placement,
        entries,
        activeData.type === SupportedEntry.Group,
      );

      if (isCloning) {
        const anchor = order === 'insert' ? 'into' : order;
        void pasteEntries({ fromRundownId: rundownId, ids: [active.id as EntryId], [anchor]: destinationId });
        return;
      }

      const previousSortableData = [...sortableData];
      setSortableData((currentSortableData) => {
        return reorderArray(currentSortableData, fromIndex, toIndex);
      });
      // Restore the previous list order if the mutation fails.
      reorderEntry(active.id as EntryId, destinationId, order).catch((_) => {
        setSortableData(previousSortableData);
      });
    },
    [
      rundownId,
      entries,
      sortableData,
      setSortableData,
      reorderEntry,
      pasteEntries,
      getActiveData,
      canDropOver,
      endDrag,
      isAltPressedRef,
    ],
  );

  const handleOnDragStart = useCallback(
    (event: DragStartEvent) => {
      isDraggingRef.current = true;
      activeDataRef.current = event.active.data.current ?? null;
      setActiveId(event.active.id as EntryId);
      setIsValidDrop(true);

      if (event.active.data.current?.type === SupportedEntry.Group) {
        const groupId = event.active.id as EntryId;
        forceCollapsedGroupRef.current = getIsCollapsed(groupId) ? null : groupId;
        handleCollapseGroup(true, groupId);
      }
    },
    [handleCollapseGroup, getIsCollapsed],
  );

  const handleOnDragOver = useCallback(
    (event: DragOverEvent) => {
      const { active, over } = event;
      const activeData = getActiveData(active);
      const isValid = canDropOver(active, activeData, over);

      setIsValidDrop(isValid);
      const nextDropTarget =
        isValid && activeData?.sortable && over?.data.current
          ? {
              id: over.id as EntryId,
              placement:
                over.id === active.id
                  ? 'after'
                  : getPlacement(activeData.sortable.index, over.data.current.sortable.index),
            }
          : null;
      setDropTarget((currentDropTarget) =>
        currentDropTarget?.id === nextDropTarget?.id && currentDropTarget?.placement === nextDropTarget?.placement
          ? currentDropTarget
          : nextDropTarget,
      );

      // Expanding a group makes an otherwise valid drop after it invalid.
      if (activeData?.type === SupportedEntry.Group) {
        return;
      }
      if (over?.data.current?.type !== SupportedEntry.Group) {
        return;
      }

      handleCollapseGroup(false, over.id as EntryId);
    },
    [handleCollapseGroup, getActiveData, canDropOver],
  );

  return useMemo(
    () => ({
      sensors,
      isDraggingRef,
      activeId,
      isValidDrop,
      isCloning: isAltPressed,
      // only a clone can go beside the entry itself
      dropTarget: dropTarget?.id === activeId && !isAltPressed ? null : dropTarget,
      handleOnDragEnd,
      handleOnDragStart,
      handleOnDragCancel: endDrag,
      handleOnDragOver,
    }),
    [
      sensors,
      activeId,
      isValidDrop,
      isAltPressed,
      dropTarget,
      handleOnDragEnd,
      handleOnDragStart,
      endDrag,
      handleOnDragOver,
    ],
  );
}
