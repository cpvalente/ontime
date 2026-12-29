import { Day, Duration, Instant, Playback, TimeOfDay } from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, dayInMs } from 'ontime-utils';

import { makeOntimeEvent } from '../../../api-data/rundown/__mocks__/rundown.mocks.js';
import { instantOnDay } from '../../../lib/time-core/timeCore.js';
import {
  type ExpectedTimesInput,
  type TimeToBoundaryInput,
  type TimingInput,
  findDayOffset,
  getExpectedTimes,
  getTimeToBoundary,
  getTiming,
} from '../timer.utils.js';

const dur = (value: number) => value as Duration;

describe('getTiming()', () => {
  const dayZero = new Date(2026, 0, 10).getTime() as Instant;
  const at = (hours: number, minutes = 0, days = 0) =>
    instantOnDay(dayZero, days as Day, (hours * MILLIS_PER_HOUR + minutes * MILLIS_PER_MINUTE) as TimeOfDay);

  /** an event planned from 10:00 to 11:00, all results are in minutes */
  const timing = (event: Partial<TimingInput['event']>, input: Partial<TimingInput>) => {
    const { current, elapsed, expectedFinish, offset } = getTiming({
      event: makeOntimeEvent({
        timeStart: 10 * MILLIS_PER_HOUR,
        dayOffset: 0 as Day,
        delay: 0,
        duration: MILLIS_PER_HOUR,
        ...event,
      }),
      now: at(10, 10),
      dayZero,
      startedAt: at(10),
      pausedAt: null,
      pausedDuration: dur(0),
      addedTime: dur(0),
      ...input,
    });
    const minutes = (value: number | null) => (value === null ? null : value / MILLIS_PER_MINUTE);
    return [minutes(current), minutes(elapsed), minutes(expectedFinish), minutes(offset)];
  };
  const end = (hours: number, minutes = 0) => hours * 60 + minutes;
  const added = dur(5 * MILLIS_PER_MINUTE);
  const overnight = { timeStart: 23 * MILLIS_PER_HOUR, duration: 2 * MILLIS_PER_HOUR };

  it.each<[string, Partial<TimingInput>, (number | null)[]]>([
    ['on time', {}, [50, 10, end(11), 0]],
    ['late, for its full duration', { startedAt: at(10, 5) }, [55, 5, end(11, 5), 5]],
    ['with time added', { addedTime: added }, [55, 10, end(11, 5), 5]],
    ['in overtime, where the offset grows with it', { now: at(11, 3) }, [-3, 63, end(11), 3]],
    ['paused, where only the end moves', { pausedAt: at(10, 4) }, [56, 4, end(11, 6), 6]],
    ['after a pause', { pausedDuration: added, addedTime: added }, [55, 5, end(11, 5), 5]],
    ['with more time taken away than it has', { addedTime: dur(-2 * MILLIS_PER_HOUR) }, [-70, 10, end(10), -50]],
    ['before it starts', { startedAt: null }, [60, null, null, 0]],
    ['when the clock is set back before its start', { now: at(9, 58) }, [62, 0, end(11), 0]],
    ['more than a day late', { now: at(13, 0, 1), startedAt: at(12, 30, 1) }, [30, 30, end(13, 30), end(26, 30)]],
  ])('an event %s', (_, input, expected) => {
    expect(timing({}, input)).toEqual(expected);
  });

  it.each<[string, Partial<TimingInput['event']>, Partial<TimingInput>, (number | null)[]]>([
    ['started late, keeping its end', {}, { startedAt: at(10, 5) }, [50, 5, end(11), 0]],
    ['before it starts', {}, { startedAt: null }, [50, null, null, 0]],
    ['with time added', {}, { addedTime: added }, [55, 10, end(11, 5), 5]],
    ['paused, which gives it time', {}, { pausedAt: at(10, 4) }, [56, 4, end(11, 6), 6]],
    ['started after its end', {}, { startedAt: at(11, 5), now: at(11, 6) }, [-6, 1, end(11), 6]],
    ['after midnight', overnight, { startedAt: at(23), now: at(0, 20, 1) }, [40, 80, end(1), 0]],
    ['delayed, which does not move its end', { delay: added }, {}, [50, 10, end(11), 0]],
    ['loaded before the show starts', { dayOffset: 1 as Day }, { dayZero: null, startedAt: null }, [50, null, null, 0]],
  ])('counts to the planned end %s', (_, event, input, expected) => {
    expect(timing({ ...event, countToEnd: true }, input)).toEqual(expected);
  });

  it.each([
    ['an event', false],
    ['a count to end event', true],
  ])('%s which finishes at midnight finishes at the end of the day, not at its start', (_, countToEnd) => {
    const event = { timeStart: 23 * MILLIS_PER_HOUR, countToEnd };
    expect(timing(event, { startedAt: at(23), now: at(23, 10) })).toEqual([50, 10, end(24), 0]);
  });

  it('measures the offset from the delayed start', () => {
    expect(timing({ delay: added }, { startedAt: at(10, 5) })).toEqual([55, 5, end(11, 5), 0]);
    expect(timing({ delay: added }, {})).toEqual([50, 10, end(11), -5]);
  });

  it('measures the offset on the day an event is planned for, also across midnight', () => {
    const early = { timeStart: added, dayOffset: 1 as Day };
    expect(timing(early, { startedAt: at(23, 55), now: at(23, 55) })).toEqual([60, 0, end(0, 55), -10]);
  });
});

