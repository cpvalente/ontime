import type { RuntimeStore } from 'ontime-types';
import { findDayOffset, getDelayedStart } from 'ontime-utils';

/**
 * The rundown day the clock is on
 * Before playback starts there is none, so we take the day of the loaded event, or the day before if it is tomorrow.
 * A loaded event which is far ahead is later today, we never read it as missed.
 */
export function getCurrentDay({
  clock,
  eventNow,
  rundown,
}: Pick<RuntimeStore, 'clock' | 'eventNow' | 'rundown'>): number {
  if (rundown.currentDay !== null) return rundown.currentDay;
  if (eventNow === null) return 0;
  return eventNow.dayOffset + Math.min(findDayOffset(getDelayedStart(eventNow), clock), 0);
}
