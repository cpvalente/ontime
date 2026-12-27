import type { MaybeNumber } from 'ontime-types';

import { parseUserTime } from './parseUserTime.js';

/** digits with separators, and am or pm at the end, eg: 10:30 or 6p */
const clockText = /^[\s:.,]*\d[\d\s:.,]*(?:[ap]m?)?$/;
/** whole numbers with their units, the last one can go without, eg: 1h30m, 5 min or 1h 30 */
const unitText = /^(?:\d+\s*(?:h(?:rs?)?|m(?:ins?)?|s(?:ecs?)?)\s*)+(?:\d+)?$/;

/**
 * Reads the time a user typed in a field, null when the text is not a time
 * parseUserTime() reads any text as a time, eg: abc as midnight and 5 m as five hours
 */
export function parseTimeInput(text: string): MaybeNumber {
  const trimmed = text.trim().toLowerCase();
  if (clockText.test(trimmed)) return parseUserTime(trimmed);
  if (unitText.test(trimmed)) return parseUserTime(normaliseUnits(trimmed));
  return null;
}

/** Writes units the one way parseUserTime() reads right, eg: 1h30sec as 1h 30s and 1 h 30 as 1h30 */
function normaliseUnits(text: string): string {
  return text
    .replace(/(\d)\s*([hms])[a-z]*\s*/g, '$1$2 ')
    .trim()
    .replace(/ (\d+)$/, '$1');
}
