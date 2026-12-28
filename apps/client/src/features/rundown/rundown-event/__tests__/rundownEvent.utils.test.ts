import { MILLIS_PER_HOUR, createEvent, createGroup } from 'ontime-utils';

import {
  formatDelayedStart,
  formatGap,
  formatRowTime,
  getAutomationsLabel,
  getGroupDurationFit,
} from '../rundownEvent.utils';

describe('formatRowTime()', () => {
  it('always shows the seconds', () => {
    expect(formatRowTime(MILLIS_PER_HOUR)).toBe('01:00:00');
    expect(formatRowTime(MILLIS_PER_HOUR + 30_000)).toBe('01:00:30');
  });
});

describe('formatDelayedStart()', () => {
  it.each([
    { name: 'a positive delay', start: MILLIS_PER_HOUR, delay: 1.5 * MILLIS_PER_HOUR, expected: '02:30:00' },
    { name: 'a delay past midnight', start: 23 * MILLIS_PER_HOUR, delay: 2 * MILLIS_PER_HOUR, expected: '01:00:00' },
    { name: 'a delay before midnight', start: MILLIS_PER_HOUR, delay: -1.5 * MILLIS_PER_HOUR, expected: '23:30:00' },
  ])('shows $name as the time of day', ({ start, delay, expected }) => {
    expect(formatDelayedStart(start, delay)).toBe(expected);
  });
});

describe('getAutomationsLabel()', () => {
  it('counts the automations, and says when they will not run', () => {
    expect(getAutomationsLabel(1, true)).toBe('1 automation');
    expect(getAutomationsLabel(2, false)).toBe('2 automations, turned off');
    // the settings are not loaded yet
    expect(getAutomationsLabel(2)).toBe('2 automations');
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
  const event = { ...createEvent({ id: 'event', timeStart: 0, timeEnd: 20, duration: 20 }, 'event')!, parent: 'group' };
  const makeEntries = (targetDuration: number | null) => ({
    event,
    // duration is derived from the group entries, so createGroup does not accept it
    group: { ...createGroup({ id: 'group', entries: ['event'], targetDuration }), duration: 20 },
  });

  it.each([
    { name: 'a group without target', target: null, expected: null },
    { name: 'a group meeting its target', target: 20, expected: null },
    { name: 'a group under its target', target: 30, expected: 'increase' },
    { name: 'a group over its target', target: 10, expected: 'decrease' },
  ])('returns $expected for $name', ({ target, expected }) => {
    expect(getGroupDurationFit(event, makeEntries(target), ['group', 'event'])).toBe(expected);
  });

  it('says when changing the event cannot meet the target', () => {
    const skipped = { ...event, skip: true };
    expect(getGroupDurationFit(skipped, { ...makeEntries(30), event: skipped }, ['group', 'event'])).toBe('impossible');
  });

  it('returns null for an event outside a group', () => {
    expect(getGroupDurationFit({ ...event, parent: null }, makeEntries(30), ['group', 'event'])).toBeNull();
  });
});
