import { OntimeEvent, OntimeGroup, RundownEntries, SupportedEntry } from 'ontime-types';
import { MILLIS_PER_HOUR, dayInMs } from 'ontime-utils';

import { calculateEndAndDaySpan, getPlannedGroupEnd, getTimeLeftInGroup } from '../overview.utils';

describe('calculateEndAndDaySpan', () => {
  it('should return [null, 0] when end is null', () => {
    const result = calculateEndAndDaySpan(null);
    expect(result).toEqual([null, 0]);
  });

  it('should return [end, 0] when end is less than or equal to dayInMs', () => {
    const end = dayInMs / 2;
    const result = calculateEndAndDaySpan(end);
    expect(result).toEqual([end, 0]);
  });

  it('should return [end % dayInMs, Math.floor(end / dayInMs)] when end is greater than dayInMs', () => {
    const end = dayInMs * 1.5;
    const result = calculateEndAndDaySpan(end);
    expect(result).toEqual([end % dayInMs, Math.floor(end / dayInMs)]);
  });
});

describe('getPlannedGroupEnd()', () => {
  const group = { entries: ['skipped', 'a'], duration: MILLIS_PER_HOUR } as OntimeGroup;
  const event = { type: SupportedEntry.Event, timeStart: MILLIS_PER_HOUR, dayOffset: 1, skip: false } as OntimeEvent;
  const skipped = { ...event, timeStart: 0, dayOffset: 0, skip: true };

  it('counts from the day of the first playable event', () => {
    expect(getPlannedGroupEnd(group, { skipped, a: event } as RundownEntries)).toBe(dayInMs + 2 * MILLIS_PER_HOUR);
  });

  it('has no end when nothing in the group plays', () => {
    expect(getPlannedGroupEnd(group, { skipped } as RundownEntries)).toBeNull();
  });
});

describe('getTimeLeftInGroup()', () => {
  it('counts from the actual start, also when it was before midnight', () => {
    expect(getTimeLeftInGroup(9 * MILLIS_PER_HOUR, 3 * MILLIS_PER_HOUR, 10 * MILLIS_PER_HOUR)).toBe(
      2 * MILLIS_PER_HOUR,
    );
    expect(getTimeLeftInGroup(23 * MILLIS_PER_HOUR, 3 * MILLIS_PER_HOUR, 0)).toBe(2 * MILLIS_PER_HOUR);
  });
});
