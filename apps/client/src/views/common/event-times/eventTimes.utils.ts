import { OntimeEvent } from 'ontime-types';
import { MILLIS_PER_MINUTE, getDelayedEnd, getExpectedScheduleTimes } from 'ontime-utils';

import { EventStatus } from '../../../common/utils/eventStatus';
import { getOffsetState } from '../../../common/utils/offset';

/** As given by getExpectedScheduleTimes, where the planned times hold the delay */
export interface EventTimesData {
  plannedStart: number;
  plannedEnd: number;
  expectedStart: number;
  expectedEnd: number;
  delay: number;
  /** a deadline is not delayed, and a group ends with the delay of its last event */
  endDelay: number;
}

export type EventTimeState = 'delay' | 'over' | 'under' | null;

interface EventTimesDisplay {
  /** the start in the plan, given when the event moved away from it */
  planned: number | null;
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
    endDelay: event.countToEnd ? 0 : event.delay,
  };
}

export type ScheduledEvent = Pick<OntimeEvent, 'delay' | 'countToEnd'> &
  NonNullable<Parameters<typeof getExpectedScheduleTimes>[0]>;

/** Being late only moves what is to come: an event which ended keeps its plan, and the running one its start */
export function getExpectedTimes(
  event: ScheduledEvent,
  state: Parameters<typeof getExpectedScheduleTimes>[1],
  status: EventStatus,
): EventTimesData {
  const times = getExpectedScheduleTimes(event, state);
  return {
    ...times,
    expectedStart: status === 'done' || status === 'live' ? times.plannedStart : times.expectedStart,
    expectedEnd: status === 'done' ? times.plannedEnd : times.expectedEnd,
    delay: event.delay,
    endDelay: event.countToEnd ? 0 : event.delay,
  };
}

/** Whether two times are too far apart to be shown as the same */
function isOutsideRange(a: number, b: number): boolean {
  return Math.abs(a - b) > MILLIS_PER_MINUTE;
}

/** Decides which times of an event to show: the expected ones, the ones moved by a delay or the ones in the plan */
export function getEventTimes(
  { plannedStart, plannedEnd, expectedStart, expectedEnd, delay, endDelay }: EventTimesData,
  showExpected: boolean,
): EventTimesDisplay {
  const isStartMoved = showExpected && isOutsideRange(plannedStart, expectedStart);
  const isEndMoved = showExpected && isOutsideRange(plannedEnd, expectedEnd);
  const getState = (planned: number, expected: number) => getOffsetState(expected - planned) as 'over' | 'under';

  let startState: EventTimeState = delay !== 0 ? 'delay' : null;
  if (isStartMoved) startState = getState(plannedStart, expectedStart);

  // the colour of the start speaks for both, unless the end moved by itself
  let endState: EventTimeState = startState === null && endDelay !== 0 ? 'delay' : null;
  if (isEndMoved && !isStartMoved) endState = getState(plannedEnd, expectedEnd);

  return {
    planned: startState === null ? null : plannedStart - delay,
    start: isStartMoved ? expectedStart : plannedStart,
    startState,
    end: isStartMoved || isEndMoved ? expectedEnd : plannedEnd,
    endState,
  };
}
