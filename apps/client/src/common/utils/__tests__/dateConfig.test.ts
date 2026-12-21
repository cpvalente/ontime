import { formatLastModified, millisToDelayString } from '../dateConfig';

describe('millisToDelayString()', () => {
  it('returns null for null values', () => {
    expect(millisToDelayString(null)).toBe('');
  });
  it('returns null 0', () => {
    expect(millisToDelayString(0)).toBe('');
  });
  describe('converts values in seconds', () => {
    it('shows a simple string with value in seconds', () => {
      expect(millisToDelayString(10000)).toBe('+10 sec');
    });
    it('... and its negative counterpart', () => {
      expect(millisToDelayString(-10000)).toBe('-10 sec');
    });

    const underAMinute = [1, 500, 1000, 6000, 55000, 59999];
    underAMinute.forEach((value) => {
      it(`handles ${value}`, () => {
        expect(millisToDelayString(value)?.endsWith('sec')).toBe(true);
      });
    });
  });

  describe('converts values in minutes', () => {
    it('shows a simple string with value in minutes', () => {
      expect(millisToDelayString(720000)).toBe('+12 min');
    });
    it('... and its negative counterpart', () => {
      expect(millisToDelayString(-720000)).toBe('-12 min');
    });
    it('shows a simple string with value in minutes and seconds', () => {
      expect(millisToDelayString(630000)).toBe('+00:10:30');
    });
    it('... and its negative counterpart', () => {
      expect(millisToDelayString(-630000)).toBe('-00:10:30');
    });

    const underAnHour = [60000, 360000, 720000];
    underAnHour.forEach((value) => {
      it(`handles ${value}`, () => {
        expect(millisToDelayString(value)?.endsWith('min')).toBe(true);
      });
    });
  });

  describe('converts values with full time string', () => {
    it('positive added time', () => {
      expect(millisToDelayString(45015000)).toBe('+12:30:15');
    });
    it('negative added time', () => {
      expect(millisToDelayString(-45015000)).toBe('-12:30:15');
    });
  });
});

describe('formatLastModified()', () => {
  // local times, so the calendar day is the same wherever the test runs
  const now = new Date(2026, 11, 21, 20, 15);

  it('says today, with the time', () => {
    expect(formatLastModified(new Date(2026, 11, 21, 19, 39, 50), now, 'en-GB')).toBe('Today 19:39');
  });

  it('says yesterday, with the time, even less than a day ago', () => {
    expect(formatLastModified(new Date(2026, 11, 20, 23, 6), now, 'en-GB')).toBe('Yesterday 23:06');
  });

  it('gives the day and month, with the time, earlier this year', () => {
    expect(formatLastModified(new Date(2026, 11, 14, 21, 28), now, 'en-GB')).toBe('14 Dec 21:28');
  });

  it('gives the full date, without the time, before this year', () => {
    expect(formatLastModified(new Date(2025, 2, 3, 9, 0), now, 'en-GB')).toBe('3 Mar 2025');
  });

  it('takes an ISO date', () => {
    expect(formatLastModified(new Date(2026, 11, 21, 8, 5).toISOString(), now, 'en-GB')).toBe('Today 08:05');
  });
});
