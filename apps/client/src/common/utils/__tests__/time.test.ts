import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, MILLIS_PER_SECOND } from 'ontime-utils';

import { URL_PRESETS } from '../../api/constants';
import { ontimeQueryClient } from '../../queryClient';
import {
  formatDuration,
  formatScheduleTime,
  formatTime,
  formatTimeUntil,
  nowInMillis,
  removeSecondsFromFormat,
} from '../time';

describe('nowInMillis()', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should return the current time in milliseconds', () => {
    const mockDate = new Date(2022, 1, 1, 13, 0, 0); // This date corresponds to 13:00:00
    const expectedMillis = 13 * 60 * 60 * 1000;
    vi.useFakeTimers();
    vi.setSystemTime(mockDate);

    const result = nowInMillis();

    expect(result).toBe(expectedMillis);
  });
});

describe('formatTime()', () => {
  it('parses 24h strings', () => {
    const ms = 13 * 60 * 60 * 1000;
    const time = formatTime(ms, { format12: 'hh:mm:ss', format24: 'HH:mm:ss' }, (_format12, format24) => format24);
    expect(time).toStrictEqual('13:00:00');
  });

  it('parses same string in 12h strings', () => {
    const ms = 13 * 60 * 60 * 1000;
    const time = formatTime(ms, { format12: 'hh:mm:ss a', format24: 'HH:mm:ss' }, (format12, _format24) => format12);
    expect(time).toStrictEqual('01:00:00 PM');
  });

  it('handles null times', () => {
    const ms = null;
    const time = formatTime(ms);
    expect(time).toStrictEqual('...');
  });

  it('handles negative times', () => {
    const ms = 1 * 60 * 60 * 1000;
    const time = formatTime(-ms, { format12: 'hh:mm a', format24: 'HH:mm' }, (_format12, format24) => format24);
    expect(time).toStrictEqual('-01:00');
  });
});

describe('formatScheduleTime()', () => {
  const time = 13 * MILLIS_PER_HOUR + 5 * MILLIS_PER_MINUTE + 9 * MILLIS_PER_SECOND;

  afterEach(() => {
    window.history.replaceState(null, '', '/');
    ontimeQueryClient.removeQueries({ queryKey: URL_PRESETS });
  });

  it('follows the format of the view without its seconds', () => {
    window.history.replaceState(null, '', '/backstage?timeformat=hh:mm:ss a');
    expect(formatTime(time)).toBe('01:05:09 PM');
    expect(formatScheduleTime(time)).toBe('01:05 PM');
  });

  it('follows the format of a locked preset, which is not in the URL', () => {
    ontimeQueryClient.setQueryData(URL_PRESETS, [{ alias: 'foyer', enabled: true, search: 'timeformat=h:mm a' }]);
    window.history.replaceState(null, '', '/preset/foyer');
    expect(formatScheduleTime(time)).toBe('1:05 PM');
    // a cloud stage serves the views below a prefix
    window.history.replaceState(null, '', '/client-hash/preset/Foyer');
    expect(formatScheduleTime(time)).toBe('1:05 PM');
  });

  it('shows a time before midnight as a time of day', () => {
    expect(formatScheduleTime(-5 * MILLIS_PER_MINUTE)).toBe('23:55');
  });

  it.each([
    ['HH:mm:ss', 'HH:mm'],
    ['h:mm:ss a', 'h:mm a'],
    ['HH:mm:ss.S', 'HH:mm'],
    ['HH:mm', 'HH:mm'],
  ])('removes the seconds from %s', (format, expected) => {
    expect(removeSecondsFromFormat(format)).toBe(expected);
  });
});

describe('formatDuration()', () => {
  const [second, minute, hour] = [MILLIS_PER_SECOND, MILLIS_PER_MINUTE, MILLIS_PER_HOUR];

  it.each([
    [0, '0m'],
    [-5 * second, '0m'],
    [45 * second, '45s'],
    [9 * minute + 5 * second, '9m 05s'],
    [2 * hour + 6 * minute, '2h 06m'],
    [2 * hour + 30 * second, '2h 30s'],
  ])('writes %i as %s', (duration, expected) => {
    expect(formatDuration(duration, false)).toBe(expected);
  });

  it('shows the seconds of what is shorter than a minute, also when they are hidden', () => {
    expect(formatDuration(30 * second)).toBe('30s');
    expect(formatDuration(6 * minute + 11 * second)).toBe('6m');
  });

  it('changes with the timer, which rounds up to the second', () => {
    expect(formatDuration(59.5 * second, false)).toBe('1m');
  });
});

describe('formatTimeUntil()', () => {
  it.each([
    [60 * MILLIS_PER_MINUTE, '1h 00m'],
    [10 * MILLIS_PER_MINUTE, '10m'],
    [9 * MILLIS_PER_MINUTE, '9m 00s'],
  ])('counts %i as %s, with seconds in the last ten minutes', (time, expected) => {
    expect(formatTimeUntil(time)).toBe(expected);
  });
});
