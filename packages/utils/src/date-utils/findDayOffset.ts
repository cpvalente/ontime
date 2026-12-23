import type { Day } from 'ontime-types';

import { MILLIS_PER_HOUR } from './conversionUtils.js';

/**
 * Finds the day offset relative to an event start: the day which puts the clock closest to it
 * Used when playback starts, where nothing else says which day it is
 */
export function findDayOffset(plannedStart: number, clock: number): Day {
  const distance = clock - plannedStart;
  if (distance >= 12 * MILLIS_PER_HOUR) return -1 as Day;
  if (distance < -12 * MILLIS_PER_HOUR) return 1 as Day;
  return 0 as Day;
}
