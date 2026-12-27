import { EntryId, OntimeEntry, TimeStrategy, isOntimeDelay, isOntimeEvent, isOntimeGroup } from 'ontime-types';

export type RowField = 'cue' | 'title' | 'timeStart' | 'timeEnd' | 'duration';

/** the row turns into fields after it is selected, so the field to type in waits here until it renders */
let pending: { id: EntryId; field: RowField; selectText: boolean } | null = null;

export function requestFieldFocus(id: EntryId, field: RowField, selectText = false) {
  pending = { id, field, selectText };
}

/**
 * Focuses the field requested for this entry, if any
 * @returns whether a field has the focus
 */
export function applyFieldFocus(id: EntryId, row: HTMLElement | null): boolean {
  // a row which is out of view asks again once it renders
  if (!row || pending?.id !== id) return false;
  const { field, selectText } = pending;
  pending = null;

  const input = row.querySelector<HTMLInputElement>(`[data-field='${field}'] input`);
  if (!input) return false;
  input.focus();
  // as the browser does when it tabs into a field
  if (selectText) input.select();
  return true;
}

/** The field of a row under the pointer, or with the focus */
export function getFieldOf(target: EventTarget): RowField | undefined {
  if (!(target instanceof Element)) return undefined;
  return target.closest<HTMLElement>('[data-field]')?.dataset.field as RowField | undefined;
}

/** The fields of an entry which take typing, in the order they show. Times which Ontime works out do not */
export function getTypingFields(entry: OntimeEntry): RowField[] {
  if (isOntimeEvent(entry)) {
    const fields: RowField[] = ['title'];
    if (!entry.linkStart) fields.push('timeStart');
    fields.push(entry.timeStrategy === TimeStrategy.LockEnd ? 'timeEnd' : 'duration');
    return fields;
  }
  if (isOntimeDelay(entry)) return ['duration'];
  if (isOntimeGroup(entry)) return ['title'];
  return ['cue', 'title'];
}
