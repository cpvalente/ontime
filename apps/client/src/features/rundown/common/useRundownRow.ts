import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { EntryId, SupportedEntry } from 'ontime-types';
import { MouseEvent, useEffect } from 'react';

import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { type RowDragData, getRowDragId } from '../dnd/rundownDnd.utils';
import { useEventSelection } from '../useEventSelection';
import { applyFieldFocus, getFieldOf, requestFieldFocus } from './fieldFocus';

interface RundownRowOptions {
  id: EntryId;
  type: SupportedEntry;
  parent?: EntryId | null;
  /** whether the row can be dragged */
  isEditMode: boolean;
  /** whether the fields of the row are shown once it is the only one selected */
  canType: boolean;
  isOnlySelected: boolean;
}

/** What every row of the rundown does: it can be dragged, and a click on a value types in its field */
export function useRundownRow({ id, type, parent, isEditMode, canType, isOnlySelected }: RundownRowOptions) {
  'use memo';

  const { scopeId } = useRundownScope();
  const data: RowDragData = { kind: 'row', scopeId, rowId: id, type, parent: parent ?? null };
  const { attributes, listeners, node, setNodeRef, setActivatorNodeRef, isDragging, transform, transition } =
    useSortable({
      id: getRowDragId(scopeId, id),
      data,
      animateLayoutChanges: () => false,
      disabled: { draggable: !isEditMode },
    });

  const isEditing = canType && isOnlySelected;

  // the click which selected the row, or whoever added it, may ask to type in one of its fields
  useEffect(() => {
    if (isEditing) applyFieldFocus(id, node.current);
  }, [isEditing, id, node]);

  const requestFieldAt = (target: EventTarget) => {
    const field = getFieldOf(target);
    if (canType && !isOnlySelected && field) requestFieldFocus(id, field);
  };

  return {
    isEditing,
    setNodeRef,
    setHandleRef: setActivatorNodeRef,
    handleProps: isEditMode ? { ...attributes, ...listeners } : {},
    dragStyle: {
      zIndex: isDragging ? 2 : undefined,
      opacity: isDragging ? 'var(--dragged-opacity, 0.5)' : undefined,
      transform: CSS.Translate.toString(transform),
      transition,
    },
    requestFieldAt,
  };
}

interface SingleSelectRowOptions extends RundownRowOptions {
  onMenu: (event: MouseEvent<HTMLElement>, id: EntryId) => void;
}

/** A row which is only ever selected by itself, only events take part in a multiple selection */
export function useSingleSelectRow({ onMenu, ...options }: SingleSelectRowOptions) {
  'use memo';

  const { requestFieldAt, ...row } = useRundownRow(options);
  const selectSingleEntry = useEventSelection((state) => state.setSingleEntrySelection);

  const handleClick = (event: MouseEvent) => {
    event.stopPropagation();
    requestFieldAt(event.target);
    selectSingleEntry({ id: options.id });
  };

  const handleContextMenu = (event: MouseEvent<HTMLElement>) => {
    // the menu acts on this entry alone, so the selection should show that
    selectSingleEntry({ id: options.id });
    onMenu(event, options.id);
  };

  return { ...row, handleClick, handleContextMenu };
}
