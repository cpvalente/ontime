import { Day, Duration, EntryId, Instant, Maybe, MaybeNumber, PlayableEvent, Rundown, TimeOfDay } from 'ontime-types';
import { checkIsNow, dayInMs } from 'ontime-utils';

import { RundownMetadata } from '../../api-data/rundown/rundown.types.js';
import { getTimedIndexFromPlayableIndex } from '../../api-data/rundown/rundown.utils.js';
import * as timeCore from '../../lib/time-core/timeCore.js';
import { normaliseEndTime } from './timer.utils.js';

/**
 * What roll acts from: the loaded event, and the day zero of the run roll is in
 * - stopped: roll from Stop or a loaded event, it has no run yet: the loaded event picks the rundown day, the clock the event
 * - resync: roll lost its place, the clock skipped out of the rolling event or the server restarted, wasPlaying unless
 *   roll was waiting for the loaded event, lateness is what that wait carried
 * - waiting: roll counts down to the loaded event, lateness is the offset it carried into the wait
 * - finished: the rolling event finished, it ended for roll at endedAt: now, or when it ran out if the clock jumped
 *   past its end, as time the clock jumped is no lateness, see runtimeState.update()
 */
export type RollInput =
  | { playback: 'stopped'; eventId: Maybe<EntryId> }
  | ({ eventId: Maybe<EntryId>; dayZero: Instant } & (
      | { playback: 'resync'; wasPlaying: boolean; lateness: number }
      | { playback: 'waiting'; lateness: number }
      | { playback: 'finished'; endedAt: Instant }
    ));

export type RollStep =
  /** roll takes over the playing event as it is, see runtimeState.roll() */
  | { type: 'takeover' }
  /** roll has no event to play */
  | { type: 'over'; reason: 'no-events' }
  /** roll starts the event backdated to its planned start, which works the offset out again */
  | ({ type: 'start' } & PlacedEvent)
  /** roll waits for the event, carrying lateness as its offset */
  | ({ type: 'wait'; lateness: number } & PlacedEvent);

type PlacedEvent = {
  eventId: EntryId;
  plannedStart: Instant;
  /** roll loads the event unless it is the loaded one and its timer never ran: a wait or a stop */
  loads: boolean;
  /**
   * what roll sent for the event before it lost its place in its run, eg: a restart, so it is not sent again:
   * its load, and its start once it was playing
   */
  resumed: Maybe<'loaded' | 'started'>;
  /** events roll passed over, which ended before roll reached them, see missedEvents() */
  missed: EntryId[];
};

/**
 * Decides every roll transition from the schedule, read it top to bottom to follow a roll
 * Never reads the clock, so a transition applied late with its instant decides the same
 * See apps/spec/roll.md
 */
export function nextRollStep(input: RollInput, rundown: Rundown, metadata: RundownMetadata, at: Instant): RollStep {
  const { events, runDays } = placeEvents(rundown, metadata);
  const isDaily = runDays === 1;
  if (events.length === 0) return { type: 'over', reason: 'no-events' };

  // the loaded event's place: a loaded event without a duration, eg: after an edit, is placed before the next event
  // roll plays, and with nothing loaded roll starts from the first event
  const orderIndex = input.eventId === null ? -1 : metadata.playableEventOrder.indexOf(input.eventId);
  const fromLoaded = new Set(metadata.playableEventOrder.slice(Math.max(orderIndex, 0)));
  const placeIndex = events.findIndex((event) => fromLoaded.has(event.id));
  const loadedIndex = placeIndex === -1 ? events.length : placeIndex;
  const isPlaced = events[loadedIndex]?.id === input.eventId;
  const loaded = orderIndex === -1 ? events[0] : (rundown.entries[input.eventId as EntryId] as PlayableEvent);
  // roll from Stop starts the loaded event's rundown day, and finds the event on it by the clock
  const fromIndex = input.playback === 'stopped' ? firstOfDay(events, isDaily, loaded) : loadedIndex;
  const dayZero = input.playback === 'stopped' ? dayZeroByClock(events, isDaily, fromIndex, at) : input.dayZero;

  // lateness = offset only when moving on in the same rundown day, or while waiting: roll goes by a clock that much behind
  // a stopped roll starts on plan, roll finding its place again measures from the plan, or from the wait it was in,
  // and lateness is dropped on the next rundown day, roll spec "Lateness carries through a rundown day"
  let lateness = 0;
  if (input.playback === 'waiting' || input.playback === 'resync') lateness = input.lateness;
  if (input.playback === 'finished') {
    // measured on the calendar, so a DST change in the event is no lateness
    lateness = Math.max(0, timeCore.timeSince(input.endedAt, eventEnd(loaded, dayZero)));
    // more than a day of it, eg: a pause of days, roll goes by the clock
    if (lateness > dayInMs) lateness = 0;
  }

  // roll spec "Lateness carries through a rundown day": an event on another rundown day or in another run goes by the clock
  const latenessFor = (event: PlayableEvent, runDayZero: Instant) =>
    runDayZero === dayZero && event.dayOffset === loaded.dayOffset ? lateness : 0;

  const isMovingOn = input.playback === 'finished' && isPlaced;
  // a stopped roll always finds an event, its day zero by the clock has one which has not ended
  const found = walk(events, runDays, dayZero, isMovingOn ? loadedIndex + 1 : fromIndex, at, latenessFor);
  const target = found.event;
  const carried = latenessFor(target, found.dayZero);
  // roll finding its place again on the event it was on, in its run, picks it up rather than playing it again
  const isResumed =
    input.playback === 'resync' && isPlaced && target.id === input.eventId && found.dayZero === input.dayZero;
  const plannedStart = eventStart(target, found.dayZero);
  const isDue = timeCore.timeUntil(at, rollStart(plannedStart, carried)) <= 0;
  const placed: PlacedEvent = {
    eventId: target.id,
    plannedStart,
    loads: target.id !== input.eventId || input.playback === 'finished' || input.playback === 'resync',
    // a wait sends the start once it ends, eg: after the clock moved back before the event, so only its load was sent
    resumed: isResumed ? (input.wasPlaying && isDue ? 'started' : 'loaded') : null,
    missed: missedEvents(found, input, isPlaced),
  };
  if (isDue) return { type: 'start', ...placed };
  return { type: 'wait', lateness: carried, ...placed };
}

