import { EndAction, TimerType } from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, createGroup } from 'ontime-utils';

import {
  formatDelayedStart,
  formatGap,
  formatRowDuration,
  formatRowTime,
  getEventSettings,
  getGroupDurationFit,
} from '../rundownEvent.utils';

describe('formatRowTime()', () => {
  it('shows seconds only when the time has any', () => {
    expect(formatRowTime(MILLIS_PER_HOUR)).toBe('01:00');
    expect(formatRowTime(MILLIS_PER_HOUR + 30_000)).toBe('01:00:30');
  });
});

describe('formatDelayedStart()', () => {
  it.each([
    { name: 'a positive delay', start: MILLIS_PER_HOUR, delay: 1.5 * MILLIS_PER_HOUR, expected: '02:30' },
    { name: 'a delay past midnight', start: 23 * MILLIS_PER_HOUR, delay: 2 * MILLIS_PER_HOUR, expected: '01:00' },
    { name: 'a delay before midnight', start: MILLIS_PER_HOUR, delay: -1.5 * MILLIS_PER_HOUR, expected: '23:30' },
  ])('shows $name as the time of day', ({ start, delay, expected }) => {
    expect(formatDelayedStart(start, delay)).toBe(expected);
  });
});

describe('formatRowDuration()', () => {
  it.each([
    [0, '0:00'],
    [5 * MILLIS_PER_MINUTE, '5:00'],
    [50 * MILLIS_PER_MINUTE, '50:00'],
    [MILLIS_PER_HOUR, '1:00:00'],
  ])('formats %i as %s', (duration, expected) => {
    expect(formatRowDuration(duration)).toBe(expected);
  });
});

describe('getEventSettings()', () => {
  const plain = {
    skip: false,
    timeStart: 0,
    duration: MILLIS_PER_HOUR,
    countToEnd: false,
    endAction: EndAction.None,
    timerType: TimerType.CountDown,
    triggers: 0,
  };

  it('has nothing to say about an event with the default settings', () => {
    expect(getEventSettings(plain)).toEqual([]);
  });

  it('names what differs from the default', () => {
    expect(
      getEventSettings({
        ...plain,
        timeStart: 23.5 * MILLIS_PER_HOUR,
        countToEnd: true,
        endAction: EndAction.LoadNext,
      }),
    ).toEqual(['Over midnight', 'Counts to end', 'Loads next']);
  });

  it('says when the automations of the event will not run', () => {
    expect(getEventSettings({ ...plain, triggers: 1, automationsEnabled: true })).toEqual(['1 automation']);
    expect(getEventSettings({ ...plain, triggers: 2, automationsEnabled: false })).toEqual([
      '2 automations, turned off',
    ]);
  });
});

describe('formatGap()', () => {
  it.each([
    { name: 'no gap', gap: 0, expected: undefined },
    { name: 'a gap', gap: MILLIS_PER_HOUR, expected: '1h gap' },
    { name: 'an overlap', gap: -MILLIS_PER_HOUR, expected: '1h overlap' },
  ])('labels $name', ({ gap, expected }) => {
    expect(formatGap(gap)).toBe(expected);
  });
});

describe('getGroupDurationFit()', () => {
  // duration is derived from the group entries, so createGroup does not accept it
  const makeGroup = (duration: number, targetDuration: number | null) => ({
    ...createGroup({ targetDuration }),
    duration,
  });

  it.each([
    { name: 'no group', group: null, expected: null },
    { name: 'a group without target', group: makeGroup(10, null), expected: null },
    { name: 'a group meeting its target', group: makeGroup(10, 10), expected: null },
    { name: 'a group under its target', group: makeGroup(10, 20), expected: 'increase' },
    { name: 'a group over its target', group: makeGroup(20, 10), expected: 'decrease' },
  ])('returns $expected for $name', ({ group, expected }) => {
    expect(getGroupDurationFit(group)).toBe(expected);
  });
});
