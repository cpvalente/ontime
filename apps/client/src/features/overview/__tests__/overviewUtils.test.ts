import { OntimeGroup, RundownEntries, SupportedEntry } from 'ontime-types';
import { MILLIS_PER_HOUR, dayInMs } from 'ontime-utils';

import { calculateEndAndDaySpan, getPlannedGroupEnd } from '../overview.utils';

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

test('getPlannedGroupEnd() is the end of the last event which plays, on its day', () => {
  const hour = MILLIS_PER_HOUR;
  const entries = {
    long: { type: SupportedEntry.Event, skip: false, timeStart: hour, duration: 2 * hour, dayOffset: 1 },
    // overlaps the one before, so it adds nothing to the duration of the group
    within: { type: SupportedEntry.Event, skip: false, timeStart: 1.5 * hour, duration: hour, dayOffset: 1 },
    last: { type: SupportedEntry.Event, skip: false, timeStart: 3 * hour, duration: hour, dayOffset: 1 },
    skipped: { type: SupportedEntry.Event, skip: true, timeStart: 5 * hour, duration: hour, dayOffset: 1 },
  } as unknown as RundownEntries;
  const group = { entries: ['long', 'within', 'last', 'skipped'], duration: 2 * hour } as OntimeGroup;
  expect(getPlannedGroupEnd(group, entries)).toBe(dayInMs + 4 * hour);
  expect(getPlannedGroupEnd({ ...group, entries: ['skipped'] }, entries)).toBeNull();
});
