import { MaybeNumber, OntimeEvent, TimeField, TimeStrategy } from 'ontime-types';
import { calculateDuration, calculateEnd } from 'ontime-utils';

import { getTimePatch } from '../../../hooks/entryAction.utils';
import { formatDuration, formatTimeForInput } from '../../../utils/time';

export type ScheduledTimes = Pick<OntimeEvent, 'timeStart' | 'duration' | 'timeStrategy'>;

/** Tells which time gets locked and what it does to the other one, null when the timer strategy stays the same */
export function getStrategyNote(
  { timeStart, duration, timeStrategy }: ScheduledTimes,
  field: TimeField,
  value: MaybeNumber,
): string | null {
  const patch = getTimePatch(field, value);
  if (patch.timeStrategy === undefined || patch.timeStrategy === timeStrategy) return null;

  if (patch.timeStrategy === TimeStrategy.LockEnd) {
    if (patch.timeEnd === undefined) return 'Locks the end';
    const newDuration = calculateDuration(timeStart, patch.timeEnd);
    return newDuration === duration
      ? 'Locks the end'
      : `Locks the end, duration becomes ${formatDuration(newDuration, false)}`;
  }

  if (patch.duration === undefined || patch.duration === duration) return 'Locks the duration';
  return `Locks the duration, end becomes ${formatTimeForInput(calculateEnd(timeStart, patch.duration))}`;
}
