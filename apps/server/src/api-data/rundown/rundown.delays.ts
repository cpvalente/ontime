import {
  OntimeDelay,
  OntimeEvent,
  PlayableEvent,
  Rundown,
  isOntimeDelay,
  isOntimeEvent,
  isPlayableEvent,
} from 'ontime-types';
import { calculateDuration, dayInMs, getDelayedStart } from 'ontime-utils';

import { RundownPosition, placeEvent, startPosition } from './rundown.parser.js';

/**
 * Makes a delay part of the planned times, as if the rundown was flat
 * The crew was told the delayed times, so every event which plays keeps the start it was announced at
 * Mutates the given rundown
 * An event stays on its plan if no planned start can keep its announced one,
 * eg: at or before the start of the event above it, which Ontime reads as the next day
 */
export function applyDelay(rundown: Rundown, delay: OntimeDelay) {
  let withDelay = startPosition;
  let withoutDelay = startPosition;
  // days are counted from the first event, which may move over midnight
  let dayShift: number | null = null;

  for (const entryId of rundown.flatOrder) {
    const entry = rundown.entries[entryId];

    if (isOntimeDelay(entry)) {
      withDelay = { ...withDelay, totalDelay: withDelay.totalDelay + entry.duration };
      if (entry.id !== delay.id) {
        withoutDelay = { ...withoutDelay, totalDelay: withoutDelay.totalDelay + entry.duration };
      }
      continue;
    }

    if (!isOntimeEvent(entry)) continue;

    if (!isPlayableEvent(entry)) {
      // nobody was told its time, it follows the events around it
      const shift = withDelay.totalDelay - withoutDelay.totalDelay;
      if (shift !== 0) {
        Object.assign(entry, moveStart(entry, entry.timeStart + shift), { revision: entry.revision + 1 });
      }
      continue;
    }

    const announced = { ...entry };
    withDelay = placeEvent(withDelay, announced);
    const planned = findPlannedEvent(entry, announced, withoutDelay, dayShift);
    if (planned && entry.duration !== 0) dayShift ??= getMoved(announced, planned);

    // a link would bring the event back to the end of the one before it
    const { previousEvent } = withoutDelay;
    const timeStart = planned?.timeStart ?? entry.timeStart;
    const linkStart = entry.linkStart && (previousEvent === null || timeStart === previousEvent.timeEnd);
    if (timeStart !== entry.timeStart || linkStart !== entry.linkStart) {
      Object.assign(entry, planned, { linkStart, revision: entry.revision + 1 });
    }
    withoutDelay = placeEvent(withoutDelay, entry);
  }
}

/**
 * Finds the plan which keeps the announced start and run time of an event, once a delay before it is gone
 * @returns null if there is none
 */
function findPlannedEvent(
  event: PlayableEvent,
  announced: PlayableEvent,
  position: RundownPosition,
  dayShift: number | null,
): PlayableEvent | null {
  const announcedStart = getDelayedStart(announced);
  const candidates = [
    { ...event },
    // the other delays still move the event, unless there is a gap before it which absorbs them
    moveStart(event, announcedStart - position.totalDelay),
    moveStart(event, announcedStart),
  ];

  for (const candidate of candidates) {
    placeEvent(position, candidate);
    // planned past its deadline, a count to end event would run until the next day
    if (getRunTime(candidate) !== getRunTime(announced)) continue;

    const moved = getMoved(announced, candidate);
    // the day of an event without a duration is only a guess, see isCueAfterMidnight()
    const isDayUnknown = dayShift === null || event.duration === 0;
    if (isDayUnknown ? moved % dayInMs === 0 : moved === dayShift) return candidate;
  }
  return null;
}

/** How far apart the delayed starts of two plans of an event are, counted from midnight of the first day */
function getMoved(from: PlayableEvent, to: PlayableEvent): number {
  return (to.dayOffset - from.dayOffset) * dayInMs + getDelayedStart(to) - getDelayedStart(from);
}

/** How long an event plays from its delayed start, a delay takes from the time to a deadline */
function getRunTime({ countToEnd, duration, delay }: PlayableEvent): number {
  return countToEnd ? duration - delay : duration;
}

/** An event with another start, which only a count to end event takes out of its duration */
function moveStart<T extends OntimeEvent>(event: T, newStart: number): T {
  const timeStart = normaliseTimeOfDay(newStart);
  // a skipped event never plays, so it has no deadline to keep
  if (event.countToEnd && !event.skip) {
    return { ...event, timeStart, duration: calculateDuration(timeStart, event.timeEnd) };
  }
  return { ...event, timeStart, timeEnd: normaliseTimeOfDay(timeStart + event.duration) };
}

/** A delay may move an event over midnight in either direction */
function normaliseTimeOfDay(time: number): number {
  return ((time % dayInMs) + dayInMs) % dayInMs;
}
