import { type EntryId, type RundownEntries, SupportedEntry, isOntimeGroup } from 'ontime-types';

export type Placement = 'before' | 'after';

/** A row of a rundown, that of a group end is not an entry */
export type RowDragData = {
  kind: 'row';
  scopeId: string;
  rowId: EntryId;
  type: SupportedEntry | 'end-group';
  parent: EntryId | null;
};

/** All of a rundown on screen, with its header */
export type SideDragData = { kind: 'list' | 'table'; scopeId: string };

export type DragData = RowDragData | SideDragData;

export type DropTarget =
  | { kind: 'row'; row: RowDragData; placement: Placement }
  | { kind: 'empty'; scopeId: string }
  | { kind: 'table' }
  | { kind: 'outside' };

/** Ids repeat across rundowns, and both sides of a split can show the same one */
export const getRowDragId = (scopeId: string, rowId: EntryId) => `${scopeId}/${rowId}`;

export const getTargetScopeId = (target: DropTarget): string | null => {
  if (target.kind === 'row') return target.row.scopeId;
  return target.kind === 'empty' ? target.scopeId : null;
};

interface Drop {
  dragged: Pick<RowDragData, 'rowId' | 'type'>;
  target: DropTarget;
  isSameRundown: boolean;
  isTargetCollapsed: boolean;
  /** whether the drop takes the loaded event, or its group, out of the loaded rundown */
  takesLoaded: boolean;
}

/** Why the entry cannot be dropped, as shown to the user */
export function getDropProblem({
  dragged,
  target,
  isSameRundown,
  isTargetCollapsed,
  takesLoaded,
}: Drop): string | null {
  if (target.kind === 'outside') return 'Drop entries on a rundown';
  if (target.kind === 'table') return 'Show the list to drop entries here';
  // it would stop the timer
  if (takesLoaded) return 'The loaded event stays in its rundown';
  if (target.kind === 'empty' || dragged.type !== SupportedEntry.Group) return null;

  const { row, placement } = target;
  const isInsideItself = isSameRundown && (row.parent === dragged.rowId || row.rowId === `end-${dragged.rowId}`);
  if (isInsideItself || !canDropGroup(row, placement, isTargetCollapsed)) {
    return 'Groups cannot be nested';
  }
  return null;
}

/** A group goes beside entries which are not in a group, below another group only once that has ended */
function canDropGroup({ type, parent }: RowDragData, placement: Placement, isTargetCollapsed: boolean): boolean {
  if (type === 'end-group') return placement === 'after';
  if (type === SupportedEntry.Group) return placement === 'before' || isTargetCollapsed;
  return parent === null;
}

export type DropDestination = { destinationId: EntryId; order: 'before' | 'after' | 'insert' };

/**
 * Where an entry lands when dropped on a row of the list
 * - the end marker of a group is a way into the group from above, and out of it from below
 * - below the header of a group is inside the group, unless a group is dropped, groups do not nest
 */
export function getDropDestination(
  rowId: EntryId,
  placement: Placement,
  entries: RundownEntries,
  isDroppingGroup: boolean,
): DropDestination {
  if (rowId.startsWith('end-')) {
    return { destinationId: rowId.slice('end-'.length), order: placement === 'before' ? 'insert' : 'after' };
  }

  const row = entries[rowId];
  if (row && isOntimeGroup(row) && placement === 'after' && !isDroppingGroup) {
    const [firstId] = row.entries;
    return firstId ? { destinationId: firstId, order: 'before' } : { destinationId: rowId, order: 'insert' };
  }

  return { destinationId: rowId, order: placement };
}
