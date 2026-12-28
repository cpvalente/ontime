import { type EntryId, type RundownEntries, SupportedEntry } from 'ontime-types';

import { type DropDestination, canDrop, getDropDestination } from '../rundown.utils';

export type Placement = 'before' | 'after';

/** What a row of a rundown tells the drag, the row of a group end is not an entry */
export type RowDragData = {
  scopeId: string;
  rowId: EntryId;
  type: SupportedEntry | 'end-group';
  parent: EntryId | null;
};

/** What is under the dragged entry: a row, an empty list, or a table, which takes no entries */
export type DropTarget = { scopeId: string } & (
  | { kind: 'row'; row: RowDragData; placement: Placement }
  | { kind: 'empty' }
  | { kind: 'table' }
);

/** Ids repeat across rundowns, and both sides of a split can show the same one */
export const getRowDragId = (scopeId: string, rowId: EntryId) => `${scopeId}/${rowId}`;

interface Drop {
  dragged: RowDragData;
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
  if (target.kind === 'table') return 'Show the list to drop entries here';
  // it would stop the timer
  if (takesLoaded) return 'The loaded event stays in its rundown';
  if (target.kind === 'empty' || dragged.type !== SupportedEntry.Group) return null;

  const { row, placement } = target;
  const isInsideItself = isSameRundown && (row.parent === dragged.rowId || row.rowId === `end-${dragged.rowId}`);
  if (isInsideItself || !canDrop(row.type, row.parent, placement, isTargetCollapsed)) {
    return 'Groups cannot be nested';
  }
  return null;
}

/** Where the entry goes in the target rundown, null is the end of an empty one */
export function getTargetDestination(
  target: Exclude<DropTarget, { kind: 'table' }>,
  entries: RundownEntries,
  draggedType: RowDragData['type'],
): DropDestination | null {
  if (target.kind === 'empty') return null;
  return getDropDestination(target.row.rowId, target.placement, entries, draggedType === SupportedEntry.Group);
}
