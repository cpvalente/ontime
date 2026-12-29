import type { EntryId, MaybeString, OntimeEntry, OntimeEvent, PlayableEvent } from 'ontime-types';
import { Playback, isOntimeEvent, isPlayableEvent } from 'ontime-types';

import { dayInMs } from './conversionUtils.js';
import { getDelayedStart } from './delayedTimes.js';

/** Counted from midnight of the current day */
export type ExpectedTimes = { start: number; end: number };

export type ScheduleState = {
  loadedId: MaybeString;
  currentDay: number;
  playback: Playback;
  /** offset from the plan */
  absolute: number;
  /** offset since the last reset, or from the plan when there is none */
  relative: number;
};

/** The loaded event and the playable events after it, or every playable event when none is loaded */
export function getUpcomingEvents(
  entries: Readonly<Record<EntryId, OntimeEntry>>,
  order: readonly EntryId[],
  loadedId: MaybeString,
): PlayableEvent[] {
  const loadedIndex = loadedId === null ? 0 : order.indexOf(loadedId);
  if (loadedIndex === -1) return [];
  return order
    .slice(loadedIndex)
    .map((id) => entries[id])
    .filter((entry): entry is PlayableEvent => isOntimeEvent(entry) && isPlayableEvent(entry));
}

/**
 * An event starts at its delayed start, or once the one before it ends if that is later
 * Unlike Roll, an operator can start linked events early, and move the plan with an offset reset
 * @param events - see getUpcomingEvents()
 */
export function getExpectedSchedule(
  events: readonly Pick<
    OntimeEvent,
    'id' | 'timeStart' | 'dayOffset' | 'delay' | 'duration' | 'countToEnd' | 'linkStart'
  >[],
  { loadedId, currentDay, playback, absolute, relative }: ScheduleState,
): Map<EntryId, ExpectedTimes> {
  const schedule = new Map<EntryId, ExpectedTimes>();
  const isRolling = playback === Playback.Roll;
  // an offset reset moves the plan to where playback was, but never a deadline
  const shift = isRolling ? 0 : absolute - relative;
  let previousEnd = -Infinity;
  // how far ahead of the plan the events linked to the loaded one are, a negative number
  let lead = 0;

  for (const event of events) {
    const midnight = (event.dayOffset - currentDay) * dayInMs;
    const deadline = midnight + event.timeStart + event.duration;
    const delayedStart = midnight + getDelayedStart(event);
    const planned = delayedStart + shift;
    const isLoaded = event.id === loadedId;

    if (isRolling || !event.linkStart) lead = 0;
    const start = isLoaded ? delayedStart + absolute : Math.max(previousEnd, planned + lead);
    let end = start + event.duration;
    // the offset holds the time given to the loaded event
    if (event.countToEnd) end = isLoaded ? deadline + absolute : Math.max(start, deadline);
    schedule.set(event.id, { start, end });

    // nothing is ahead after a count to end event, as it waits for its deadline
    lead = event.countToEnd && !isLoaded ? 0 : Math.min(0, start - planned);
    previousEnd = end;
  }
  return schedule;
}
