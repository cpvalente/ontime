import { Day, EntryId, Instant, Maybe, PlayableEvent, Rundown, TimeOfDay } from 'ontime-types';
import { dayInMs, getDelayedStart } from 'ontime-utils';

import { RundownMetadata } from '../../api-data/rundown/rundown.types.js';
import * as timeCore from '../../lib/time-core/timeCore.js';
import { timerConfig } from '../../setup/config.js';

/**
 * What roll acts from: the loaded event, and the day zero of the run roll is in
 * - stopped: roll from Stop or a loaded event, it has no run yet: the loaded event picks the rundown day, the clock the event
 * - resync: roll lost its place, the clock skipped out of the rolling event or the server restarted, wasPlaying unless
 *   roll was waiting for the loaded event
 * - waiting: roll counts down to the loaded event's delayed start
 * - finished: the rolling event finished, it ended for roll at endedAt: when it ran out, so time the clock jumped is no
 *   lateness, see runtimeState.rollNext()
 */
export type RollInput =
  | { playback: 'stopped'; eventId: Maybe<EntryId> }
  | ({ eventId: Maybe<EntryId>; dayZero: Instant } & (
      | { playback: 'resync'; wasPlaying: boolean }
      | { playback: 'waiting' }
      | { playback: 'finished'; endedAt: Instant }
    ));

export type RollStep =
  /** roll takes over the playing event as it is, see runtimeState.roll() */
  | { type: 'takeover' }
  /** roll has no event to play */
  | { type: 'over'; reason: 'no-events' }
  /** roll starts the event backdated to when it starts, so it plays its full duration, see startOf() */
  | ({ type: 'start' } & PlacedEvent)
  /**
   * roll waits for the event until its delayed start: an end after that start would have been due, so it never moves
   * a wait
   */
  | ({ type: 'wait' } & PlacedEvent);

