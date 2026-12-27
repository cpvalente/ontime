import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, MILLIS_PER_SECOND } from './conversionUtils';
import { parseTimeInput } from './parseTimeInput';

describe('parseTimeInput()', () => {
  it.each([
    ['0', 0],
    [' 10:30 ', 10.5 * MILLIS_PER_HOUR],
    [':10', 10 * MILLIS_PER_MINUTE],
    ['1h30m', 90 * MILLIS_PER_MINUTE],
    ['10min', 10 * MILLIS_PER_MINUTE],
    ['5 m', 5 * MILLIS_PER_MINUTE],
    ['2hr', 2 * MILLIS_PER_HOUR],
    ['1h 30', 90 * MILLIS_PER_MINUTE],
    ['1h30s', MILLIS_PER_HOUR + 30 * MILLIS_PER_SECOND],
    ['6p', 18 * MILLIS_PER_HOUR],
    ['9:30 PM', 21.5 * MILLIS_PER_HOUR],
  ])('reads %j', (text, expected) => {
    expect(parseTimeInput(text)).toBe(expected);
  });

  it.each(['', 'abc', 'p', 'prev', 'p+15m', '+15m', '-5m', '1h30x', '1.5h', 'hms1', '–'])(
    '%j is not a time',
    (text) => {
      expect(parseTimeInput(text)).toBeNull();
    },
  );
});