/**
 * The events roll missed: those it walked past, which ended before roll reached them, see walk()
 * Each is listed once, and not the event roll goes on with, as it plays
 * Events before the place a stopped roll starts were never due in this run, and the event roll lost its place in
 * was played if it was playing
 */
function missedEvents(found: Found, input: RollInput, isPlaced: boolean): EntryId[] {
  if (input.playback === 'stopped') return [];
  // roll lost its place in an event which is gone, eg: deleted while the server was down, so what was played is unknown
  if (input.playback === 'resync' && !isPlaced) return [];
  // the walk starts on the event roll lost its place in
  const wasPlayed = input.playback === 'resync' && input.wasPlaying && found.missed[0] === input.eventId;
  const missed = wasPlayed ? found.missed.slice(1) : found.missed;
  return [...new Set(missed)].filter((id) => id !== found.event.id);
}

/**
 * The events roll plays, on the rundown's days, see calculateDayOffset()
 * The rundown runs again once it is over, on the next day its first event's time comes after its last end:
 * a rundown which fits in a day runs every day, a longer one every runDays days
 */
function placeEvents(rundown: Rundown, metadata: RundownMetadata): { events: PlayableEvent[]; runDays: number } {
  const events = metadata.playableEventOrder
    .map((id) => rundown.entries[id] as PlayableEvent)
    // events without a duration would keep roll stuck, roll passes over them and misses none
    .filter((event) => event.duration !== 0);
  if (events.length === 0) return { events, runDays: 1 };
  const onRundownClock = (event: PlayableEvent) => event.dayOffset * dayInMs + event.timeStart;
  const lastEnd = Math.max(...events.map((event) => onRundownClock(event) + event.duration));
  return { events, runDays: Math.max(1, Math.ceil((lastEnd - onRundownClock(events[0])) / dayInMs)) };
}

/**
 * Roll places events on the calendar from day zero: the local midnight which starts the rundown's first day
 * Times follow the local wall clock, so a DST change keeps the planned times
 */
export function eventStart(event: PlayableEvent, dayZero: Instant): Instant {
  return timeCore.instantOnDay(dayZero, event.dayOffset, event.timeStart as TimeOfDay);
}

/** Day zero of the run an event starts in at an instant, see eventStart() */
export function dayZeroOf(event: PlayableEvent, startsAt: Instant): Instant {
  return timeCore.instantOnDay(startsAt, -event.dayOffset as Day, 0 as TimeOfDay);
}

/**
 * An event's planned end on the calendar, its duration after its start, on a later day if it runs past midnight
 * Lateness counts from it: an end in the hour the clock skips in spring lands after the skip, so the skip is no lateness
 */
function eventEnd(event: PlayableEvent, dayZero: Instant): Instant {
  return timeCore.instantOnDay(dayZero, event.dayOffset, (event.timeStart + event.duration) as TimeOfDay);
}

