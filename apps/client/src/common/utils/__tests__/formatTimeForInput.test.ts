// @vitest-environment happy-dom
import { MILLIS_PER_HOUR, MILLIS_PER_SECOND, parseUserTime } from 'ontime-utils';
import { afterEach, expect, it } from 'vitest';

import { formatTimeForInput } from '../time';

afterEach(() => window.history.replaceState(null, '', '/'));

it.each(['hh:mm', 'HH:mm', 'mm'])('keeps the whole time in a field while the URL shows times as %s', (timeformat) => {
  window.history.replaceState(null, '', `/cuesheet?timeformat=${timeformat}`);
  const time = 15 * MILLIS_PER_HOUR + 30 * MILLIS_PER_SECOND;
  expect(parseUserTime(formatTimeForInput(time))).toBe(time);
});
