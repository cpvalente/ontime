import { Day, Duration } from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE } from 'ontime-utils';

import { getEventTimes, getExpectedTimes, getPlannedTimes } from './eventTimes.utils';

const hour = MILLIS_PER_HOUR;
const minute = MILLIS_PER_MINUTE;
const onTime = {
  plannedStart: 10 * hour,
  plannedEnd: 11 * hour,
  expectedStart: 10 * hour,
  expectedEnd: 11 * hour,
  delay: 0,
  endDelay: 0,
};

describe('getEventTimes()', () => {
  it('shows the plan for an event on time', () => {
    const planned = { planned: null, start: 10 * hour, startState: null, end: 11 * hour, endState: null };
    expect(getEventTimes(onTime, false)).toStrictEqual(planned);
    expect(getEventTimes(onTime, true)).toStrictEqual(planned);
  });

  it.each([10 * minute, -10 * minute])('shows the delayed time and names the one in the plan (%i)', (delay) => {
    const delayed = {
      ...onTime,
      plannedStart: 10 * hour + delay,
      plannedEnd: 11 * hour + delay,
      delay,
      endDelay: delay,
    };
    expect(getEventTimes(delayed, false)).toStrictEqual({
      planned: 10 * hour,
      start: 10 * hour + delay,
      startState: 'delay',
      end: 11 * hour + delay,
      endState: null,
    });
  });

  it('shows the expected time and names the one in the plan, when asked to', () => {
    const late = { ...onTime, expectedStart: 10 * hour + 5 * minute, expectedEnd: 11 * hour + 5 * minute };
    expect(getEventTimes(late, false)).toMatchObject({ planned: null, start: 10 * hour });
    expect(getEventTimes(late, true)).toStrictEqual({
      planned: 10 * hour,
      start: 10 * hour + 5 * minute,
      startState: 'over',
      end: 11 * hour + 5 * minute,
      endState: null,
    });
  });

  it('ignores a difference of up to a minute', () => {
    const late = { ...onTime, expectedStart: 10 * hour + minute, expectedEnd: 11 * hour + minute };
    expect(getEventTimes(late, true)).toMatchObject({ planned: null, start: 10 * hour, startState: null });
  });

  it('shows an event which only ends late', () => {
    const longer = { ...onTime, expectedEnd: 11 * hour + 5 * minute };
    expect(getEventTimes(longer, true)).toStrictEqual({
      planned: null,
      start: 10 * hour,
      startState: null,
      end: 11 * hour + 5 * minute,
      endState: 'over',
    });
  });

  it('marks the end of a delayed event which runs over', () => {
    const delay = 10 * minute;
    const start = 10 * hour + delay;
    const end = 11 * hour + delay;
    const times = { plannedStart: start, expectedStart: start, plannedEnd: end, expectedEnd: end + delay };
    expect(getEventTimes({ ...times, delay, endDelay: delay }, true)).toMatchObject({
      startState: 'delay',
      endState: 'over',
    });
  });

  it('marks the end of a group with a delay after its first event', () => {
    const end = 11 * hour + 10 * minute;
    const group = { ...onTime, plannedEnd: end, expectedEnd: end, endDelay: 10 * minute };
    expect(getEventTimes(group, true)).toMatchObject({ startState: null, endState: 'delay' });
  });
});

describe('getPlannedTimes()', () => {
  it('moves both times with the delay, except for a deadline', () => {
    const event = { timeStart: 3600000, timeEnd: 7200000, delay: -300000, countToEnd: false };
    expect(getPlannedTimes(event)).toMatchObject({ plannedStart: 3300000, plannedEnd: 6900000 });
    expect(getPlannedTimes({ ...event, countToEnd: true })).toMatchObject({ plannedEnd: 7200000, endDelay: 0 });
  });
});

describe('getExpectedTimes()', () => {
  const event = {
    timeStart: 10 * hour,
    duration: hour,
    dayOffset: 0 as Day,
    delay: 0,
    countToEnd: false,
    totalGap: 0,
    overlapPush: 0,
    isLinkedToLoaded: true,
    isLoaded: false,
  };
  const late = { currentDay: 0, offset: 12 * minute, scheduleShift: 0 as Duration };

  it.each([
    ['moves an event to come', 'future', 12 * minute, 12 * minute],
    ['keeps the start of the running event', 'live', 0, 12 * minute],
    ['keeps the plan of an event which ended', 'done', 0, 0],
  ] as const)('%s when the show is late', (_name, status, startBy, endBy) => {
    expect(getExpectedTimes(event, late, status)).toMatchObject({
      expectedStart: 10 * hour + startBy,
      expectedEnd: 11 * hour + endBy,
    });
  });
});