describe('findDay()', () => {
  test('finds dayOffset', () => {
    //both have 1 hour offset but the clock are on different days
    expect(findDayOffset(0, 23 * MILLIS_PER_HOUR)).toBe(-1); //                 -> 23
    expect(findDayOffset(0, 13 * MILLIS_PER_HOUR)).toBe(-1); //                 -> 13
    expect(findDayOffset(0, 12 * MILLIS_PER_HOUR)).toBe(-1); //                 -> 12
    expect(findDayOffset(0, 11 * MILLIS_PER_HOUR)).toBe(0); //                 -> 11
    expect(findDayOffset(1 * MILLIS_PER_HOUR, 0)).toBe(0); //                  -> -1

    //both have 1 hour offset but the clock are on different days
    expect(findDayOffset(23 * MILLIS_PER_HOUR, 0)).toBe(1); //                  -> -23
    expect(findDayOffset(13 * MILLIS_PER_HOUR, 0)).toBe(1); //                  -> -13
    expect(findDayOffset(12 * MILLIS_PER_HOUR, 0)).toBe(0); //                  -> -12
    expect(findDayOffset(11 * MILLIS_PER_HOUR, 0)).toBe(0); //                  -> -11
    expect(findDayOffset(22 * MILLIS_PER_HOUR, 23 * MILLIS_PER_HOUR)).toBe(0); //   -> 1
  });
});

describe('getTimeToBoundary()', () => {
  const makeInput = (patch: Partial<TimeToBoundaryInput>): TimeToBoundaryInput => ({
    playback: Playback.Play,
    current: null,
    secondaryTimer: null,
    hasFinished: false,
    triggerAhead: dur(10),
    ...patch,
  });

  it.each([Playback.Stop, Playback.Armed, Playback.Pause])('returns null when playback is %s', (playback) => {
    expect(getTimeToBoundary(makeInput({ playback, current: dur(1000) }))).toBeNull();
  });

  it('returns null once the timer has finished', () => {
    expect(getTimeToBoundary(makeInput({ current: dur(-100), hasFinished: true }))).toBeNull();
  });

  it('anticipates the end of a running timer', () => {
    expect(getTimeToBoundary(makeInput({ playback: Playback.Play, current: dur(1000) }))).toBe(990);
    expect(getTimeToBoundary(makeInput({ playback: Playback.Roll, current: dur(1000) }))).toBe(990);
  });

  it('returns the pre-roll wait when waiting to roll', () => {
    expect(getTimeToBoundary(makeInput({ playback: Playback.Roll, secondaryTimer: dur(500) }))).toBe(500);
  });
});

