import {
  EntryId,
  OntimeDelay,
  OntimeEvent,
  Rundown,
  isOntimeDelay,
  isOntimeEvent,
  isPlayableEvent,
} from 'ontime-types';
import { absorbDelay, parseTimeInput } from 'ontime-utils';

import { formatDuration } from '../../../common/utils/time';

/** A delay with its direction, eg: +10m */
export function formatDelay(delay: number): string {
  if (delay === 0) return '0m';
  return `${delay < 0 ? '-' : '+'}${formatDuration(Math.abs(delay), false)}`;
}

/**
 * Reads what a user typed as a delay, without a sign it is time forwards
 * @returns null when there is no time in it
 */
export function parseDelay(value: string): number | null {
  const [, sign, time] = value.trim().match(/^([+-]?)\s*(.*)$/)!;
  const millis = parseTimeInput(time);
  if (millis === null) return null;
  // avoid -0, which is not equal to 0 in every comparison
  return sign === '-' && millis !== 0 ? -millis : millis;
}

/**
 * The delay of each event which plays, with the same calculation as the server
 * @param change more delay, or less, from an entry on
 */
export function getDelays(
  entries: Rundown['entries'],
  flatOrder: EntryId[],
  change?: { from: EntryId; by: number },
): Map<EntryId, number> {
  const delays = new Map<EntryId, number>();
  let totalDelay = 0;
  for (const id of flatOrder) {
    const entry = entries[id];
    if (id === change?.from) totalDelay += change.by;
    if (isOntimeDelay(entry)) totalDelay += entry.duration;
    if (isOntimeEvent(entry) && isPlayableEvent(entry)) {
      const { delay, remaining } = absorbDelay(totalDelay, entry);
      delays.set(id, delay);
      totalDelay = remaining;
    }
  }
  return delays;
}

/** Which events a delay moves, and how late they are when other delays or a gap change it */
export function getDelayReach({ id, duration }: OntimeDelay, entries: Rundown['entries'], flatOrder: EntryId[]) {
  const eventsAfter = flatOrder.slice(flatOrder.indexOf(id) + 1).filter((entryId) => {
    const entry = entries[entryId];
    return isOntimeEvent(entry) && isPlayableEvent(entry);
  });
  if (eventsAfter.length === 0) return 'No event after it';

  const delays = getDelays(entries, flatOrder);
  const delaysWithout = getDelays(entries, flatOrder, { from: id, by: -duration });
  const firstMoved = eventsAfter.find((entryId) => delays.get(entryId) !== delaysWithout.get(entryId));
  if (firstMoved === undefined) return duration === 0 ? 'Moves no event' : 'Absorbed, moves no event';

  const { title, cue } = entries[firstMoved] as OntimeEvent;
  // the row cuts a long text, so what differs from its value comes first
  const from = `${title || cue || 'Untitled'} onwards`;
  const total = delays.get(firstMoved) ?? 0;
  if (total === duration) return from;
  if (total === 0) return `On plan, ${from}`;
  return `${formatDuration(Math.abs(total), false)} ${total < 0 ? 'early' : 'late'}, ${from}`;
}

export function getDelayPreview(
  delay: OntimeDelay,
  duration: number,
  entries: Rundown['entries'],
  flatOrder: EntryId[],
): { event: OntimeEvent; eventDelay: number } | null {
  const delays = getDelays(entries, flatOrder, { from: delay.id, by: duration - delay.duration });
  const eventId = flatOrder.slice(flatOrder.indexOf(delay.id) + 1).find((id) => delays.has(id));
  if (eventId === undefined) return null;
  return { event: entries[eventId] as OntimeEvent, eventDelay: delays.get(eventId) ?? 0 };
}

/** The closest delay which starts at this event, with no event which plays between them */
export function getDelayBefore(
  eventId: EntryId,
  entries: Rundown['entries'],
  flatOrder: EntryId[],
): OntimeDelay | null {
  for (let i = flatOrder.indexOf(eventId) - 1; i >= 0; i--) {
    const entry = entries[flatOrder[i]];
    if (isOntimeDelay(entry)) return entry;
    if (isOntimeEvent(entry) && isPlayableEvent(entry)) return null;
  }
  return null;
}
