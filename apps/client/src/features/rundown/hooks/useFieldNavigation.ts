import { EntryId, Rundown } from 'ontime-types';
import { FocusEvent, KeyboardEvent, RefObject, useCallback, useRef } from 'react';

import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { RowField, applyFieldFocus, getFieldOf, getTypingFields, requestFieldFocus } from '../common/fieldFocus';

interface UseFieldNavigationOptions {
  containerRef: RefObject<HTMLElement | null>;
  entries: Rundown['entries'];
  flatOrder: EntryId[];
}

/**
 * Moves between the fields of the rows with the keyboard, as in a spreadsheet:
 * up and down stay in the same field, Tab goes through the fields of a row and on to the next row.
 * Moving saves what was typed.
 */
export function useFieldNavigation({ containerRef, entries, flatOrder }: UseFieldNavigationOptions) {
  const { selectionStore } = useRundownScope();
  const lastField = useRef<RowField>('title');

  const focusField = useCallback(
    (id: EntryId, field: RowField) => {
      const { cursor, select, scrollToEntry } = selectionStore.getState();
      requestFieldFocus(id, field, true);
      if (id !== cursor) {
        // the field goes away with the selection, leaving it first saves its value
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        select(id);
      } else if (applyFieldFocus(id, containerRef.current?.querySelector(`[data-entry-id='${id}']`) ?? null)) {
        return;
      }
      // the row takes the focus once it renders, which may need the list to scroll
      scrollToEntry(id);
    },
    [containerRef, selectionStore],
  );

  /**
   * Starts typing in an entry, in the field which was used last
   * @returns whether it can, the rows of several selected entries have no fields
   */
  const typeInEntry = useCallback(
    (id: EntryId, field: RowField = lastField.current) => {
      const entry = entries[id];
      if (!entry || selectionStore.getState().selectedEvents.size > 1) return false;
      const fields = getTypingFields(entry);
      focusField(id, fields.includes(field) ? field : fields[0]);
      return true;
    },
    [entries, focusField, selectionStore],
  );

  const onFocusCapture = useCallback((event: FocusEvent<HTMLElement>) => {
    if (!(event.target instanceof HTMLInputElement)) return;
    lastField.current = getFieldOf(event.target) ?? lastField.current;
  }, []);

  /** Has to run before the handlers of the fields, which keep the arrows for themselves */
  const onKeyDownCapture = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      const { key, shiftKey } = event;
      const isArrow = key === 'ArrowUp' || key === 'ArrowDown';
      if (!isArrow && key !== 'Tab') return;
      if (event.altKey || event.ctrlKey || event.metaKey || (isArrow && shiftKey)) return;
      // the keys belong to the input method while it composes text
      if (event.nativeEvent.isComposing || !(event.target instanceof HTMLInputElement)) return;

      const field = getFieldOf(event.target);
      const id = event.target.closest<HTMLElement>('[data-entry-id]')?.dataset.entryId;
      if (!field || !id || !entries[id]) return;

      const step = key === 'ArrowUp' || shiftKey ? -1 : 1;
      const target = isArrow
        ? findSameField(id, field, step, entries, flatOrder)
        : findNextField(id, field, step, entries, flatOrder);

      // at the ends of the rundown an arrow stays in the field, and Tab goes on to the rest of the page
      if (target || isArrow) {
        event.preventDefault();
        event.stopPropagation();
      }
      if (target) focusField(target.id, target.field);
    },
    [entries, flatOrder, focusField],
  );

  return { typeInEntry, onFocusCapture, onKeyDownCapture };
}

interface FieldTarget {
  id: EntryId;
  field: RowField;
}

/** The same field in the closest entry which can type in it */
export function findSameField(
  id: EntryId,
  field: RowField,
  step: 1 | -1,
  entries: Rundown['entries'],
  flatOrder: EntryId[],
): FieldTarget | null {
  for (let i = flatOrder.indexOf(id) + step; i >= 0 && i < flatOrder.length; i += step) {
    const entry = entries[flatOrder[i]];
    if (entry && getTypingFields(entry).includes(field)) return { id: entry.id, field };
  }
  return null;
}

/** The field beside this one, going on to the entry beside it */
export function findNextField(
  id: EntryId,
  field: RowField,
  step: 1 | -1,
  entries: Rundown['entries'],
  flatOrder: EntryId[],
): FieldTarget | null {
  const fields = getTypingFields(entries[id]);
  const inEntry = fields[fields.indexOf(field) + step];
  if (inEntry) return { id, field: inEntry };

  const beside = entries[flatOrder[flatOrder.indexOf(id) + step]];
  if (!beside) return null;
  const besideFields = getTypingFields(beside);
  return { id: beside.id, field: besideFields.at(step === 1 ? 0 : -1)! };
}
