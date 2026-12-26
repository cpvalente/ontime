import { EntryId, OntimeEntry, OntimeEvent, isOntimeEvent } from 'ontime-types';

/**
 * Resolves which entry the editor should show for the current selection
 * - the cursor, if it is part of the selection and still exists
 * - otherwise the first selected entry that still exists
 */
export function getEditTarget(
  selectedEvents: Set<EntryId>,
  cursor: EntryId | null,
  entries: Record<EntryId, OntimeEntry>,
): OntimeEntry | null {
  if (cursor && selectedEvents.has(cursor) && entries[cursor]) {
    return entries[cursor];
  }

  for (const id of selectedEvents) {
    if (entries[id]) {
      return entries[id];
    }
  }

  return null;
}

/**
 * The selected events which still exist, in no particular order
 */
export function getSelectedEvents(selectedEvents: Set<EntryId>, entries: Record<EntryId, OntimeEntry>): OntimeEvent[] {
  const events: OntimeEvent[] = [];
  for (const id of selectedEvents) {
    const entry = entries[id];
    if (isOntimeEvent(entry)) events.push(entry);
  }
  return events;
}

/**
 * The value all entries agree on, undefined when they differ
 */
export function getSharedValue<Entry, Value>(entries: Entry[], getValue: (entry: Entry) => Value): Value | undefined {
  const first = getValue(entries[0]);
  return entries.every((entry) => getValue(entry) === first) ? first : undefined;
}

/** Changes with the entries in the editor, so a field never carries text over to other entries */
export function getEntriesKey(entries: { id: EntryId }[]): string {
  return entries.map((entry) => entry.id).join('-');
}

/** Stands for a value which the entries do not share */
export const multipleLabel = 'Multiple';

export function getSwitchLabel(value: boolean | undefined): string {
  // the box of a switch is too narrow for the longer word
  if (value === undefined) return 'Mixed';
  return value ? 'On' : 'Off';
}

/**
 * - warning-exceeds-duration: the timer starts in warning
 * - danger-exceeds-warning: the timer skips warning, going straight to danger
 */
export type PhaseThresholdIssue = 'warning-exceeds-duration' | 'danger-exceeds-warning';

export function getPhaseThresholdIssue(
  { timeWarning, timeDanger }: { timeWarning: number; timeDanger: number },
  duration: number,
): PhaseThresholdIssue | null {
  if (timeDanger > timeWarning) return 'danger-exceeds-warning';
  if (duration > 0 && timeWarning >= duration) return 'warning-exceeds-duration';
  return null;
}

const colourNames: Record<string, string> = {
  '': 'None',
  '#FFCC78': 'Orange',
  '#FFAB33': 'Orange',
  '#77C785': 'Green',
  '#339E4E': 'Green',
  '#779BE7': 'Blue',
  '#3E75E8': 'Blue',
  '#FF7878': 'Red',
  '#ED3333': 'Red',
  '#A790F5': 'Purple',
  '#8064E1': 'Purple',
  '#9d9d9d': 'Grey',
  '#ececec': 'White',
};

/** Names the colours of the swatches, any other one is custom */
export function getColourName(colour: string | undefined): string {
  if (colour === undefined) return multipleLabel;
  return colourNames[colour] ?? 'Custom';
}
