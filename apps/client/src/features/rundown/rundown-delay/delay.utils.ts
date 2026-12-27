import {
  EntryId,
  OntimeDelay,
  OntimeEvent,
  Rundown,
  isOntimeDelay,
  isOntimeEvent,
  isPlayableEvent,
} from 'ontime-types';
import { parseUserTime } from 'ontime-utils';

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
  if (!/\d/.test(time)) return null;
  const millis = parseUserTime(time);
  // avoid -0, which is not equal to 0 in every comparison
  return sign === '-' && millis !== 0 ? -millis : millis;
}

/** The first event a delay moves, with all the delay it has */
export type DelayTarget = Pick<OntimeEvent, 'title' | 'cue' | 'delay'>;

export function getDelayTarget(
  delayId: EntryId,
  entries: Rundown['entries'],
  flatOrder: EntryId[],
): DelayTarget | null {
  for (let i = flatOrder.indexOf(delayId) + 1; i < flatOrder.length; i++) {
    const entry = entries[flatOrder[i]];
    if (isOntimeEvent(entry) && isPlayableEvent(entry)) return entry;
  }
  return null;
}

/** The closest delay which starts at this event, with no other event between them */
export function getDelayBefore(
  eventId: EntryId,
  entries: Rundown['entries'],
  flatOrder: EntryId[],
): OntimeDelay | null {
  for (let i = flatOrder.indexOf(eventId) - 1; i >= 0; i--) {
    const entry = entries[flatOrder[i]];
    if (isOntimeDelay(entry)) return entry;
    if (isOntimeEvent(entry)) return null;
  }
  return null;
}
