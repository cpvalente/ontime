import { EndAction, type Maybe, type OntimeGroup, type RundownEntries, TimerType, isOntimeEvent } from 'ontime-types';
import { MILLIS_PER_MINUTE, dayInMs, millisToString, removeLeadingZero } from 'ontime-utils';

import { formatDuration, formatTime, normaliseWallClock } from '../../../common/utils/time';

const withoutSeconds = { format12: 'hh:mm a', format24: 'HH:mm' };

/** A time of day, with seconds only if it has any */
export function formatRowTime(time: number): string {
  return time % MILLIS_PER_MINUTE === 0 ? formatTime(time, withoutSeconds) : formatTime(time);
}

/** The start of an event with its delay, which may move it to another day */
export function formatDelayedStart(timeStart: number, delay: number): string {
  return formatRowTime(normaliseWallClock(timeStart + delay));
}

/** A duration without the leading zeros, eg: 1:00:00, 40:00 or 5:00 */
export function formatRowDuration(duration: number): string {
  return removeLeadingZero(millisToString(duration)).replace(/^0(?=\d)/, '');
}

/** Whether a time of the rundown shows seconds, which needs wider columns */
export function hasTimesWithSeconds(entries: RundownEntries): boolean {
  return Object.values(entries).some(
    (entry) =>
      isOntimeEvent(entry) &&
      [entry.timeStart, entry.timeEnd, entry.delay].some((time) => time % MILLIS_PER_MINUTE !== 0),
  );
}

export function formatGap(gap: number) {
  if (gap === 0) {
    return;
  }

  return `${formatDuration(Math.abs(gap), false)} ${gap < 0 ? 'overlap' : 'gap'}`;
}

interface EventSettings {
  skip: boolean;
  timeStart: number;
  duration: number;
  countToEnd: boolean;
  endAction: EndAction;
  timerType: TimerType;
  triggers: number;
  automationsEnabled?: boolean;
}

/**
 * What an event does different from the default, in words
 */
export function getEventSettings(event: EventSettings): string[] {
  const settings: string[] = [];
  if (event.skip) settings.push('Skipped');
  if (isOverMidnight(event)) settings.push('Over midnight');
  if (event.countToEnd) settings.push('Counts to end');
  if (event.timerType === TimerType.CountUp) settings.push('Counts up');
  if (event.timerType === TimerType.Clock) settings.push('Shows the clock');
  if (event.timerType === TimerType.None) settings.push('Shows no timer');
  if (event.endAction === EndAction.LoadNext) settings.push('Loads next');
  if (event.endAction === EndAction.PlayNext) settings.push('Plays next');
  if (event.triggers > 0) {
    const label = `${event.triggers} ${event.triggers === 1 ? 'automation' : 'automations'}`;
    settings.push(event.automationsEnabled === false ? `${label}, turned off` : label);
  }
  return settings;
}

export function isOverMidnight({ timeStart, duration }: { timeStart: number; duration: number }): boolean {
  return timeStart + duration > dayInMs;
}

export type GroupDurationFit = 'increase' | 'decrease' | null;

/**
 * How an event should change for its group to meet the group target duration
 */
export function getGroupDurationFit(group: Maybe<OntimeGroup>): GroupDurationFit {
  if (!group || group.targetDuration === null || group.duration === group.targetDuration) return null;
  return group.targetDuration > group.duration ? 'increase' : 'decrease';
}
