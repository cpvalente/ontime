import { EntryId } from 'ontime-types';

export type RowField = 'cue' | 'title' | 'timeStart' | 'timeEnd' | 'duration';

/** the row turns into fields after it is selected, so the field to type in waits here until it renders */
let pending: { id: EntryId; field: RowField } | null = null;

export function requestFieldFocus(id: EntryId, field: RowField) {
  pending = { id, field };
}

/** Focuses the field requested for this entry, if any */
export function applyFieldFocus(id: EntryId, row: HTMLElement | null) {
  if (pending?.id !== id) return;
  row?.querySelector<HTMLInputElement>(`[data-field='${pending.field}'] input`)?.focus();
  pending = null;
}

/** The field of a row under the pointer */
export function getClickedField(target: EventTarget): RowField | undefined {
  if (!(target instanceof Element)) return undefined;
  return target.closest<HTMLElement>('[data-field]')?.dataset.field as RowField | undefined;
}
