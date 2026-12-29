import { TimeStrategy } from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE } from 'ontime-utils';

import { getStrategyNote } from '../timeInput.utils';

describe('getStrategyNote()', () => {
  // 10:00 to 10:30
  const times = { timeStart: 10 * MILLIS_PER_HOUR, duration: 30 * MILLIS_PER_MINUTE };
  const lockedDuration = { ...times, timeStrategy: TimeStrategy.LockDuration };
  const lockedEnd = { ...times, timeStrategy: TimeStrategy.LockEnd };

  it.each([
    [lockedDuration, 'timeEnd', 11.5 * MILLIS_PER_HOUR, 'Locks the end, duration becomes 1h 30m'],
    [lockedDuration, 'timeEnd', 9 * MILLIS_PER_HOUR, 'Locks the end, duration becomes 23h'],
    [lockedEnd, 'duration', MILLIS_PER_HOUR, 'Locks the duration, end becomes 11:00:00'],
    [lockedEnd, 'timeEnd', null, 'Locks the duration'],
    [lockedDuration, 'duration', null, 'Locks the end'],
  ] as const)('tells what changes with the timer strategy', (event, field, value, expected) => {
    expect(getStrategyNote(event, field, value)).toBe(expected);
  });

  it('says nothing when the timer strategy stays', () => {
    expect(getStrategyNote(lockedDuration, 'duration', MILLIS_PER_HOUR)).toBeNull();
    expect(getStrategyNote(lockedEnd, 'timeStart', MILLIS_PER_HOUR)).toBeNull();
  });
});
