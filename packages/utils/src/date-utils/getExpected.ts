import type { Duration, Offset, OntimeEvent } from 'ontime-types';

import { dayInMs } from './conversionUtils.js';
import type { LinkToLoaded } from './getLinksToLoaded.js';

/**
 * Delays are an announced change to the plan, see docs/agent-guides/domain-invariants.md#delays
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
 * How far an offset reset moved the schedule, the baseline the runtime keeps
 * 0 when the offset is measured from the plan
 */
export function getScheduleShift(offset: Pick<Offset, 'absolute' | 'relative'>): Duration {
  return (offset.absolute - offset.relative) as Duration;
}

export function getExpectedStart(
  event: Pick<OntimeEvent, 'timeStart' | 'dayOffset' | 'delay'>,
  state: {
    currentDay: number; // the current day from the rundown
    totalGap: number;
    /** how late overlaps push the event, even when the loaded event is on time */
    overlapPush: number;
    isLinkedToLoaded: boolean;
    /** the offset since the last reset, or from the plan when there is none */
    offset: number;
    /** how far the last reset moved the schedule, the absolute offset minus the relative */
    scheduleShift: Duration;
  },
): number {
  const { dayOffset } = event;
  const { currentDay, totalGap, overlapPush, isLinkedToLoaded, offset, scheduleShift } = state;

  //How many days from the currently running event to this one
  const relativeDayOffset = dayOffset - currentDay;

  const delayedStart = getDelayedStart(event);

  //The normalised start time of this event relative to the currently running event
  const normalisedTimeStart = delayedStart + relativeDayOffset * dayInMs;

  // a reset moves the schedule to where playback was
  const scheduledStartTime = normalisedTimeStart + scheduleShift;

  // only events linked back to the loaded one start ahead of their schedule, the others wait for the overlaps before them
  const earliest = isLinkedToLoaded ? Math.min(offset, 0) : overlapPush;

  // gaps consume as much of the offset as possible
  return scheduledStartTime + Math.max(offset - totalGap, earliest);
}

export function getExpectedEnd(
  event: Pick<OntimeEvent, 'timeStart' | 'dayOffset' | 'duration' | 'countToEnd' | 'delay'>,
  expectedStart: number,
  currentRuntimeDay: number,
  isLoaded: boolean,
): number {
  /**
   * Count to end events end on their planned time, a delay does not move them
   * the loaded one follows the runtime offset, which holds the time given to it
   */
  if (event.countToEnd && isLoaded) {
    return expectedStart - event.delay + event.duration;
  }

  /**
   * Count to end events after the loaded one also absorb the offset
   */
  if (event.countToEnd) {
    // account for day offset
    const relativeDayOffset = event.dayOffset - currentRuntimeDay;
    const plannedEnd = event.timeStart + event.duration + relativeDayOffset * dayInMs;

    // count to end should finish on the planned time or on start
    return Math.max(expectedStart, plannedEnd);
  }

  // for normal events, the expected end is when we would start + its duration
  return expectedStart + event.duration;
}

/**
 * When an event is expected to start and end, and when it would on the delayed plan
 * All are counted from midnight of the current day, so they can be compared
 */
export function getExpectedScheduleTimes(
  event:
    | (Pick<OntimeEvent, 'timeStart' | 'dayOffset' | 'delay' | 'countToEnd' | 'duration'> &
        LinkToLoaded & { isLoaded: boolean })
    | null,
  state: Pick<Parameters<typeof getExpectedStart>[1], 'currentDay' | 'offset' | 'scheduleShift'>,
) {
  if (event === null) return { expectedStart: 0, expectedEnd: 0, plannedStart: 0, plannedEnd: 0 };

  const expectedStart = getExpectedStart(
    { timeStart: event.timeStart, delay: event.delay, dayOffset: event.dayOffset },
    {
      totalGap: event.totalGap,
      overlapPush: event.overlapPush,
      isLinkedToLoaded: event.isLinkedToLoaded,
      ...state,
    },
  );
  const expectedEnd = getExpectedEnd(event, expectedStart, state.currentDay, event.isLoaded);
  const midnight = (event.dayOffset - state.currentDay) * dayInMs;
  const plannedStart = midnight + getDelayedStart(event);
  // a delay moves the end, but never a count to end deadline
  const plannedEnd = (event.countToEnd ? midnight + event.timeStart : plannedStart) + event.duration;

  return {
    expectedStart,
    expectedEnd,
    plannedStart,
    plannedEnd,
  };
}
