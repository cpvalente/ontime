import type { OntimeEvent } from 'ontime-types';

import { dayInMs } from './conversionUtils.js';

/**
 * Delays are an announced change to the plan
 * The delayed times are the ones the crew was told, and the runtime offset is measured from them
 * A negative delay may move an event to the day before, the start is then negative
 */
export function getDelayedStart(event: Pick<OntimeEvent, 'timeStart' | 'delay'>): number {
  return event.timeStart + event.delay;
}

/** A delay moves the end of an event, but never the deadline of a count to end event */
export function getDelayedEnd(event: Pick<OntimeEvent, 'timeEnd' | 'delay' | 'countToEnd'>): number {
  return event.countToEnd ? event.timeEnd : event.timeEnd + event.delay;
}

/**
 * When an event is planned to start and end, delays included
 * Counted from midnight of the current day, as the expected times are, so they can be compared
 */
export function getPlannedScheduleTimes(
  event: Pick<OntimeEvent, 'timeStart' | 'dayOffset' | 'delay' | 'countToEnd' | 'duration'>,
  currentDay: number,
) {
  const midnight = (event.dayOffset - currentDay) * dayInMs;
  const plannedStart = midnight + getDelayedStart(event);
  // a delay moves the end, but never a count to end deadline
  const plannedEnd = (event.countToEnd ? midnight + event.timeStart : plannedStart) + event.duration;
  return { plannedStart, plannedEnd };
}
