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

/** The next event which plays and its delay once the delay has this duration, calculated as on the server */
export function getDelayPreview(
  delay: OntimeDelay,
  duration: number,
  entries: Rundown['entries'],
  flatOrder: EntryId[],
): { event: OntimeEvent; eventDelay: number } | null {
  let totalDelay = 0;
  let isAfter = false;
  for (const id of flatOrder) {
    const entry = entries[id];
    if (id === delay.id) {
      totalDelay += duration;
      isAfter = true;
    } else if (isOntimeDelay(entry)) {
      totalDelay += entry.duration;
    } else if (isOntimeEvent(entry) && isPlayableEvent(entry)) {
      const { delay: eventDelay, remaining } = absorbDelay(totalDelay, entry);
      if (isAfter) return { event: entry, eventDelay };
      totalDelay = remaining;
    }
  }
  return null;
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
