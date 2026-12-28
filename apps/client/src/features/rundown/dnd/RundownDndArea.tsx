import {
  type Active,
  DndContext,
  type DragEndEvent,
  type DragMoveEvent,
  DragOverlay,
  type DragStartEvent,
  type Modifier,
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
import { rundownCollision } from './rundownCollision';
import {
  type DragData,
  type DropTarget,
  type Placement,
  type RowDragData,
  type SideDragData,
  getDropDestination,
  getDropProblem,
  getTargetScopeId,
} from './rundownDnd.utils';
import { type DndSide, RundownDndContext } from './RundownDndContext';
import { useIsAltPressed } from './useIsAltPressed';

// only up and down: on the way to the other side, a narrow list would scroll sideways
// the edges are out of reach when negative, with 0 the speed would be infinite
const AUTO_SCROLL = { threshold: { x: -10, y: 0.2 } };

// rows are as wide as their list and are taken by either end, the preview is not and has to stay at the pointer
const atPointer: Modifier = ({ activatorEvent, draggingNodeRect, transform }) => {
  if (!(activatorEvent instanceof MouseEvent) || !draggingNodeRect) return transform;
  return { ...transform, x: transform.x + activatorEvent.clientX - draggingNodeRect.left - 16 };
};
const OVERLAY_MODIFIERS = [atPointer];

type SortableRow = RowDragData & { sortable: { index: number } };
type Dragged = RowDragData & { index: number };

/**
 * Drag and drop of the entries of the rundown lists inside it
 * The lists register themselves, and are only read during a drag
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
  // Alt clones, what counts is the key when the entry is dropped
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
    const to = sidesRef.current.get(getTargetScopeId(dropTarget) ?? '');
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
    const { sortable, ...row } = active.data.current as SortableRow;
    const { scopeId, rowId, type } = row;
    isDraggingRef.current = true;
    setDragged({ ...row, index: sortable.index });

    const side = sidesRef.current.get(scopeId);
    if (side && type === SupportedEntry.Group && !side.getIsCollapsed(rowId)) {
      reopenRef.current = row;
      side.setCollapsed(true, rowId);
    }
  };

  const handleDragMove = ({ active, over }: DragMoveEvent) => {
    if (!dragged) return;
    const nextTarget = getTarget(dragged, active, over);
    setTarget((current) => (isSameTarget(current, nextTarget) ? current : nextTarget));
  };

  // hovering a closed group opens it, except for a group, which can only go after a closed one
  const handleDragOver = (event: DragMoveEvent) => {
    handleDragMove(event);
    const row = event.over?.data.current as DragData | undefined;
    if (row?.kind === 'row' && row.type === SupportedEntry.Group && dragged?.type !== SupportedEntry.Group) {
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
    if (!dropTarget || problem !== null) return;

    const from = sidesRef.current.get(dragged.scopeId);
    const to = sidesRef.current.get(getTargetScopeId(dropTarget) ?? '');
    if (!from || !to) return;

    const { rowId, type } = dragged;
    const { entryActions } = to;
    const destination =
      dropTarget.kind === 'row' &&
      getDropDestination(dropTarget.row.rowId, dropTarget.placement, to.entries, type === SupportedEntry.Group);

    if (isCloning || from.rundownId !== to.rundownId) {
      const anchor = destination && {
        [destination.order === 'insert' ? 'into' : destination.order]: destination.destinationId,
      };
      const send = isCloning ? entryActions.pasteEntries : entryActions.moveEntries;
      void send({ fromRundownId: from.rundownId, ids: [rowId], ...anchor });
      return;
    }

    if (!destination || destination.destinationId === rowId) return;
    const isSameList = from.scopeId === to.scopeId;
    const undo = isSameList ? to.previewMove(getIndex(active, dragged), over?.data.current?.sortable.index) : undefined;
    entryActions.reorderEntry(rowId, destination.destinationId, destination.order).catch(() => undo?.());
  };

  const problem = target && getProblem(target, isAltPressed);
  // only a clone can go beside the entry itself
  const wouldDrop = dragged && target && problem === null && (isAltPressed || !isOnItself(dragged, target));
  const dropTarget = wouldDrop ? target : null;
  const value = useMemo(() => ({ registerSide, isDraggingRef, dropTarget }), [registerSide, dropTarget]);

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
        <DragOverlay dropAnimation={null} modifiers={OVERLAY_MODIFIERS}>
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

/** dnd-kit forgets a row which its list scrolled away, then the index it started at has to do */
const getIndex = (active: Active, dragged: Dragged): number => active.data.current?.sortable?.index ?? dragged.index;

function getTarget(dragged: Dragged, active: Active, over: Over | null): DropTarget {
  const data = over?.data.current as SortableRow | SideDragData | undefined;
  if (!over || !data) return { kind: 'outside' };
  if (data.kind !== 'row') {
    return data.kind === 'table' ? { kind: 'table' } : { kind: 'empty', scopeId: data.scopeId };
  }

  const placement =
    dragged.scopeId === data.scopeId
      ? getPlacementInList(getIndex(active, dragged), data.sortable.index)
      : getPlacementAcross(active, over);
  return { kind: 'row', row: data, placement };
}

/** An entry goes past the row it is over: below it on the way down, above it on the way up */
const getPlacementInList = (fromIndex: number, toIndex: number): Placement =>
  fromIndex <= toIndex ? 'after' : 'before';

/** Between lists there is no way up or down, so it depends on the half of the row it is over */
function getPlacementAcross(active: Active, over: Over): Placement {
  const rect = active.rect.current.translated;
  if (!rect) return 'after';
  return rect.top + rect.height / 2 < over.rect.top + over.rect.height / 2 ? 'before' : 'after';
}

function isSameTarget(a: DropTarget | null, b: DropTarget): boolean {
  if (a?.kind !== b.kind || getTargetScopeId(a) !== getTargetScopeId(b)) return false;
  if (a.kind !== 'row' || b.kind !== 'row') return true;
  return a.row.rowId === b.row.rowId && a.placement === b.placement;
}

const isOnItself = (dragged: Dragged, target: DropTarget): boolean =>
  target.kind === 'row' && target.row.rowId === dragged.rowId && target.row.scopeId === dragged.scopeId;