/** Whether an event has ended as playback ends it: once its duration passed on the wall clock since its start */
function hasEnded(event: PlayableEvent, dayZero: Instant, at: Instant): boolean {
  return timeCore.wallTimeSince(at, eventStart(event, dayZero)) >= event.duration;
}

/** The clock roll goes by: lateness keeps roll that much behind it, running ahead never starts an event early */
function rollClock(at: Instant, lateness: number): Instant {
  return (at - Math.max(lateness, 0)) as Instant;
}

/**
 * When roll starts an event, its planned start on the clock roll goes by
 * Deciding a step and counting down the wait share it, so the countdown ends when a step would start the event
 */
export function rollStart(plannedStart: Instant, lateness: number): Instant {
  return timeCore.addDuration(plannedStart, Math.max(lateness, 0) as Duration);
}

/**
 * Where a roll from Stop starts: the first event of the loaded event's rundown day
 * A rundown which fits in a day is one run, roll finds the event on now in all of it
 */
function firstOfDay(events: PlayableEvent[], isDaily: boolean, loaded: PlayableEvent): number {
  if (isDaily) return 0;
  // a loaded event without a duration after the last day's events starts the last day
  const day = Math.min(loaded.dayOffset, events[events.length - 1].dayOffset);
  return events.findIndex((event) => event.dayOffset >= day);
}

/**
 * Day zero by the clock, for roll without a run to go by: the rundown day of the event at index is today, or
 * - yesterday, while the rest of that day is still on, eg: the evening of a daily show after midnight
 * - tomorrow, once the rest of that day is over today, so roll waits for that day's event
 * A rundown which fits in a day is one day, in a longer one the later days belong to later days on the calendar
 */
function dayZeroByClock(events: PlayableEvent[], isDaily: boolean, index: number, at: Instant): Instant {
  const from = events[index];
  const today = timeCore.instantOnDay(at, -from.dayOffset as Day, 0 as TimeOfDay);
  const yesterday = timeCore.instantOnDay(today, -1 as Day, 0 as TimeOfDay);
  const restOfDay = events.slice(index).filter((event) => isDaily || event.dayOffset === from.dayOffset);
  if (restOfDay.some((event) => !hasEnded(event, yesterday, at))) return yesterday;
  if (restOfDay.some((event) => !hasEnded(event, today, at))) return today;
  return timeCore.instantOnDay(today, 1 as Day, 0 as TimeOfDay);
}

type Found = { event: PlayableEvent; dayZero: Instant; missed: EntryId[] };

/**
 * Walks the run forward from a place to the first event which has not ended, it never looks back to an earlier day
 * Each event goes by the clock roll goes by, a clock lateness keeps behind
 * After the last event it goes on into the next run or, if the clock moved on by runs, the run on now
 * It lists the events it passed in the run it started in and in the run it ends in, not those of the runs between
 */
function walk(
  events: PlayableEvent[],
  runDays: number,
  dayZero: Instant,
  fromIndex: number,
  at: Instant,
  latenessFor: (event: PlayableEvent, dayZero: Instant) => number,
): Found {
  const missed: EntryId[] = [];
  for (const event of events.slice(fromIndex)) {
    if (!hasEnded(event, dayZero, rollClock(at, latenessFor(event, dayZero)))) return { event, dayZero, missed };
    missed.push(event.id);
  }
  // the next run has an event which has not ended, so the walk ends there
  const next = walk(events, runDays, nextRun(events, runDays, dayZero, at), 0, at, latenessFor);
  return { ...next, missed: [...missed, ...next.missed] };
}

/**
 * Day zero of the first run after the one at dayZero with an event which has not ended
 * Runs which ended long before, eg: after a pause of days, are skipped at once
 */
function nextRun(events: PlayableEvent[], runDays: number, dayZero: Instant, at: Instant): Instant {
  // one run less than have passed: a run's first event starts during its first day, so its events can end up to a day
  // after the run's days, and a DST change moves a run by an hour
  const runsPassed = Math.floor(timeCore.timeSince(at, dayZero) / (runDays * dayInMs)) - 1;
  let run = timeCore.instantOnDay(dayZero, (Math.max(1, runsPassed) * runDays) as Day, 0 as TimeOfDay);
  while (events.every((event) => hasEnded(event, run, at))) {
    run = timeCore.instantOnDay(run, runDays as Day, 0 as TimeOfDay);
  }
  return run;
}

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
 * Finds the event a manual load next moves to during roll, after the last event it wraps to the first
 * Unlike roll, it wraps deliberately: the operator chose to move on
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
