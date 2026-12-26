import { OntimeEvent } from 'ontime-types';
import { MILLIS_PER_MINUTE, getDelayedEnd } from 'ontime-utils';

import { getOffsetState } from '../../../common/utils/offset';

/** As given by getExpectedScheduleTimes, where the planned times hold the delay */
export interface EventTimesData {
  plannedStart: number;
  plannedEnd: number;
  expectedStart: number;
  expectedEnd: number;
  delay: number;
  countToEnd: boolean;
}

export type EventTimeState = 'delay' | 'over' | 'under' | null;

interface EventTimesDisplay {
  /** the time in the plan, given when the event moved away from it */
  replaced: number | null;
  start: number;
  startState: EventTimeState;
  end: number;
  endState: EventTimeState;
}

/** The times in the plan, moved by any delays */
export function getPlannedTimes(
  event: Pick<OntimeEvent, 'timeStart' | 'timeEnd' | 'delay' | 'countToEnd'>,
): EventTimesData {
  const plannedStart = event.timeStart + event.delay;
  const plannedEnd = getDelayedEnd(event);
  return {
    plannedStart,
    plannedEnd,
    expectedStart: plannedStart,
    expectedEnd: plannedEnd,
    delay: event.delay,
    countToEnd: event.countToEnd,
  };
}

/** Whether two times are too far apart to be shown as the same */
export function isOutsideRange(a: number, b: number): boolean {
  return Math.abs(a - b) > MILLIS_PER_MINUTE;
}

/** Decides which times of an event to show: the expected ones, the ones moved by a delay or the ones in the plan */
export function getEventTimes(
  { plannedStart, plannedEnd, expectedStart, expectedEnd, delay, countToEnd }: EventTimesData,
  showExpected: boolean,
): EventTimesDisplay {
  const replaced = delay !== 0 ? plannedStart - delay : null;

  const isExpectedShown =
    showExpected && (isOutsideRange(plannedStart, expectedStart) || isOutsideRange(plannedEnd, expectedEnd));
  if (!isExpectedShown) {
    return {
      replaced,
      start: plannedStart,
      startState: delay !== 0 ? 'delay' : null,
      end: plannedEnd,
      // a delay does not move a deadline
      endState: delay !== 0 && !countToEnd ? 'delay' : null,
    };
  }

  const getState = (planned: number, expected: number): EventTimeState =>
    isOutsideRange(planned, expected) ? (getOffsetState(expected - planned) as 'over' | 'under') : null;

  return {
    replaced: replaced ?? (isOutsideRange(plannedStart, expectedStart) ? plannedStart : null),
    start: expectedStart,
    startState: getState(plannedStart, expectedStart),
    end: expectedEnd,
    endState: getState(plannedEnd, expectedEnd),
  };
}
