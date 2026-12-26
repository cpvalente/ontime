import { MaybeNumber, Rundown, isOntimeEvent } from 'ontime-types';
import { dayInMs } from 'ontime-utils';

/**
 * Planned start and end of a rundown, from its first playable event to the end of the one which reaches furthest
 * The loaded rundown gets these from the server, this serves the ones which are not loaded
 */
export function getPlannedTimes({ entries, flatOrder }: Pick<Rundown, 'entries' | 'flatOrder'>): {
  plannedStart: MaybeNumber;
  plannedEnd: MaybeNumber;
} {
  let plannedStart: MaybeNumber = null;
  let plannedEnd: MaybeNumber = null;

  for (const id of flatOrder) {
    const entry = entries[id];
    if (!isOntimeEvent(entry) || entry.skip) continue;

    plannedStart ??= entry.timeStart;
    plannedEnd = Math.max(plannedEnd ?? 0, entry.dayOffset * dayInMs + entry.timeStart + entry.duration);
  }

  return { plannedStart, plannedEnd };
}
