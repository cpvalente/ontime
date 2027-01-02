import type { Day, OntimeEvent, PlayableEvent } from 'ontime-types';

import { absorbDelay } from '../date-utils/absorbDelay.js';
import { getTimeFrom } from '../date-utils/getTimeFrom.js';
import { isNewLatest } from '../date-utils/isNewLatest.js';

type PlaceableEvent = Pick<OntimeEvent, 'timeStart' | 'duration' | 'countToEnd' | 'dayOffset' | 'gap' | 'delay'>;

/** What the events before an event decide about its day, gap and delay */
export interface RundownPosition<T extends PlaceableEvent = PlayableEvent> {
  totalDays: number;
  totalDelay: number;
  previousEvent: T | null;
  /** the last one with a duration */
  previousTimedEvent: T | null;
  latestEvent: T | null;
}

export const startPosition: Readonly<RundownPosition> = {
  totalDays: 0,
  totalDelay: 0,
  previousEvent: null,
  previousTimedEvent: null,
  latestEvent: null,
};

/**
 * Works out the day, gap and delay of an event from its planned times, and writes them to the event
 * @returns the position for the event after it
 */
export function placeEvent<T extends PlaceableEvent>(position: RundownPosition<T>, event: T): RundownPosition<T> {
  const { previousEvent, previousTimedEvent, latestEvent } = position;

  const totalDays = position.totalDays + calculateDayOffset(event, previousEvent, previousTimedEvent);
  event.dayOffset = totalDays as Day;
  event.gap = getTimeFrom(event, latestEvent);

  const { delay, remaining } = absorbDelay(position.totalDelay, event);
  event.delay = delay;

  return {
    totalDays,
    totalDelay: remaining,
    previousEvent: event,
    previousTimedEvent: event.duration === 0 ? previousTimedEvent : event,
    latestEvent: isNewLatest(event, latestEvent) ? event : latestEvent,
  };
}

type PlacedEvent = Pick<OntimeEvent, 'timeStart' | 'dayOffset'>;

/**
 * The next day begins when an event starts at or before the start of the one above it
 * An event without a duration can start together with others, two events with a duration cannot
 */
function calculateDayOffset(
  current: Pick<OntimeEvent, 'timeStart' | 'duration'>,
  previous: PlacedEvent | null,
  previousTimed: PlacedEvent | null,
) {
  if (!previous || current.timeStart > previous.timeStart) return 0;
  if (current.timeStart < previous.timeStart) return 1;
  const isStartTaken =
    previousTimed !== null &&
    previousTimed.timeStart === current.timeStart &&
    previousTimed.dayOffset === previous.dayOffset;
  return current.duration !== 0 && isStartTaken ? 1 : 0;
}
