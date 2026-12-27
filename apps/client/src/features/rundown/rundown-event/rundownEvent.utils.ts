import type { Maybe, OntimeGroup } from 'ontime-types';

import { formatDuration, formatTime, normaliseWallClock } from '../../../common/utils/time';

/** A time of day, always in full so that the times of a column line up */
export function formatRowTime(time: number): string {
  return formatTime(time, { format12: 'hh:mm:ss a', format24: 'HH:mm:ss' });
}

/** The start of an event with its delay, which may move it to another day */
export function formatDelayedStart(timeStart: number, delay: number): string {
  return formatRowTime(normaliseWallClock(timeStart + delay));
}

export function formatGap(gap: number) {
  if (gap === 0) {
    return;
  }

  return `${formatDuration(Math.abs(gap), false)} ${gap < 0 ? 'overlap' : 'gap'}`;
}

/** How many automations an event triggers, and whether they are turned off in the settings */
export function getAutomationsLabel(triggers: number, automationsEnabled?: boolean): string {
  const label = `${triggers} ${triggers === 1 ? 'automation' : 'automations'}`;
  return automationsEnabled === false ? `${label}, turned off` : label;
}

export type GroupDurationFit = 'increase' | 'decrease' | null;

/**
 * How an event should change for its group to meet the group target duration
 */
export function getGroupDurationFit(group: Maybe<OntimeGroup>): GroupDurationFit {
  if (!group || group.targetDuration === null || group.duration === group.targetDuration) return null;
  return group.targetDuration > group.duration ? 'increase' : 'decrease';
}
