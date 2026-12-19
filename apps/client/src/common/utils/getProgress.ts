import { MaybeNumber } from 'ontime-types';

import { clamp } from './math';

/**
 * Returns completion percentage of a progress bar
 * This code assumes the current time and duration have addedTime already applied
 */
export function getProgress(current: MaybeNumber, duration: MaybeNumber) {
  if (current === null || duration === null) {
    return 0;
  }

  if (current <= 0) {
    return 100;
  }

  if (current >= duration) {
    return 0;
  }

  return clamp(((duration - current) / duration) * 100, 0, 100);
}

/** A bar this many pixels wide, eg: across a 4K display, shows each step as its own pixel */
const visibleProgressSteps = 4000;

/**
 * Time a countdown of the given duration takes to move its progress by one visible step
 * Redrawing more often changes nothing on screen
 */
export function getProgressStepMs(duration: MaybeNumber): number {
  if (duration === null || duration <= 0) {
    return 0;
  }
  return duration / visibleProgressSteps;
}
