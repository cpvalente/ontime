import type { Day, OntimeEvent, PlayableEvent } from 'ontime-types';

import { absorbDelay } from '../date-utils/absorbDelay.js';
import { dayInMs } from '../date-utils/conversionUtils.js';
import { getTimeFrom } from '../date-utils/getTimeFrom.js';
import { isNewLatest } from '../date-utils/isNewLatest.js';

/** What the events before an event decide about its day, gap and delay */
export interface RundownPosition {
  totalDays: number;
  totalDelay: number;
  previousEvent: PlayableEvent | null;
  previousTimedEvent: PlayableEvent | null;
  latestEvent: PlayableEvent | null;
}

export const startPosition: Readonly<RundownPosition> = {
  totalDays: 0,
  totalDelay: 0,
  previousEvent: null,
  previousTimedEvent: null,
  latestEvent: null,
};

/**
 * Works out the day, gap and delay of an event from its planned times, and writes them to the event
 * @returns the position for the event after it
 */
export function placeEvent(position: RundownPosition, event: PlayableEvent): RundownPosition {
  const { previousTimedEvent, latestEvent } = position;

  // events without a duration never move the day, so days are counted from the last event with one
  const totalDays = position.totalDays + calculateDayOffset(event, previousTimedEvent);
  const isAfterMidnight = isCueAfterMidnight(event, position.totalDays, previousTimedEvent, latestEvent);
  event.dayOffset = (totalDays + (isAfterMidnight ? 1 : 0)) as Day;
  event.gap = getTimeFrom(event, latestEvent);

  const { delay, remaining } = absorbDelay(position.totalDelay, event);
  event.delay = delay;

  return {
    totalDays,
    totalDelay: remaining,
    previousEvent: event,
    previousTimedEvent: event.duration !== 0 ? event : previousTimedEvent,
    latestEvent: isNewLatest(event, latestEvent) ? event : latestEvent,
  };
}

/**
 * Utility for calculating if the current events should have a day offset
 * Events without a duration never move the rundown to the next day, nor keep it from moving
 * @param current the current event under test
 * @param previous the last event before it which has a duration
 * @returns 0 or 1 for easy accumulation with the total days
 */
export function calculateDayOffset(
  current: Pick<OntimeEvent, 'timeStart' | 'duration'>,
  previous: Pick<OntimeEvent, 'timeStart' | 'duration'> | null,
) {
  // if there is no previous there can't be a day offset
  if (!previous) {
    return 0;
  }

  // an event with no duration stays on the day of the events around it
  if (current.duration === 0) {
    return 0;
  }

  // a previous event with no duration does not push the current event to the next day
  if (previous.duration === 0) {
    return 0;
  }

  // an event is on the day it starts, the next day begins when a start is not after the one before it
  if (current.timeStart <= previous.timeStart) {
    return 1;
  }

  return 0;
}

/**
 * Whether an event without a duration starts after the midnight which the events before it run past
 * It is then on the next day, the events after it still count their days from the last event with a duration
 * One which starts after they end is left on their day, it may be a placeholder which was given no time
 * @param days the rundown day of the previous event
 * @param previous the last event before it which has a duration
 * @param latest the event before it which ends last
 */
function isCueAfterMidnight(
  current: Pick<OntimeEvent, 'timeStart' | 'duration'>,
  days: number,
  previous: Pick<OntimeEvent, 'timeStart'> | null,
  latest: Pick<OntimeEvent, 'timeStart' | 'duration' | 'dayOffset'> | null,
): boolean {
  if (current.duration !== 0 || previous === null || latest === null) return false;
  if (current.timeStart > previous.timeStart) return false;
  const latestEnd = latest.dayOffset * dayInMs + latest.timeStart + latest.duration;
  return (days + 1) * dayInMs + current.timeStart <= latestEnd;
}
