import {
  EntryId,
  MaybeNumber,
  MaybeString,
  OntimeEntry,
  OntimeEvent,
  PlayableEvent,
  isOntimeEvent,
  isPlayableEvent,
} from 'ontime-types';
import { dayInMs, getDelayedStart, getEventWithId, getFirstEvent, getNextEvent } from 'ontime-utils';

import { ExtendedEntry } from '../../common/utils/rundownMetadata';
import type { EventTimesData } from '../common/event-times/eventTimes.utils';

export type CSSPosition = {
  left: number;
  width: number;
};

/**
 * Calculates the base position and width of an element based on schedule
 * The scaling of these values (if needed) is handled by calculateTimelineLayout
 */
export function getElementPosition(
  scheduleStart: number,
  scheduleEnd: number,
  eventStart: number,
  eventDuration: number,
  containerWidth: number,
): CSSPosition {
  const normalEnd = scheduleEnd < scheduleStart ? scheduleEnd + dayInMs : scheduleEnd;
  const totalDuration = normalEnd - scheduleStart;

  // Calculate proportional width and position
  const width = (eventDuration * containerWidth) / totalDuration;
  const left = ((eventStart - scheduleStart) * containerWidth) / totalDuration;

  return { left, width };
}

/**
 * Gathers the events which will play, optionally starting from the loaded one
 */
export function getScopedRundown(
  rundown: ExtendedEntry<OntimeEntry>[],
  selectedEventId: MaybeString,
  hidePast: boolean,
): ExtendedEntry<PlayableEvent>[] {
  const events = rundown.filter(
    (entry): entry is ExtendedEntry<PlayableEvent> => isOntimeEvent(entry) && isPlayableEvent(entry),
  );
  const selectedIndex = events.findIndex((event) => event.id === selectedEventId);
  return hidePast && selectedIndex > 0 ? events.slice(selectedIndex) : events;
}

type UpcomingEvents = {
  now: ExtendedEntry<OntimeEvent> | null;
  next: ExtendedEntry<OntimeEvent> | null;
  followedBy: ExtendedEntry<OntimeEvent> | null;
};

/**
 * Returns upcoming events from current: now, next and followedBy
 */
export function getUpcomingEvents(events: ExtendedEntry<PlayableEvent>[], selectedId: MaybeString): UpcomingEvents {
  if (events.length === 0) {
    return { now: null, next: null, followedBy: null };
  }

  let now = selectedId ? (getEventWithId(events, selectedId) as ExtendedEntry<OntimeEvent>) : null;
  if (!isOntimeEvent(now)) {
    now = null;
  }

  const next = now
    ? (getNextEvent(events, now.id)?.nextEvent as ExtendedEntry<OntimeEvent> | null)
    : (getFirstEvent(events).firstEvent as ExtendedEntry<OntimeEvent> | null);
  const followedBy = next ? (getNextEvent(events, next.id)?.nextEvent as ExtendedEntry<OntimeEvent> | null) : null;

  // Return the titles, handling nulls appropriately
  return {
    now,
    next,
    followedBy,
  };
}

interface TimelineEvent {
  event: ExtendedEntry<PlayableEvent>;
  start: number;
  duration: number;
}

/**
 * Gathers the events to draw in the timeline and their scheduled span
 * Events without length are left out, they have no width to draw or to scale the timeline by
 */
export function getTimelineEvents(rundown: ExtendedEntry<OntimeEntry>[]): TimelineEvent[] {
  return rundown
    .filter((event): event is ExtendedEntry<PlayableEvent> => isOntimeEvent(event) && isPlayableEvent(event))
    .map((event) => ({
      event,
      start: getDelayedStart(event) + (event.dayOffset ?? 0) * dayInMs,
      // a delay shortens a count to end event, its deadline does not move
      duration: event.countToEnd ? Math.max(event.duration - (event.delay ?? 0), 0) : event.duration,
    }))
    .filter(({ duration }) => duration > 0);
}

/** From the first start to the last end, these may not be the first and last events */
export function getSchedule(events: Pick<TimelineEvent, 'start' | 'duration'>[]): { start: number; end: number } {
  return {
    start: Math.min(...events.map(({ start }) => start)),
    end: Math.max(...events.map(({ start, duration }) => start + duration)),
  };
}

interface TimelineLayout {
  positions: CSSPosition[];
  scale: number;
  totalWidth: number;
}

/**
 * Calculates positions for all events and applies scaling if needed
 */
export function calculateTimelineLayout(
  events: Array<{ start: number; duration: number }>,
  scheduleStart: number,
  scheduleEnd: number,
  containerWidth: number,
  canScroll: boolean,
  minWidth = 100,
): TimelineLayout {
  // Calculate positions and track minimum width
  let smallestWidth = Infinity;
  const positions = events.map(({ start, duration }) => {
    const position = getElementPosition(scheduleStart, scheduleEnd, start, duration, containerWidth);
    smallestWidth = Math.min(smallestWidth, position.width);
    return position;
  });

  if (!canScroll) {
    return {
      positions: positions,
      scale: 1,
      totalWidth: containerWidth,
    };
  }

  // Determine if scaling is needed
  const scale = smallestWidth < minWidth ? minWidth / smallestWidth : 1;

  // If no scaling is needed, return base positions
  if (scale === 1) {
    return {
      positions,
      scale: 1,
      totalWidth: containerWidth,
    };
  }

  // Apply scale to all positions
  const scaledPositions = positions.map((pos) => ({
    left: pos.left * scale,
    width: pos.width * scale,
  }));

  return {
    positions: scaledPositions,
    scale,
    totalWidth: containerWidth * scale,
  };
}

