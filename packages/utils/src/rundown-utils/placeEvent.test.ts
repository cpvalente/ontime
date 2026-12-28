import { MILLIS_PER_HOUR } from '../date-utils/conversionUtils.js';
import { calculateDayOffset } from './placeEvent.js';

describe('calculateDayOffset()', () => {
  it('returns 0 if there is no previous event', () => {
    expect(calculateDayOffset({ timeStart: 0, duration: 1 }, null)).toBe(0);
  });

  it('returns 0 if the previous event duration is 0', () => {
    expect(calculateDayOffset({ timeStart: 0, duration: 1 }, { timeStart: 0, duration: 0 })).toBe(0);
  });

  it('returns 0 for an event without a duration, which never moves the rundown to the next day', () => {
    expect(calculateDayOffset({ timeStart: 0, duration: 0 }, { timeStart: 10, duration: 2 })).toBe(0);
    expect(calculateDayOffset({ timeStart: 10, duration: 0 }, { timeStart: 10, duration: 2 })).toBe(0);
  });

  it('returns 0 if event starts after previous', () => {
    expect(calculateDayOffset({ timeStart: 11, duration: 1 }, { timeStart: 10, duration: 2 })).toBe(0);
  });

  it('returns 1 if event starts before previous', () => {
    expect(calculateDayOffset({ timeStart: 9, duration: 1 }, { timeStart: 10, duration: 2 })).toBe(1);
  });

  it('returns 1 if event starts at the same time as one before', () => {
    expect(calculateDayOffset({ timeStart: 10, duration: 1 }, { timeStart: 10, duration: 2 })).toBe(1);
  });

  it.each([
    ['23:00 to 00:00, then 23:55', 23, 1, 23 + 55 / 60, 0],
    ['20:00 to 02:00, then 21:00', 20, 6, 21, 0],
    ['20:00 to 02:00, then 01:00', 20, 6, 1, 1],
    ['20:00 to 02:00, then 09:00', 20, 6, 9, 1],
  ])('an event is on the day it starts, wherever the one before it ends: %s', (_, start, duration, next, days) => {
    const previous = { timeStart: start * MILLIS_PER_HOUR, duration: duration * MILLIS_PER_HOUR };
    expect(calculateDayOffset({ timeStart: next * MILLIS_PER_HOUR, duration: 1 }, previous)).toBe(days);
  });
});
