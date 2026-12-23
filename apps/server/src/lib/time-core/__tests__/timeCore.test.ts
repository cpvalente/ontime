import { Day, Duration, Instant, TimeOfDay } from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, millisToString } from 'ontime-utils';

import * as timeCore from '../timeCore.js';

beforeAll(() => {
  vi.useFakeTimers();
});

afterAll(() => {
  vi.useRealTimers();
});

// TZ is set to Europe/Copenhagen in vitest.global-setup.ts
// Copenhagen is UTC+1 (CET) in winter and UTC+2 (CEST) in summer

describe('toTimeofDay() converts an instant to local milliseconds since midnight', () => {
  const testTimes = [
    { time: '2025-01-15T08:30:00Z', local: '09:30:00', label: 'winter morning' },
    { time: '2025-06-15T14:00:00Z', local: '16:00:00', label: 'summer afternoon' },
  ];

  test.each(testTimes)('produces the correct local time for $label ($time)', ({ time, local }) => {
    vi.setSystemTime(time);

    const result = timeCore.toTimeOfDay(timeCore.now());
    expect(millisToString(result)).toBe(local);
  });

  describe('handles DST transitions in Europe/Copenhagen', () => {
    it('produces CEST time just after spring forward', () => {
      // UTC 01:00:00 → Copenhagen CEST (UTC+2) → local 03:00:00
      // 02:00 local does not exist, clocks skip to 03:00
      vi.setSystemTime('2025-03-30T01:00:00Z');

      const result = timeCore.toTimeOfDay(timeCore.now());
      expect(millisToString(result)).toBe('03:00:00');
    });

    it('produces CET time just after fall back', () => {
      // UTC 01:00:00 → Copenhagen CET (UTC+1) → local 02:00:00
      vi.setSystemTime('2025-10-26T01:00:00Z');

      const result = timeCore.toTimeOfDay(timeCore.now());
      expect(millisToString(result)).toBe('02:00:00');
    });
  });
});

describe('instantOnDay() places a time of day on the local calendar', () => {
  it('finds the local midnight of an instant', () => {
    const instant = new Date(2026, 0, 1, 23, 50).getTime() as Instant;
    expect(timeCore.instantOnDay(instant, 0 as Day, 0 as TimeOfDay)).toBe(new Date(2026, 0, 1).getTime());
  });

  it('counts calendar days from the given instant, back and forward', () => {
    const dayOf = new Date(2026, 0, 1, 10, 0).getTime() as Instant;
    const clock = (9 * MILLIS_PER_HOUR) as TimeOfDay;
    expect(timeCore.instantOnDay(dayOf, -1 as Day, clock)).toBe(new Date(2025, 11, 31, 9, 0).getTime());
    expect(timeCore.instantOnDay(dayOf, 2 as Day, clock)).toBe(new Date(2026, 0, 3, 9, 0).getTime());
  });

  // Europe/Copenhagen springs forward at 02:00 on 2026-03-29
  it('keeps the time of day when a DST change falls between the days', () => {
    const dayOf = new Date(2026, 2, 28).getTime() as Instant;
    const clock = (9 * MILLIS_PER_HOUR) as TimeOfDay;
    expect(timeCore.instantOnDay(dayOf, 1 as Day, clock)).toBe(new Date(2026, 2, 29, 9, 0).getTime());
  });

  // Europe/Copenhagen falls back at 03:00 on 2026-10-25, that day lasts 25 hours
  it('keeps the time of day across a fall back, a day apart is then 25 hours', () => {
    const dayOf = new Date(2026, 9, 24, 12, 0).getTime() as Instant;
    const clock = (9 * MILLIS_PER_HOUR) as TimeOfDay;
    const before = timeCore.instantOnDay(dayOf, 0 as Day, clock);
    const after = timeCore.instantOnDay(dayOf, 1 as Day, clock);
    expect(after).toBe(new Date(2026, 9, 25, 9, 0).getTime());
    expect(after - before).toBe(25 * MILLIS_PER_HOUR);
  });
});

describe('instantOnDay() places a time the clock skips when it springs forward', () => {
  // Europe/Copenhagen springs forward from 02:00 to 03:00 on 2026-03-29
  it.each([
    ['02:00', 2 * MILLIS_PER_HOUR],
    ['02:30', 2.5 * MILLIS_PER_HOUR],
    ['02:59:30', 3 * MILLIS_PER_HOUR - 30_000],
  ])('%s', (_, clock) => {
    const dayOf = new Date(2026, 2, 29).getTime() as Instant;
    expect(timeCore.instantOnDay(dayOf, 0 as Day, clock as TimeOfDay)).toBe(new Date(2026, 2, 29, 3, 0).getTime());
  });
});

