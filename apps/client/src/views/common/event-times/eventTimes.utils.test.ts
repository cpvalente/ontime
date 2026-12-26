import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE } from 'ontime-utils';

import { getEventTimes, isOutsideRange, getPlannedTimes } from './eventTimes.utils';

const hour = MILLIS_PER_HOUR;
const minute = MILLIS_PER_MINUTE;
const onTime = {
  plannedStart: 10 * hour,
  plannedEnd: 11 * hour,
  expectedStart: 10 * hour,
  expectedEnd: 11 * hour,
  delay: 0,
  countToEnd: false,
};

describe('isOutsideRange()', () => {
  it('tolerates a difference of up to a minute', () => {
    expect(isOutsideRange(0, minute)).toBe(false);
    expect(isOutsideRange(minute, 0)).toBe(false);
  });

  it('flags differences larger than a minute in either direction', () => {
    expect(isOutsideRange(0, minute + 1)).toBe(true);
    expect(isOutsideRange(minute + 1, 0)).toBe(true);
  });
});

describe('getEventTimes()', () => {
  it('shows the plan for an event on time', () => {
    const planned = { replaced: null, start: 10 * hour, startState: null, end: 11 * hour, endState: null };
    expect(getEventTimes(onTime, false)).toStrictEqual(planned);
    expect(getEventTimes(onTime, true)).toStrictEqual(planned);
  });

  it.each([10 * minute, -10 * minute])('replaces the time in the plan with the delayed one (%i)', (delay) => {
    const delayed = { ...onTime, plannedStart: 10 * hour + delay, plannedEnd: 11 * hour + delay, delay };
    expect(getEventTimes(delayed, false)).toStrictEqual({
      replaced: 10 * hour,
      start: 10 * hour + delay,
      startState: 'delay',
      end: 11 * hour + delay,
      endState: 'delay',
    });
  });

  it('does not mark a deadline as delayed', () => {
    const deadline = { ...onTime, plannedStart: 10 * hour + 10 * minute, delay: 10 * minute, countToEnd: true };
    expect(getEventTimes(deadline, false)).toMatchObject({ startState: 'delay', end: 11 * hour, endState: null });
  });

  it('replaces the time in the plan with the expected one, when asked to', () => {
    const late = { ...onTime, expectedStart: 10 * hour + 5 * minute, expectedEnd: 11 * hour + 5 * minute };
    expect(getEventTimes(late, false)).toMatchObject({ replaced: null, start: 10 * hour });
    expect(getEventTimes(late, true)).toStrictEqual({
      replaced: 10 * hour,
      start: 10 * hour + 5 * minute,
      startState: 'over',
      end: 11 * hour + 5 * minute,
      endState: 'over',
    });
  });

  it('shows an event which only ends late', () => {
    const longer = { ...onTime, expectedEnd: 11 * hour + 5 * minute };
    expect(getEventTimes(longer, true)).toStrictEqual({
      replaced: null,
      start: 10 * hour,
      startState: null,
      end: 11 * hour + 5 * minute,
      endState: 'over',
    });
  });
});

describe('getPlannedTimes()', () => {
  it('moves both times with the delay, except for a deadline', () => {
    const event = { timeStart: 3600000, timeEnd: 7200000, delay: -300000, countToEnd: false };
    expect(getPlannedTimes(event)).toMatchObject({ plannedStart: 3300000, plannedEnd: 6900000 });
    expect(getPlannedTimes({ ...event, countToEnd: true })).toMatchObject({ plannedEnd: 7200000 });
  });
});
