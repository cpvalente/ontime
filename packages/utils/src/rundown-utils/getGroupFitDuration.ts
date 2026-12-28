import { EntryId, OntimeGroup, RundownEntries, isOntimeEvent } from 'ontime-types';

import { maxDuration } from '../date-utils/conversionUtils.js';
import { calculateEnd } from '../validate-times/validateTimes.js';
import { getGroupSpan } from './getGroupSpan.js';
import { placeWithChange } from './placeWithChange.js';

/**
 * The duration an event needs for its group to meet the target duration
 * @returns null when there is nothing to change, or when changing this event cannot meet the target
 */
export function getGroupFitDuration(
  eventId: EntryId,
  group: OntimeGroup,
  entries: RundownEntries,
  flatOrder: EntryId[],
): number | null {
  const event = entries[eventId];
  // the end of a count to end event is a deadline
  if (!isOntimeEvent(event) || event.countToEnd) return null;
  if (group.targetDuration === null || group.targetDuration === group.duration) return null;

  const duration = event.duration + group.targetDuration - group.duration;
  if (duration < 0 || duration > maxDuration) return null;

  const patch = { id: eventId, duration, timeEnd: calculateEnd(event.timeStart, duration) };
  const placed = placeWithChange(patch, entries, flatOrder);
  if (!placed) return null;

  const groupEvents = group.entries.flatMap((id) => placed[id] ?? []);
  return getGroupSpan(groupEvents).duration === group.targetDuration ? duration : null;
}
