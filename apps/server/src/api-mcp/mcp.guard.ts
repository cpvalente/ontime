import { type EntryId, type InsertOptions, Playback, type Rundown, isOntimeGroup } from 'ontime-types';

import { getCurrentRundownId, getProcessedRundown } from '../api-data/rundown/rundown.dao.js';
import { ConflictError } from '../middleware/errors.js';
import { getState } from '../stores/runtimeState.js';
import type { EntryFieldArgs } from './mcp.schema.js';

/** The change would show on air, so it needs the user to agree */
export class ShowRunningError extends ConflictError {
  constructor(effect: string) {
    super(
      `A show is loaded or running: this ${effect}. Tell the user what changes, and call again with force: true only if they agree.`,
    );
  }
}

/** Fields which move an event in time or in the order it plays */
const scheduleFields: readonly (keyof EntryFieldArgs)[] = [
  'timeStart',
  'timeEnd',
  'duration',
  'linkStart',
  'timeStrategy',
  'countToEnd',
  'skip',
];

export function isShowRunning(): boolean {
  return getState().timer.playback !== Playback.Stop;
}

/** A change which matters wherever it is in the rundown. Only the loaded rundown is on air */
export function onLoadedRundown(rundownId: string | undefined, effect: string): string | null {
  return rundownId === undefined || rundownId === getCurrentRundownId() ? effect : null;
}

/**
 * What adding, removing or moving entries does to a running show: nothing if all of it is after the next event
 * @param touched the entries which change, and the places where entries are put
 */
export function getStructureEffect(
  rundownId: string | undefined,
  touched: (EntryId | InsertOptions)[],
  effect: string,
): string | null {
  const loadedId = getCurrentRundownId();
  if (rundownId !== undefined && rundownId !== loadedId) return null;

  const { eventNow, eventNext } = getState();
  // with nothing next, any entry could become the next one
  if (!eventNext) return effect;

  const rundown = getProcessedRundown(loadedId);
  // roll can go back to the start of the rundown, the next event is then before the live one
  const lastOnAir = Math.max(...[eventNow, eventNext].map((event) => (event ? getPosition(rundown, event.id) : -1)));
  return touched.every((target) => getPosition(rundown, target) > lastOnAir) ? null : effect;
}

/** Where an entry is, or where a new one would go. An unknown entry is before all others */
function getPosition({ flatOrder, entries }: Readonly<Rundown>, target: EntryId | InsertOptions): number {
  if (typeof target === 'string') return flatOrder.indexOf(target);

  const { after, before } = target;
  if (before === true) return 0;
  if (before !== undefined) return flatOrder.indexOf(before);
  if (after === undefined || after === true) return flatOrder.length;

  const position = flatOrder.indexOf(after);
  if (position === -1) return -1;
  const entry = entries[after];
  return position + 1 + (isOntimeGroup(entry) ? entry.entries.length : 0);
}

/** Deleting the live event, or its group, stops playback */
export function includesLive(ids: EntryId[]): boolean {
  const { eventNow } = getState();
  return ids.some((id) => id === eventNow?.id || id === eventNow?.parent);
}

/**
 * What an edit of entries does to a running show
 * Entries further down than the next event can be edited freely, except for their cues
 */
export function getEditEffect(rundownId: string | undefined, ids: EntryId[], fields: EntryFieldArgs): string | null {
  const loadedId = getCurrentRundownId();
  if (rundownId !== undefined && rundownId !== loadedId) return null;

  const rundown = getProcessedRundown(loadedId);
  const known = ids.filter((id) => rundown.flatOrder.includes(id));
  if (known.length === 0) return null;

  if (fields.cue !== undefined) {
    return 'renames a cue, which automations and other systems may use to find the event';
  }

  const { eventNow, eventNext } = getState();
  const onAir = new Set<EntryId | null>();
  for (const event of [eventNow, eventNext]) {
    if (event) onAir.add(event.id).add(event.parent);
  }
  if (known.some((id) => onAir.has(id))) return 'changes the live event, the next one, or their group';

  const movesSchedule = scheduleFields.some((field) => fields[field] !== undefined);
  if (movesSchedule && known.some((id) => isBeforeNext(rundown, id, eventNext?.id))) {
    return 'changes the schedule up to the next event, so times on screens would move';
  }
  return null;
}

/** With nothing next, any entry could become the next one */
function isBeforeNext(rundown: Readonly<Rundown>, id: EntryId, nextId: EntryId | undefined): boolean {
  if (nextId === undefined) return true;
  return rundown.flatOrder.indexOf(id) < rundown.flatOrder.indexOf(nextId);
}