export interface Lane {
  /** which part of the height the event has */
  lane: number;
  /** how many parts the height is split in */
  lanes: number;
}

/**
 * Events which play at the same time are drawn above each other, the others have all the height
 */
export function getLanes(events: Pick<TimelineEvent, 'start' | 'duration'>[]): Lane[] {
  const result: Lane[] = events.map(() => ({ lane: 0, lanes: 1 }));
  const byStart = events.map((_, index) => index).sort((a, b) => events[a].start - events[b].start);

  // events which overlap, directly or through others, split the height in the same way
  let cluster: number[] = [];
  let laneEnds: number[] = [];
  const closeCluster = () => {
    cluster.forEach((index) => (result[index].lanes = laneEnds.length));
    cluster = [];
    laneEnds = [];
  };

  byStart.forEach((index) => {
    const { start, duration } = events[index];
    if (laneEnds.every((end) => end <= start)) {
      closeCluster();
    }
    const freeLane = laneEnds.findIndex((end) => end <= start);
    const lane = freeLane === -1 ? laneEnds.length : freeLane;
    laneEnds[lane] = start + duration;
    result[index].lane = lane;
    cluster.push(index);
  });
  closeCluster();

  return result;
}

/** Variables used by the styles to place an event in its lane */
export function laneToStyle({ lane, lanes }: Lane) {
  return { '--lane': lane, '--lanes': lanes };
}

export interface GroupBand extends CSSPosition {
  id: EntryId;
  colour: string;
}

/**
 * Finds where to draw each group, from its first to its last event
 */
export function getGroupBands(events: Pick<TimelineEvent, 'event'>[], positions: CSSPosition[]): GroupBand[] {
  const bands = new Map<EntryId, GroupBand>();
  events.forEach(({ event }, index) => {
    if (!event.parent) return;
    const { left, width } = positions[index];
    const band = bands.get(event.parent);
    const start = Math.min(band?.left ?? left, left);
    const end = Math.max(band ? band.left + band.width : 0, left + width);
    bands.set(event.parent, {
      id: event.parent,
      colour: event.groupColour ?? '',
      left: start,
      width: end - start,
    });
  });
  return [...bands.values()];
}

interface BlockSizeOptions {
  isSmall: boolean;
  /** a 12 hour clock needs more space */
  isLongTime: boolean;
  /** a delay shows a second time */
  isDelayed: boolean;
}

interface BlockSize {
  size: 'empty' | 'sideways' | 'medium' | 'full';
  /** whether the time fits next to the time until */
  hasTimes: boolean;
}

/**
 * As a block gets narrower it loses its end time, then its start time, then turns its text sideways
 */
export function getBlockSize(
  width: number,
  title: string,
  { isSmall, isLongTime, isDelayed }: BlockSizeOptions,
): BlockSize {
  if (width < (isSmall ? 28 : 40)) return { size: 'empty', hasTimes: false };

  // the longest word needs to fit in a line
  const longestWord = Math.max(...title.split(/\s/).map((word) => word.length));
  const wordWidth = isSmall ? 18 + longestWord * 10.5 : 30 + longestWord * 16.5;
  if (width < Math.max(isSmall ? 74 : 122, wordWidth)) return { size: 'sideways', hasTimes: false };

  const timeWidth = (isSmall ? 40 : 72) * (isLongTime ? 1.6 : 1);
  const extraWidth = isDelayed ? timeWidth : 0;
  if (width < (isSmall ? 200 : 320) + (isLongTime ? timeWidth : 0) + extraWidth) {
    return { size: 'medium', hasTimes: width >= (isSmall ? 67 : 115) + timeWidth + extraWidth };
  }
  return { size: 'full', hasTimes: true };
}

/**
 * The times in the plan, moved by any delays
 */
export function getPlannedTimes(event: OntimeEvent): EventTimesData {
  const plannedStart = event.timeStart + event.delay;
  // a delay does not move a deadline
  const plannedEnd = event.countToEnd ? event.timeEnd : event.timeEnd + event.delay;
  return {
    plannedStart,
    plannedEnd,
    expectedStart: plannedStart,
    expectedEnd: plannedEnd,
    delay: event.delay,
    countToEnd: event.countToEnd,
  };
}

interface RunningPositionOptions {
  position: CSSPosition;
  progress: number;
  current: MaybeNumber;
  total: number;
  /** overtime is visible from its first second */
  minOverrun: number;
}

/**
 * Where playback is in the timeline, in overtime it moves past the end of the event
 */
export function getRunningPosition({ position, progress, current, total, minOverrun }: RunningPositionOptions): number {
  const { left, width } = position;
  if (current !== null && current < 0 && total > 0) {
    return left + width + Math.max((-current * width) / total, minOverrun);
  }
  return left + (width * progress) / 100;
}

/**
 * How much of what has passed stays on screen
 */
export function getFollowSpace(screenWidth: number, hidePast: boolean, isSmall: boolean): number {
  // the live event is at the start, until its progress gets too far
  if (hidePast) return screenWidth * 0.4;
  return screenWidth / (isSmall ? 3 : 6);
}
