import {
  type Active,
  DndContext,
  type DragEndEvent,
  type DragMoveEvent,
  DragOverlay,
  type DragStartEvent,
  type Over,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { SupportedEntry, isOntimeEvent } from 'ontime-types';
import { type PropsWithChildren, useCallback, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { isLoadedEntry } from '../../../common/stores/runtime';
import RundownDragPreview from '../rundown-drag-preview/RundownDragPreview';
import { type ListDropData, rundownCollision } from './rundownCollision';
import {
  type DropTarget,
  type Placement,
  type RowDragData,
  getDropProblem,
  getTargetDestination,
} from './rundownDnd.utils';
import { type DndSide, RundownDndContext, type VisibleDropTarget } from './RundownDndContext';
import { useIsAltPressed } from './useIsAltPressed';

// only up and down: on the way to the other side, a narrow list would scroll sideways
// the edges are out of reach when negative, with 0 the speed would be infinite
const AUTO_SCROLL = { threshold: { x: -10, y: 0.2 } };

type Dragged = RowDragData & { index: number };

/**
 * Drag and drop of the entries of the rundown lists inside it
 * Holds the lists by reference, so that dragging does not render them unless their drop target changes
 */
export default function RundownDndArea({ children }: PropsWithChildren) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 10 } }));
  const sidesRef = useRef(new Map<string, DndSide>());
  const isDraggingRef = useRef(false);
  // the group which was open before the drag closed it
  const reopenRef = useRef<RowDragData | null>(null);

  // dnd-kit loses the data of the dragged row when its list scrolls it away, so it is kept
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const [target, setTarget] = useState<DropTarget | null>(null);
  // holding Alt clones the entry instead of moving it, what counts is the key when it is dropped
  const { isAltPressed, isAltPressedRef } = useIsAltPressed(dragged !== null);

  const registerSide = useCallback((side: DndSide) => {
    const sides = sidesRef.current;
    sides.set(side.scopeId, side);
    return () => {
      sides.delete(side.scopeId);
    };
  }, []);

  const getProblem = (dropTarget: DropTarget, isCloning: boolean) => {
    const from = dragged && sidesRef.current.get(dragged.scopeId);
    if (!from) return null;
    const to = sidesRef.current.get(dropTarget.scopeId);
    const isSameRundown = from.rundownId === to?.rundownId;
    return getDropProblem({
      dragged,
      target: dropTarget,
      isSameRundown,
      isTargetCollapsed: dropTarget.kind === 'row' && Boolean(to?.getIsCollapsed(dropTarget.row.rowId)),
      takesLoaded: !isCloning && !isSameRundown && from.isLoaded && isLoadedEntry(dragged.rowId),
    });
  };

  const handleDragStart = ({ active }: DragStartEvent) => {
    const { scopeId, rowId, type, parent, sortable } = active.data.current as RowDragData & {
      sortable: { index: number };
    };
    const row = { scopeId, rowId, type, parent };
    isDraggingRef.current = true;
    setDragged({ ...row, index: sortable.index });

    const side = sidesRef.current.get(scopeId);
    if (side && type === SupportedEntry.Group && !side.getIsCollapsed(rowId)) {
      reopenRef.current = row;
      side.setCollapsed(true, rowId);
    }
  };

  const handleDragMove = ({ active, over }: DragMoveEvent) => {
    const nextTarget = dragged && getTarget(dragged, active, over);
    setTarget((current) => (isSameTarget(current, nextTarget) ? current : nextTarget));
  };

  // hovering a closed group opens it, except for a group, which can only go after a closed one
  const handleDragOver = (event: DragMoveEvent) => {
    handleDragMove(event);
    const row = event.over?.data.current as RowDragData | undefined;
    if (row?.type === SupportedEntry.Group && dragged?.type !== SupportedEntry.Group) {
      sidesRef.current.get(row.scopeId)?.setCollapsed(false, row.rowId);
    }
  };

  const endDrag = () => {
    isDraggingRef.current = false;
    setDragged(null);
    setTarget(null);

    const group = reopenRef.current;
    reopenRef.current = null;
    if (group) sidesRef.current.get(group.scopeId)?.setCollapsed(false, group.rowId);
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    const isCloning = isAltPressedRef.current;
    const dropTarget = dragged && getTarget(dragged, active, over);
    const problem = dropTarget && getProblem(dropTarget, isCloning);
    endDrag();
    if (!dropTarget || dropTarget.kind === 'table' || problem !== null) return;

    const from = sidesRef.current.get(dragged.scopeId);
    const to = sidesRef.current.get(dropTarget.scopeId);
    if (!from || !to) return;

    const { rowId } = dragged;
    const { entryActions } = to;
    const destination = getTargetDestination(dropTarget, to.entries, dragged.type);

    if (isCloning || from.rundownId !== to.rundownId) {
      const anchor = destination && {
        [destination.order === 'insert' ? 'into' : destination.order]: destination.destinationId,
      };
      const send = isCloning ? entryActions.pasteEntries : entryActions.moveEntries;
      void send({ fromRundownId: from.rundownId, ids: [rowId], ...anchor });
      return;
    }

    // an entry cannot move beside itself
    if (!destination || destination.destinationId === rowId) return;
    const isSameList = from.scopeId === to.scopeId;
    const undo = isSameList ? to.previewMove(dragged.index, over?.data.current?.sortable.index) : undefined;
    entryActions.reorderEntry(rowId, destination.destinationId, destination.order).catch(() => undo?.());
  };

  const problem = target && getProblem(target, isAltPressed);
  const visibleTarget = problem === null ? getVisibleTarget(dragged, target, isAltPressed) : null;
  const { scopeId: targetScopeId, rowId: targetRowId, placement } = visibleTarget ?? {};
  const value = useMemo(
    () => ({
      registerSide,
      isDraggingRef,
      dropTarget:
        targetScopeId !== undefined && targetRowId !== undefined && placement !== undefined
          ? { scopeId: targetScopeId, rowId: targetRowId, placement }
          : null,
    }),
    [registerSide, targetScopeId, targetRowId, placement],
  );

  const draggedSide = dragged ? sidesRef.current.get(dragged.scopeId) : undefined;
  const draggedEntry = dragged && draggedSide?.entries[dragged.rowId];

  return (
    <DndContext
      onDragStart={handleDragStart}
      onDragMove={handleDragMove}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={endDrag}
      sensors={sensors}
      collisionDetection={rundownCollision}
      autoScroll={AUTO_SCROLL}
    >
      <RundownDndContext.Provider value={value}>{children}</RundownDndContext.Provider>
      {/* Portal the overlay so it survives virtualization and layout clipping. */}
      {createPortal(
        <DragOverlay dropAnimation={null}>
          {draggedEntry && (
            <RundownDragPreview
              entry={draggedEntry}
              eventIndex={isOntimeEvent(draggedEntry) ? draggedSide?.metadata[draggedEntry.id]?.eventIndex : undefined}
              problem={problem}
              isCloning={isAltPressed}
            />
          )}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  );
}

function getTarget(dragged: Dragged, active: Active, over: Over | null): DropTarget | null {
  const data = over?.data.current;
  if (!over || !data) return null;

  if ('kind' in data) {
    const { scopeId, kind } = data as ListDropData;
    return { scopeId, kind: kind === 'table' ? 'table' : 'empty' };
  }

  const { scopeId, rowId, type, parent } = data as RowDragData;
  const row = { scopeId, rowId, type, parent };
  return { scopeId, kind: 'row', row, placement: getPlacement(dragged, row, data.sortable.index, active, over) };
}

/**
 * In its own list an entry goes past the row it is over, whichever way it came
 * In another list there is no way it came, so the half of the row counts
 */
function getPlacement(dragged: Dragged, row: RowDragData, rowIndex: number, active: Active, over: Over): Placement {
  if (dragged.scopeId === row.scopeId) {
    return dragged.index <= rowIndex ? 'after' : 'before';
  }
  const rect = active.rect.current.translated;
  if (!rect) return 'after';
  return rect.top + rect.height / 2 < over.rect.top + over.rect.height / 2 ? 'before' : 'after';
}

function isSameTarget(a: DropTarget | null, b: DropTarget | null): boolean {
  if (a?.scopeId !== b?.scopeId || a?.kind !== b?.kind) return false;
  if (a?.kind !== 'row' || b?.kind !== 'row') return true;
  return a.row.rowId === b.row.rowId && a.placement === b.placement;
}

function getVisibleTarget(
  dragged: Dragged | null,
  target: DropTarget | null,
  isCloning: boolean,
): VisibleDropTarget | null {
  if (!dragged || !target || target.kind === 'table') return null;
  if (target.kind === 'empty') return { scopeId: target.scopeId, rowId: null, placement: 'after' };

  // only a clone can go beside the entry itself
  const { rowId, scopeId } = target.row;
  if (rowId === dragged.rowId && scopeId === dragged.scopeId && !isCloning) return null;
  return { scopeId, rowId, placement: target.placement };
}
