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
  it('formats durations correctly', () => {
    expect(formatDuration(0)).toBe('0m');
    expect(formatDuration(-5000)).toBe('0m');
    expect(formatDuration(MILLIS_PER_MINUTE)).toBe('1m');
    expect(formatDuration(6 * MILLIS_PER_MINUTE + 11 * MILLIS_PER_SECOND)).toBe('6m');
    expect(formatDuration(MILLIS_PER_MINUTE * 10)).toBe('10m');
    expect(formatDuration(MILLIS_PER_MINUTE * 10 + 100)).toBe('10m');
    expect(formatDuration(MILLIS_PER_MINUTE * 10 - 100)).toBe('9m');
    expect(formatDuration(2 * MILLIS_PER_HOUR + 6 * MILLIS_PER_MINUTE)).toBe('2h6m');
    expect(formatDuration(2 * MILLIS_PER_HOUR + 6 * MILLIS_PER_MINUTE + 45 * MILLIS_PER_SECOND, false)).toBe('2h6m45s');
    expect(formatDuration(599702, false)).toBe('9m59s');
  });
  it('formats durations differently with and without seconds', () => {
    expect(formatDuration(0, false)).toBe('0m');
    expect(formatDuration(0, true)).toBe('0m');
    expect(formatDuration(30 * MILLIS_PER_SECOND, false)).toBe('30s');
    expect(formatDuration(30 * MILLIS_PER_SECOND, true)).toBe('');
    expect(formatDuration(2 * MILLIS_PER_HOUR + 30 * MILLIS_PER_SECOND, false)).toBe('2h30s');
    expect(formatDuration(2 * MILLIS_PER_HOUR + 30 * MILLIS_PER_SECOND, true)).toBe('2h');
    expect(formatDuration(2 * MILLIS_PER_HOUR + 10 * MILLIS_PER_MINUTE + 30 * MILLIS_PER_SECOND, false)).toBe(
      '2h10m30s',
    );
    expect(formatDuration(2 * MILLIS_PER_HOUR + 10 * MILLIS_PER_MINUTE + 30 * MILLIS_PER_SECOND, true)).toBe('2h10m');
  });
});

describe('formatTimeUntil()', () => {
  it('counts the seconds only in the last minutes', () => {
    expect(formatTimeUntil(5 * MILLIS_PER_MINUTE + 30 * MILLIS_PER_SECOND)).toBe('5m30s');
    expect(formatTimeUntil(90 * MILLIS_PER_MINUTE + 30 * MILLIS_PER_SECOND)).toBe('1h30m');
  });
});