describe('wallTimeSince() measures on the local wall clock', () => {
  it('is the real time between instants without a DST change', () => {
    const since = new Date(2026, 0, 1, 23, 50).getTime() as Instant;
    const now = new Date(2026, 0, 3, 0, 10).getTime() as Instant;
    expect(timeCore.wallTimeSince(now, since)).toBe(now - since);
  });

  it('counts the hour skipped by spring forward', () => {
    const since = new Date(2026, 2, 29, 1, 30).getTime() as Instant;
    const now = new Date(2026, 2, 29, 3, 30).getTime() as Instant;
    expect(now - since).toBe(MILLIS_PER_HOUR);
    expect(timeCore.wallTimeSince(now, since)).toBe(2 * MILLIS_PER_HOUR);
  });

  it('does not count the hour repeated by fall back', () => {
    const since = new Date(2026, 9, 25, 1, 30).getTime() as Instant;
    const now = new Date(2026, 9, 25, 3, 30).getTime() as Instant;
    expect(now - since).toBe(3 * MILLIS_PER_HOUR);
    expect(timeCore.wallTimeSince(now, since)).toBe(2 * MILLIS_PER_HOUR);
  });
});

describe('timeSince() returns the duration elapsed since a past point', () => {
  it('measures elapsed time between two instants', () => {
    const start = 1000 as Instant;
    const end = 5000 as Instant;
    expect(timeCore.timeSince(end, start)).toBe(4000);
  });
});

describe('timeUntil() returns the duration until a future point', () => {
  it('measures time remaining until a future instant', () => {
    const current = 1000 as Instant;
    const target = 5000 as Instant;
    expect(timeCore.timeUntil(current, target)).toBe(4000);
  });
});

describe('addDuration() moves a point in time by a duration', () => {
  it('moves by the sum of multiple durations', () => {
    const instant = 1000 as Instant;
    const durations = [500, -300, 50] as Duration[];
    expect(timeCore.addDuration(instant, durations)).toBe(1250);
  });
});

describe('elapsedTime() calculates duration between two times of day', () => {
  it('calculates elapsed time on the same day', () => {
    const start = (10 * MILLIS_PER_HOUR) as TimeOfDay; // 10:00
    const clock = (10 * MILLIS_PER_HOUR + 30 * MILLIS_PER_MINUTE) as TimeOfDay; // 10:30
    expect(timeCore.elapsedTime(clock, start)).toBe(30 * MILLIS_PER_MINUTE);
  });

  it('calculates elapsed time when crossing midnight (overnight)', () => {
    const start = (23 * MILLIS_PER_HOUR + 50 * MILLIS_PER_MINUTE) as TimeOfDay; // 23:50
    const clock = (21 * MILLIS_PER_MINUTE) as TimeOfDay; // 00:21
    // From 23:50 to 00:21 = 31 minutes
    expect(timeCore.elapsedTime(clock, start)).toBe(31 * MILLIS_PER_MINUTE);
  });
});

describe('daysSinceStart() calculates full days elapsed since a start epoch', () => {
  it('returns 1 when crossing midnight once', () => {
    // Copenhagen is UTC+1 in winter, so 22:50 UTC = 23:50 local
    vi.setSystemTime('2025-01-15T22:50:00Z'); // 23:50 local
    const startEpoch = timeCore.now();

    vi.setSystemTime('2025-01-15T23:21:00Z'); // 00:21 local next day
    const currentEpoch = timeCore.now();

    expect(timeCore.daysSinceStart(startEpoch, currentEpoch)).toBe(1);
  });

  it('returns 2 when crossing midnight twice', () => {
    vi.setSystemTime('2025-01-15T10:00:00Z');
    const startEpoch = timeCore.now();

    vi.setSystemTime('2025-01-17T15:00:00Z'); // 2 days + 5 hours later
    const currentEpoch = timeCore.now();

    expect(timeCore.daysSinceStart(startEpoch, currentEpoch)).toBe(2);
  });

  describe('handles DST transitions in Europe/Copenhagen', () => {
    it('returns 1 when crossing midnight during spring forward (23h day)', () => {
      // 2025-03-30: clocks spring forward at 02:00 → 03:00 (23h day)
      // Start at 23:00 local on March 29 (22:00 UTC)
      vi.setSystemTime('2025-03-29T22:00:00Z'); // 23:00 local CET
      const startEpoch = timeCore.now();

      // Current at 01:00 local on March 30 (00:00 UTC, still before DST)
      // This is only 2 hours elapsed, but crosses midnight
      vi.setSystemTime('2025-03-30T00:00:00Z'); // 01:00 local CET
      const currentEpoch = timeCore.now();

      // Should be 1 day (crossed midnight) even though <24h elapsed
      expect(timeCore.daysSinceStart(startEpoch, currentEpoch)).toBe(1);
    });

    it('returns 0 when same calendar day spans 25h during fall back', () => {
      // 2025-10-26: clocks fall back at 03:00 → 02:00 (25h day)
      // Start at 01:00 local on October 26 (23:00 UTC Oct 25, CEST still)
      vi.setSystemTime('2025-10-25T23:00:00Z'); // 01:00 local CEST on Oct 26
      const startEpoch = timeCore.now();

      // Current at 23:00 local on October 26 (22:00 UTC, now CET)
      // This is 23 hours elapsed, but same calendar day
      vi.setSystemTime('2025-10-26T22:00:00Z'); // 23:00 local CET on Oct 26
      const currentEpoch = timeCore.now();

      // Should be 0 days (same calendar day) even though 23h elapsed
      expect(timeCore.daysSinceStart(startEpoch, currentEpoch)).toBe(0);
    });
  });
});
