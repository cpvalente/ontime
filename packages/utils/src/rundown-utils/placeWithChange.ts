import {
  EntryId,
  OntimeEvent,
  PatchWithId,
  PlayableEvent,
  RundownEntries,
  TimeStrategy,
  isOntimeEvent,
  isPlayableEvent,
} from 'ontime-types';

import { dayInMs } from '../date-utils/conversionUtils.js';
import { getLinkedTimes } from '../validate-times/validateTimes.js';
import { placeEvent, startPosition } from './placeEvent.js';

/**
 * Places the playable events of a rundown with a change to the times of one, as the server would
 * @param dayShift - days which the event, and all after it, should move by
 * @returns null when the change would move an event to any other day, or the end of another event which has to stay
 */
export function placeWithChange(
  patch: PatchWithId<OntimeEvent>,
  entries: RundownEntries,
  flatOrder: EntryId[],
  dayShift = 0,
): Record<EntryId, PlayableEvent> | null {
  const placedEvents: Record<EntryId, PlayableEvent> = {};
  let position = startPosition;
  let expectedShift = 0;

  for (const id of flatOrder) {
    const entry = entries[id];
    if (!isOntimeEvent(entry) || !isPlayableEvent(entry)) continue;

    const isChanged = id === patch.id;
    if (isChanged) expectedShift = dayShift;
    const placed: PlayableEvent = isChanged ? { ...entry, ...patch, skip: false } : { ...entry };
    if (placed.linkStart && position.previousEvent) {
      Object.assign(placed, getLinkedTimes(placed, position.previousEvent));
    }
    position = placeEvent(position, placed);

    if (placed.dayOffset !== entry.dayOffset + expectedShift) return null;
    // a linked event which would start after its locked end runs until the next day
    const isEndFixed = entry.countToEnd || entry.timeStrategy === TimeStrategy.LockEnd;
    if (!isChanged && isEndFixed && getEnd(placed) !== getEnd(entry) + expectedShift * dayInMs) return null;

    placedEvents[id] = placed;
  }

  return placedEvents;
}

/** counted over days, as the end of an event is a time of day */
function getEnd({ timeStart, duration, dayOffset }: OntimeEvent): number {
  return timeStart + duration + dayOffset * dayInMs;
}
