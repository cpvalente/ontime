import { MaybeNumber, PlayableEvent, Rundown } from 'ontime-types';
import { checkIsNow, dayInMs } from 'ontime-utils';

import { RundownMetadata } from '../../api-data/rundown/rundown.types.js';
import { getTimedIndexFromPlayableIndex } from '../../api-data/rundown/rundown.utils.js';
import { normaliseEndTime } from './timer.utils.js';

/**
 * Finds where roll starts in a rundown, by the clock
 * roll spec "Roll starts in the first day": only the events of the rundown's first day are considered,
 * the event on now is loaded, otherwise the next one, and after the first day the first event of the rundown
 */
export function loadRoll(
  rundown: Rundown,
  metadata: RundownMetadata,
  timeNow: number,
): {
  event: PlayableEvent | null;
  index: MaybeNumber;
  isPending?: boolean;
} {
  const firstEventId = metadata.playableEventOrder[0];

  if (!firstEventId) {
    return { event: null, index: null };
  }

  // the clock carries the offset, so it can fall on the day before or after: compare in a single day
  timeNow = ((timeNow % dayInMs) + dayInMs) % dayInMs;

  let previous: PlayableEvent | null = null;

  for (let i = 0; i < metadata.playableEventOrder.length; i++) {
    const eventId = metadata.playableEventOrder[i];
    if (!eventId) continue;
    const event = rundown.entries[eventId] as PlayableEvent;
    // rolling into events of 0 duration would make the playback be stuck
    if (event.duration === 0) {
      continue;
    }

    if (previous && isNextRollDay(previous, event)) {
      break;
    }
    previous = event;

    /**
     * there are 4 possible states for an event
     * 1. event is already finished
     * 2. event is running
     * 3. event is running (midnight edge case)
     * 4. event is in the future
     */

    // 1. event is already finished
    // when does the event end (handle midnight)
    const normalEnd = normaliseEndTime(event.timeStart, event.timeEnd);
    if (normalEnd <= timeNow) {
      continue;
    }

    // 2. event is running and is the first event in our time slot
    const isFromDayBefore = event.timeEnd < event.timeStart && timeNow < event.timeEnd;
    const hasStarted = isFromDayBefore || timeNow >= event.timeStart;
    if (hasStarted) {
      return { event, index: getTimedIndexFromPlayableIndex(metadata, i) };
    }

    // 3. check if an overnight event that comes later in the first day is currently playing
    let futurePrevious = event;
    for (let j = i + 1; j < metadata.playableEventOrder.length; j++) {
      const futureEventId = metadata.playableEventOrder[j];
      if (!futureEventId) continue;

      const futureEvent = rundown.entries[futureEventId] as PlayableEvent;
      if (!futureEvent || futureEvent.duration === 0) continue;
      if (isNextRollDay(futurePrevious, futureEvent)) break;
      futurePrevious = futureEvent;

      const crossesMidnight = futureEvent.timeStart > futureEvent.timeEnd;
      if (!crossesMidnight) continue;

      // check if timeNow is inside this overnight event
      const isRunning = checkIsNow(futureEvent.timeStart, futureEvent.timeEnd, timeNow);
      if (isRunning) {
        return { event: futureEvent, index: getTimedIndexFromPlayableIndex(metadata, j) };
      }
    }

    // 4. event will run in the future
    return { event, index: getTimedIndexFromPlayableIndex(metadata, i), isPending: true };
  }

  // the first day is over, or nothing could be found: we wait for the first event roll can play
  const firstRollEvent = findNextRollEvent(rundown, metadata, undefined);
  if (!firstRollEvent) {
    return {
      event: rundown.entries[firstEventId] as PlayableEvent,
      index: getTimedIndexFromPlayableIndex(metadata, 0),
      isPending: true,
    };
  }
  return { event: firstRollEvent, index: metadata.timedEventOrder.indexOf(firstRollEvent.id), isPending: true };
}

/**
 * roll spec "Roll counts its own days": an event is on roll's next day if the previous crossed midnight,
 * or if it starts earlier in the day
 * This is not the rundown's dayOffset (calculateDayOffset, checkIsNextDay): here events which start together overlap,
 * and zero-duration events are never the previous event
 */
function isNextRollDay(previous: PlayableEvent, event: PlayableEvent): boolean {
  return previous.timeEnd < previous.timeStart || event.timeStart < previous.timeStart;
}

/**
 * Utility function, checks whether the event start is the day after
 */
export function normaliseRollStart(start: number, clock: number) {
  return start < clock ? start + dayInMs : start;
}

/**
 * Finds the event roll moves to after the given one, after the last event it wraps to the first
 * Rolling into events of 0 duration would make the playback be stuck, so they are passed over
 * In a rundown with one event, that event follows itself
 */
export function findNextRollEvent(
  rundown: Rundown,
  metadata: RundownMetadata,
  fromId: string | undefined,
): PlayableEvent | null {
  const { playableEventOrder } = metadata;
  const fromIndex = fromId === undefined ? -1 : playableEventOrder.indexOf(fromId);
  // without an event, or with one which is not playable, continue from the start of the rundown
  const firstIndex = fromIndex === -1 ? 0 : fromIndex + 1;

  for (let step = 0; step < playableEventOrder.length; step++) {
    const event = rundown.entries[playableEventOrder[(firstIndex + step) % playableEventOrder.length]] as PlayableEvent;
    if (event.duration !== 0) return event;
  }
  return null;
}
