import type { OntimeEvent, RuntimeStore } from 'ontime-types';
import { MILLIS_PER_HOUR } from 'ontime-utils';

import { getCurrentDay } from '../currentDay';

const hour = MILLIS_PER_HOUR;

function dayAt(
  clock: number,
  event: { timeStart: number; dayOffset: number } | null,
  currentDay: number | null = null,
) {
  return getCurrentDay({
    clock,
    eventNow: event && ({ ...event, delay: 0 } as OntimeEvent),
    rundown: { currentDay } as RuntimeStore['rundown'],
  });
}

describe('getCurrentDay()', () => {
  it('is the day of the rundown while it plays', () => {
    expect(dayAt(1 * hour, { timeStart: 23 * hour, dayOffset: 0 }, 1)).toBe(1);
  });

  it('is the first day when nothing is loaded', () => {
    expect(dayAt(1 * hour, null)).toBe(0);
  });

  it('is the day of an event which is loaded but not started', () => {
    expect(dayAt(0.5 * hour, { timeStart: 0.25 * hour, dayOffset: 1 })).toBe(1);
  });

  it('is the day before a loaded event which starts after midnight', () => {
    expect(dayAt(23.5 * hour, { timeStart: 0.25 * hour, dayOffset: 1 })).toBe(0);
  });

  it('does not read an event loaded in the morning for tonight as missed', () => {
    expect(dayAt(9 * hour, { timeStart: 22 * hour, dayOffset: 0 })).toBe(0);
  });
});