type PlacedEvent = {
  eventId: EntryId;
  /** day zero of the run roll places the event in, see eventStart() */
  dayZero: Instant;
  /** when roll starts the event: at its delayed start, or once the event before ended, see startOf() */
  startsAt: Instant;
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
 */
export function nextRollStep(input: RollInput, rundown: Rundown, metadata: RundownMetadata, at: Instant): RollStep {
  const { events, runDays } = placeEvents(rundown, metadata);
  const isDaily = runDays === 1;
  if (events.length === 0) return { type: 'over', reason: 'no-events' };

  // the loaded event's place: a loaded event roll does not play, eg: after an edit, is placed before the next event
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

  const isMovingOn = input.playback === 'finished' && isPlaced;
  // a stopped roll always finds an event, its day zero by the clock has one which has not ended
  const found = walk(events, runDays, dayZero, isMovingOn ? loadedIndex + 1 : fromIndex, at, notBefore(input, loaded));
  const target = found.event;
  // roll finding its place again on the event it was on, in its run, picks it up rather than playing it again
  const isResumed =
    input.playback === 'resync' && isPlaced && target.id === input.eventId && found.dayZero === input.dayZero;
  // the end of an event is found a moment ahead, and views would show an event without a duration while roll waits it out
  const ahead = isZeroLength(target) ? timerConfig.triggerAhead : 0;
  const isDue = timeCore.timeUntil(at, found.startsAt) <= ahead;
  const placed: PlacedEvent = {
    eventId: target.id,
    dayZero: found.dayZero,
    startsAt: isDue && at < found.startsAt ? at : found.startsAt,
    loads: target.id !== input.eventId || input.playback === 'finished' || input.playback === 'resync',
    // a wait sends the start once it ends, eg: after the clock moved back before the event, so only its load was sent
    resumed: isResumed ? (input.wasPlaying && isDue ? 'started' : 'loaded') : null,
    missed: missedEvents(found, input, isPlaced),
  };
  if (isDue) return { type: 'start', ...placed };
  return { type: 'wait', ...placed };
}

/**
 * An event never starts before the event roll played before it ended, so it keeps its full duration
 * Roll from Stop or finding its place again played nothing before it, so it goes by the plan
 */
function notBefore(input: RollInput, loaded: PlayableEvent): Maybe<Instant> {
  if (input.playback !== 'finished') return null;
  // more than a day after its delayed end, eg: a pause of days, roll goes by the clock
  const lateBy = timeCore.wallTimeSince(input.endedAt, scheduledStart(loaded, input.dayZero)) - loaded.duration;
  return lateBy > dayInMs ? null : input.endedAt;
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

/** Whether an event has a duration, and a delay leaves some of it: a count to end event keeps its end, so it can use it up */
function hasTimeToPlay(event: PlayableEvent): boolean {
  return event.duration !== 0 && !(event.countToEnd && event.delay >= event.duration);
}

function isZeroLength(event: PlayableEvent): boolean {
  return event.duration === 0;
}

function onRundownClock(event: PlayableEvent): number {
  return event.dayOffset * dayInMs + event.timeStart;
}

/**
 * An event without a duration only plays in schedule order, and not at midnight before the first event with one, where a
 * new event starts. Its time may be a placeholder, and roll would play it hours early or hold the next event for it
 */
export function getRollEvents(rundown: Rundown, metadata: RundownMetadata): PlayableEvent[] {
  const planned = metadata.playableEventOrder.map((id) => rundown.entries[id] as PlayableEvent);
  let previousEnd: Maybe<number> = null;
  return planned.filter((event, index) => {
    const start = onRundownClock(event);
    if (isZeroLength(event)) {
      const next = planned.slice(index + 1).find((other) => !isZeroLength(other));
      const isPlaceholder = previousEnd === null && next !== undefined && start === 0;
      const isInOrder = start >= (previousEnd ?? 0) && (next === undefined || start <= onRundownClock(next));
      if (isPlaceholder || !isInOrder) return false;
    } else if (!hasTimeToPlay(event)) {
      return false;
    }
    previousEnd = Math.max(previousEnd ?? 0, start + event.duration);
    return true;
  });
}

/**
 * The events roll plays, on the rundown's days, see calculateDayOffset()
 * The rundown runs again once it is over, on the next day its first event's time comes after its last end:
 * a rundown which fits in a day runs every day, a longer one every runDays days
 */
function placeEvents(rundown: Rundown, metadata: RundownMetadata): { events: PlayableEvent[]; runDays: number } {
  const events = getRollEvents(rundown, metadata);
  // one without a duration, eg: hours before an evening show, does not make the run longer
  const timed = events.filter((event) => !isZeroLength(event));
  if (timed.length === 0) return { events, runDays: 1 };
  const lastEnd = Math.max(...timed.map((event) => onRundownClock(event) + event.duration));
  return { events, runDays: Math.max(1, Math.ceil((lastEnd - onRundownClock(timed[0])) / dayInMs)) };
}

/**
 * Roll places events on the calendar from day zero: the local midnight which starts the rundown's first day
 * Times follow the local wall clock, so a DST change keeps the planned times
 */
export function eventStart(event: PlayableEvent, dayZero: Instant): Instant {
  return timeCore.instantOnDay(dayZero, event.dayOffset, event.timeStart as TimeOfDay);
}

/** An event's start on the calendar moved by its delay, as Play measures its offset from it, see getDelayedStart() */
export function scheduledStart(event: PlayableEvent, dayZero: Instant): Instant {
  return timeCore.instantOnDay(dayZero, event.dayOffset, getDelayedStart(event) as TimeOfDay);
}

/**
 * When roll starts an event: at its delayed start, or once the event before it ended if that is later
 * Running ahead never starts an event early
 */
function startOf(event: PlayableEvent, dayZero: Instant, notBefore: Maybe<Instant>): Instant {
  const scheduled = scheduledStart(event, dayZero);
  return notBefore !== null && notBefore > scheduled ? notBefore : scheduled;
}

/**
 * Whether an event roll starts at startsAt has ended, as playback ends it: once its full duration passed on the wall
 * clock, so a DST change is no lateness. A count to end event ends once the clock reads its planned end, whenever it
 * starts, so an end before it past that skips it
 * One without a duration ends as it starts, so only an update later than a late tick missed it, eg: the system slept
 */
function hasEnded(event: PlayableEvent, dayZero: Instant, at: Instant, startsAt = scheduledStart(event, dayZero)) {
  if (isZeroLength(event)) return timeCore.timeSince(at, startsAt) > timerConfig.skipLimit;
  if (event.countToEnd) {
    return timeCore.wallTimeSince(at, dayZero) >= event.dayOffset * dayInMs + event.timeStart + event.duration;
  }
  return timeCore.wallTimeSince(at, startsAt) >= event.duration;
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

type Found = { event: PlayableEvent; dayZero: Instant; startsAt: Instant; missed: EntryId[] };

/**
 * Walks the run forward from a place to the first event which has not ended, it never looks back to an earlier day
 * No event starts earlier than notBefore, the events it passes never played, so they move none
 * After the last event it goes on into the next run or, if the clock moved on by runs, the run on now
 * It lists the events it passed in the run it started in and in the run it ends in, not those of the runs between
 */
function walk(
  events: PlayableEvent[],
  runDays: number,
  dayZero: Instant,
  fromIndex: number,
  at: Instant,
  notBefore: Maybe<Instant>,
): Found {
  const missed: EntryId[] = [];
  for (const event of events.slice(fromIndex)) {
    const startsAt = startOf(event, dayZero, notBefore);
    if (!hasEnded(event, dayZero, at, startsAt)) return { event, dayZero, startsAt, missed };
    missed.push(event.id);
  }
  // the next run has an event which has not ended, so the walk ends there
  const next = walk(events, runDays, nextRun(events, runDays, dayZero, at), 0, at, notBefore);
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
 * Finds the event a manual load next moves to during roll, after the last event it wraps to the first
 * Unlike roll, it wraps deliberately: the operator chose to move on
 * It passes over events without time to play, which would go into overtime at once, see hasTimeToPlay()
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
    if (hasTimeToPlay(event)) return event;
  }
  return null;
}
