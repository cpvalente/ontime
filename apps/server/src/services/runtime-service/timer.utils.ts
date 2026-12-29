import { Day, Duration, Instant, Maybe, Offset, OntimeEvent, Playback, TimeOfDay } from 'ontime-types';
import {
  MILLIS_PER_HOUR,
  dayInMs,
  getDelayedStart,
  getExpectedEnd,
  getExpectedStart,
  getScheduleShift,
} from 'ontime-utils';

import * as timeCore from '../../lib/time-core/timeCore.js';

export type TimeToBoundaryInput = {
  playback: Playback;
  current: Maybe<Duration>;
  secondaryTimer: Maybe<Duration>;
  hasFinished: boolean;
  /** how far ahead of its end we resolve a running timer */
  triggerAhead: Duration;
};

/**
 * Calculates how long until the next playback boundary the timer must resolve
 * ie: the end of a roll pre-roll wait or the (anticipated) end of the running event
 * @returns time until the boundary, or null if there is none to anticipate
 */
export function getTimeToBoundary(input: TimeToBoundaryInput): Maybe<Duration> {
  const { playback, current, secondaryTimer, hasFinished, triggerAhead } = input;

  if (playback !== Playback.Play && playback !== Playback.Roll) {
    return null;
  }

  // waiting to roll into the next event
  if (playback === Playback.Roll && secondaryTimer !== null) {
    return secondaryTimer;
  }

  if (current === null || hasFinished) {
    return null;
  }

  return (current - triggerAhead) as Duration;
}

export type TimingInput = {
  event: Pick<OntimeEvent, 'timeStart' | 'dayOffset' | 'delay' | 'duration' | 'countToEnd'>;
  now: Instant;
  /** null before the run starts, the event is then planned for today */
  dayZero: Maybe<Instant>;
  startedAt: Maybe<Instant>;
  pausedAt: Maybe<Instant>;
  /** time spent in pauses which have been resumed */
  pausedDuration: Duration;
  addedTime: Duration;
};

/**
 * Everything about a timer follows from when its event ends: it counts to the end, and the offset is how far the end is
 * from the planned one. An event ends its duration after it started, a count to end event after its planned start
 * All is measured on the rundown's clock, which starts on day zero
 */
export function getTiming(input: TimingInput) {
  const { event, now, startedAt, pausedAt, pausedDuration, addedTime } = input;
  const dayZero = input.dayZero ?? timeCore.instantOnDay(now, -event.dayOffset as Day, 0 as TimeOfDay);

  const clock = timeCore.wallTimeSince(now, dayZero);
  const start = startedAt === null ? clock : timeCore.wallTimeSince(startedAt, dayZero);
  const paused = pausedAt === null ? 0 : timeCore.wallTimeSince(now, pausedAt);

  // a delay never moves the deadline of a count to end event
  const plannedStart = event.dayOffset * dayInMs + (event.countToEnd ? event.timeStart : getDelayedStart(event));
  const end = (event.countToEnd ? plannedStart : start) + event.duration + addedTime + paused;
  const current = (end - clock) as Duration;
  if (startedAt === null) return { current, elapsed: null, expectedFinish: null, offset: 0 as Duration };

  return {
    current,
    elapsed: Math.max(0, clock - start - paused - pausedDuration) as Duration,
    // taking time away never finishes an event before it started, but a deadline can have passed by then
    expectedFinish: getFinishTime(event.countToEnd ? end : Math.max(end, start), start),
    offset: (Math.max(end, clock) - plannedStart - event.duration) as Duration,
  };
}

function getFinishTime(finish: number, start: number): TimeOfDay {
  const timeOfDay = ((finish % dayInMs) + dayInMs) % dayInMs;
  // a finish at midnight is the end of the day, 0 would read as before the start
  return (timeOfDay === 0 && finish > start ? dayInMs : timeOfDay) as TimeOfDay;
}

/** How long ago an event which has not started was due, 0 when it still has time. Counts to the closest day, as starting it does */
export function getOverdueStart(event: Pick<OntimeEvent, 'timeStart' | 'delay'>, clock: number): number {
  const delayedStart = getDelayedStart(event);
  return Math.max(0, clock + findDayOffset(delayedStart, clock) * dayInMs - delayedStart);
}

/** An event after the loaded one, with what is needed to calculate when it is expected */
export type ExpectedMetadata = {
  event: OntimeEvent;
  accumulatedGap: number;
  overlapPush: number;
  isLinkedToLoaded: boolean;
  isLoaded: boolean;
};

export type ExpectedTimesInput = {
  offset: { absolute: Duration; relative: Duration };
  currentDay: Day;
  group: Maybe<ExpectedMetadata>;
  flag: Maybe<ExpectedMetadata>;
  end: Maybe<ExpectedMetadata>;
};

/**
 * Calculates when the current group ends, the next flag starts and the rundown ends
 */
export function getExpectedTimes(
  input: ExpectedTimesInput,
): Pick<Offset, 'expectedGroupEnd' | 'expectedFlagStart' | 'expectedRundownEnd'> {
  const { offset, currentDay, group, flag, end } = input;

  const getLookaheadStart = ({ event, accumulatedGap, overlapPush, isLinkedToLoaded }: ExpectedMetadata) =>
    getExpectedStart(event, {
      currentDay,
      offset: offset.relative,
      scheduleShift: getScheduleShift(offset),
      totalGap: accumulatedGap,
      overlapPush,
      isLinkedToLoaded,
    });

  return {
    expectedGroupEnd:
      group === null ? null : getExpectedEnd(group.event, getLookaheadStart(group), currentDay, group.isLoaded),
    expectedFlagStart: flag === null ? null : getLookaheadStart(flag),
    expectedRundownEnd:
      end === null ? null : getExpectedEnd(end.event, getLookaheadStart(end), currentDay, end.isLoaded),
  };
}

/**
 * Finds the day offset relative to an event start
 * used byt the runtimeState on first start to get correct offsets
 */
export function findDayOffset(plannedStart: number, clock: number): Day {
  const distance = clock - plannedStart;
  if (distance >= 12 * MILLIS_PER_HOUR) return -1 as Day;
  if (distance < -12 * MILLIS_PER_HOUR) return 1 as Day;
  return 0 as Day;
}