describe('getExpectedTimes()', () => {
  const event = makeOntimeEvent({
    id: 'last',
    timeStart: 2 * MILLIS_PER_HOUR,
    duration: MILLIS_PER_HOUR,
    dayOffset: 0 as Day,
    delay: 0,
    countToEnd: false,
  });
  const linked = { event, accumulatedGap: 0, overlapPush: 0, isLinkedToLoaded: true, isLoaded: false };
  /** with no reset, the relative offset is the absolute one */
  const absoluteOffset = (offset: number) => ({ absolute: dur(offset), relative: dur(offset) });

  const makeInput = (patch: Partial<ExpectedTimesInput>): ExpectedTimesInput => ({
    offset: absoluteOffset(0),
    currentDay: 0 as Day,
    group: null,
    flag: null,
    end: null,
    ...patch,
  });

  it('has no expected times without events to look ahead to', () => {
    expect(getExpectedTimes(makeInput({ offset: absoluteOffset(5 * MILLIS_PER_MINUTE) }))).toStrictEqual({
      expectedGroupEnd: null,
      expectedFlagStart: null,
      expectedRundownEnd: null,
    });
  });

  it('moves linked events by the offset', () => {
    const offset = 5 * MILLIS_PER_MINUTE;
    expect(
      getExpectedTimes(makeInput({ offset: absoluteOffset(offset), group: linked, flag: linked, end: linked })),
    ).toStrictEqual({
      expectedGroupEnd: 3 * MILLIS_PER_HOUR + offset,
      expectedFlagStart: 2 * MILLIS_PER_HOUR + offset,
      expectedRundownEnd: 3 * MILLIS_PER_HOUR + offset,
    });
  });

  it('lets gaps absorb only the offset since the last reset', () => {
    // 58 minutes late at the reset, then lost 2 more
    const offset = { absolute: dur(MILLIS_PER_HOUR), relative: dur(2 * MILLIS_PER_MINUTE) };
    const unlinked = { event, accumulatedGap: MILLIS_PER_MINUTE, overlapPush: 0, isLinkedToLoaded: false };
    const { expectedRundownEnd } = getExpectedTimes(makeInput({ offset, end: unlinked }));
    // the shifted schedule ends at 3:58, the gap absorbs 1 of the 2 minutes lost
    expect(expectedRundownEnd).toBe(3 * MILLIS_PER_HOUR + 59 * MILLIS_PER_MINUTE);
  });

  it('places events after midnight relative to the current day', () => {
    const afterMidnight = makeOntimeEvent({ ...event, timeStart: 30 * MILLIS_PER_MINUTE, dayOffset: 1 as Day });
    const end = { event: afterMidnight, accumulatedGap: 0, overlapPush: 0, isLinkedToLoaded: true, isLoaded: false };

    expect(getExpectedTimes(makeInput({ end })).expectedRundownEnd).toBe(dayInMs + 90 * MILLIS_PER_MINUTE);
    expect(getExpectedTimes(makeInput({ currentDay: 1 as Day, end })).expectedRundownEnd).toBe(90 * MILLIS_PER_MINUTE);
  });

  it('keeps the planned end of a count-to-end event unless it would start after it', () => {
    const countToEnd = { ...linked, event: makeOntimeEvent({ ...event, countToEnd: true }) };

    expect(
      getExpectedTimes(makeInput({ offset: absoluteOffset(5 * MILLIS_PER_MINUTE), end: countToEnd }))
        .expectedRundownEnd,
    ).toBe(3 * MILLIS_PER_HOUR);
    expect(
      getExpectedTimes(makeInput({ offset: absoluteOffset(2 * MILLIS_PER_HOUR), end: countToEnd })).expectedRundownEnd,
    ).toBe(4 * MILLIS_PER_HOUR);
  });
});
