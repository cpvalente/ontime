import { type EntryId, type OntimeEvent, type RundownEntries, isOntimeGroup } from 'ontime-types';
import { MILLIS_PER_MINUTE, getGroupFitDuration } from 'ontime-utils';

import { formatDuration, formatScheduleTime, formatTime, normaliseWallClock } from '../../../common/utils/time';

/** A time of day, always in full so that the times of a column line up */
export function formatRowTime(time: number): string {
  return formatTime(time);
}

/** A time of day in a text, with seconds only when it has some */
export function formatShortTime(time: number): string {
  return time % MILLIS_PER_MINUTE === 0 ? formatScheduleTime(time) : formatRowTime(time);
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

export type GroupDurationFit = 'increase' | 'decrease' | 'impossible' | null;

/**
 * How an event should change for its group to meet the target duration, null when there is nothing to meet
 */
export function getGroupDurationFit(
  event: OntimeEvent,
  entries: RundownEntries,
  flatOrder: EntryId[],
): GroupDurationFit {
  const group = event.parent ? entries[event.parent] : null;
  if (!isOntimeGroup(group) || group.targetDuration === null || group.targetDuration === group.duration) return null;
  const duration = getGroupFitDuration(event.id, group, entries, flatOrder);
  if (duration === null) return 'impossible';
  return duration > event.duration ? 'increase' : 'decrease';
}
