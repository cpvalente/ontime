import {
  Day,
  Duration,
  Instant,
  Maybe,
  MaybeNumber,
  Offset,
  OntimeEvent,
  OntimeGroup,
  PhaseThresholds,
  PlayableEvent,
  Playback,
  Rundown,
  RundownState,
  TimeOfDay,
  TimerPhase,
  TimerState,
  runtimeStorePlaceholder,
} from 'ontime-types';
import {
  type LinkToLoaded,
  calculateDuration,
  dayInMs,
  defaultPhaseThresholds,
  getDelayedStart,
  getLastEventNormal,
  getLinksToLoaded,
  isPlaybackActive,
  resolvePhaseThresholds,
} from 'ontime-utils';
import type { DeepReadonly } from 'ts-essentials';

import { RundownMetadata } from '../api-data/rundown/rundown.types.js';
import { getPlayableIndexFromTimedIndex } from '../api-data/rundown/rundown.utils.js';
import * as timeCore from '../lib/time-core/timeCore.js';
import type { RuntimeRestore } from '../services/restore-service/restore.types.js';
import {
  type RollInput,
  type RollStep,
  getRollEvents,
  nextRollStep,
  scheduledStart,
} from '../services/runtime-service/roll.utils.js';
import {
  type CurrentInput,
  type ElapsedInput,
  type ExpectedFinishInput,
  type ExpectedMetadata,
  type RuntimeOffsetInput,
  type TimerPhaseInput,
  findDayOffset,
  getOverdueStart,
  getCurrent,
  getElapsed,
  getExpectedFinish,
  getExpectedTimes,
  getRuntimeOffset,
  getTimeToBoundary,
  getTimerPhase,
} from '../services/runtime-service/timer.utils.js';
import { timerConfig } from '../setup/config.js';

export type RuntimeState = {
  clock: TimeOfDay;
  /** instant of the last clock update, clock is its time of day */
  _now: Instant;
  groupNow: OntimeGroup | null;
  eventNow: PlayableEvent | null;
  eventNext: PlayableEvent | null;
  eventFlag: PlayableEvent | null;
  offset: Offset;
  timer: TimerState;
  rundown: RundownState;
  // private properties of the timer calculations
  _timer: {
    forceFinish: Maybe<Instant>; // whether we should declare an event as finished, will contain the finish time
    /** when the loaded event started, timer.startedAt is its time of day */
    startedAt: Maybe<Instant>;
    pausedAt: Maybe<Instant>;
    /** time spent in pauses which have been resumed */
    pausedDuration: Duration;
    /** while roll waits, when it starts the loaded event: its delayed start */
    rollStartsAt: Maybe<Instant>;
    hasFinished: boolean;
  };
  _rundown: {
    totalDelay: number; // this value comes from rundown service
  };
  _group: Maybe<ExpectedMetadata>;
  _flag: Maybe<ExpectedMetadata>;
  _end: Maybe<ExpectedMetadata>;
  /** project thresholds, which the loaded event may override */
  _phaseThresholds: PhaseThresholds;
  /** when playback started, rundown.actualStart is its time of day */
  _startEpoch: Maybe<Instant>;
  /**
   * day zero of the run playback is in: the local midnight which starts the rundown's first day
   * every rundown day is counted from it, it is known before the run starts while roll waits to start it
   */
  _dayZero: Maybe<Instant>;
  /** the absolute offset when the offset was last reset, null measures from the plan */
  _offsetBaseline: Maybe<Duration>;
  /** when the loaded group started, rundown.actualGroupStart is its time of day */
  _groupStartedAt: Maybe<Instant>;
};

// oxlint-disable-next-line no-restricted-properties -- the store holds a clock before the first command or tick
const initialNow = timeCore.now();

const runtimeState: RuntimeState = {
  clock: timeCore.toTimeOfDay(initialNow),
  _now: initialNow,
  groupNow: null,
  eventNow: null,
  eventNext: null,
  eventFlag: null,
  offset: { ...runtimeStorePlaceholder.offset },
  timer: { ...runtimeStorePlaceholder.timer },
  rundown: { ...runtimeStorePlaceholder.rundown },
  _timer: {
    forceFinish: null,
    startedAt: null,
    pausedAt: null,
    pausedDuration: 0 as Duration,
    rollStartsAt: null,
    hasFinished: false,
  },
  _rundown: {
    totalDelay: 0,
  },
  _group: null,
  _flag: null,
  _end: null,
  _phaseThresholds: defaultPhaseThresholds,
  _startEpoch: null,
  _dayZero: null,
  _offsetBaseline: null,
  _groupStartedAt: null,
};

export function getState(): Readonly<RuntimeState> {
  // create a shallow copy of the state
  return {
    ...runtimeState,
    eventNow: runtimeState.eventNow ? { ...runtimeState.eventNow } : null,
    eventNext: runtimeState.eventNext ? { ...runtimeState.eventNext } : null,
    eventFlag: runtimeState.eventFlag ? { ...runtimeState.eventFlag } : null,
    groupNow: runtimeState.groupNow ? { ...runtimeState.groupNow } : null,
    offset: { ...runtimeState.offset },
    rundown: { ...runtimeState.rundown },
    timer: { ...runtimeState.timer },
    _timer: { ...runtimeState._timer },
    _rundown: { ...runtimeState._rundown },
  };
}

/* clear data related to the current event, but leave in place data about the global run state
 * used when loading a new event but the playback is not interrupted
 */
export function clearEventData(at: Instant) {
  runtimeState.eventNow = null;
  runtimeState.eventNext = null;

  runtimeState.offset.absolute = 0;
  runtimeState.offset.relative = 0;
  runtimeState.offset.expectedFlagStart = null;
  runtimeState.offset.expectedGroupEnd = null;
  runtimeState.offset.expectedRundownEnd = null;

  runtimeState.rundown.selectedEventIndex = null;

  runtimeState.timer.playback = Playback.Stop;
  setClock(runtimeState, at);
  runtimeState.timer = { ...runtimeStorePlaceholder.timer };

  // when clearing, we maintain the total delay from the rundown
  runtimeState._timer.forceFinish = null;
  runtimeState._timer.startedAt = null;
  runtimeState._timer.pausedAt = null;
  runtimeState._timer.pausedDuration = 0 as Duration;
  runtimeState._timer.rollStartsAt = null;
  runtimeState._timer.hasFinished = false;
}

// clear all necessary data when doing a full stop and the event is unloaded
export function clearState(at: Instant) {
  runtimeState.eventNow = null;
  runtimeState.eventNext = null;
  runtimeState.eventFlag = null;
  runtimeState._flag = null;

  runtimeState.groupNow = null;
  runtimeState._group = null;
  setGroupStartedAt(runtimeState, null);

  runtimeState.rundown.selectedEventIndex = null;

  runtimeState.offset.absolute = 0;
  runtimeState.offset.relative = 0;
  runtimeState.offset.expectedRundownEnd = null;
  runtimeState.offset.expectedGroupEnd = null;
  runtimeState.offset.expectedFlagStart = null;

  runtimeState._end = null;

  runtimeState.timer.playback = Playback.Stop;
  setClock(runtimeState, at);
  runtimeState.timer = { ...runtimeStorePlaceholder.timer };

  // when clearing, we maintain the total delay from the rundown
  runtimeState._timer.forceFinish = null;
  runtimeState._timer.startedAt = null;
  runtimeState._timer.pausedAt = null;
  runtimeState._timer.pausedDuration = 0 as Duration;
  runtimeState._timer.rollStartsAt = null;
  runtimeState._timer.hasFinished = false;

  clearStartAnchor();
}

/** forgets where playback started, the next start anchors the offsets again */
function clearStartAnchor(state = runtimeState) {
  setStartEpoch(state, null);
  state.rundown.currentDay = null;
  state._dayZero = null;
  state._offsetBaseline = null;
}

/**
 * The timer base keeps instants, the store shows their time of day
 * these keep both in step
 */
function setClock(state: RuntimeState, at: Instant) {
  state._now = at;
  state.clock = timeCore.toTimeOfDay(at);
}

function setStartedAt(state: RuntimeState, startedAt: Maybe<Instant>) {
  state._timer.startedAt = startedAt;
  state.timer.startedAt = startedAt === null ? null : timeCore.toTimeOfDay(startedAt);
}

function setStartEpoch(state: RuntimeState, startEpoch: Maybe<Instant>) {
  state._startEpoch = startEpoch;
  state.rundown.actualStart = startEpoch === null ? null : timeCore.toTimeOfDay(startEpoch);
}

function setGroupStartedAt(state: RuntimeState, groupStartedAt: Maybe<Instant>) {
  state._groupStartedAt = groupStartedAt;
  state.rundown.actualGroupStart = groupStartedAt === null ? null : timeCore.toTimeOfDay(groupStartedAt);
}

/**
 * Captures what the runtime cannot rebuild from the rundown and the clock
 * Saved as the restore point, so playback survives a restart
 */
export function snapshotPlayback(state: Readonly<RuntimeState>, rundownId: string): RuntimeRestore {
  return {
    rundownId,
    playback: state.timer.playback,
    selectedEventId: state.eventNow?.id ?? null,
    startedAt: state._timer.startedAt,
    pausedAt: state._timer.pausedAt,
    pausedDuration: state._timer.pausedDuration,
    addedTime: state.timer.addedTime as Duration,
    startEpoch: state._startEpoch,
    dayZero: state._dayZero,
    offsetBaseline: state._offsetBaseline,
    groupStartedAt: state._groupStartedAt,
    rollStartsAt: state._timer.rollStartsAt,
  };
}

/**
 * Rebuilds the timer of the loaded event from a snapshot and the current clock
 */
function restorePlayback(state: RuntimeState, snapshot: RuntimeRestore) {
  state.timer.playback = snapshot.playback;
  state.timer.addedTime = snapshot.addedTime;
  setStartedAt(state, snapshot.startedAt);
  state._timer.pausedAt = snapshot.pausedAt;
  state._timer.pausedDuration = snapshot.pausedDuration;
  if (state.groupNow !== null) {
    setGroupStartedAt(state, snapshot.groupStartedAt);
  }

  if (restoreStartAnchor(state, snapshot)) {
    state._offsetBaseline = snapshot.offsetBaseline;
  }

  if (state._timer.startedAt !== null) {
    state.timer.current = getCurrent(currentInput(state));
    // the end may have passed while the server was down, finishing now would fire end actions late
    state._timer.hasFinished = state.timer.current <= timerConfig.triggerAhead;
    state.timer.elapsed = getElapsed(elapsedInput(state));
    state.timer.expectedFinish = getExpectedFinish(expectedFinishInput(state));
  }
  const { absolute, relative } = getRuntimeOffset(runtimeOffsetInput(state));
  state.offset.absolute = absolute;
  state.offset.relative = relative;
  updateExpectedTimes(state);
}

/** Puts back where playback started, and the rundown day it is on by the clock, if the snapshot has it */
function restoreStartAnchor(state: RuntimeState, snapshot: RuntimeRestore): boolean {
  const { startEpoch, dayZero } = snapshot;
  if (startEpoch === null || dayZero === null) return false;
  setStartEpoch(state, startEpoch);
  state._dayZero = dayZero;
  state.rundown.currentDay = timeCore.daysSinceStart(dayZero, state._now);
  return true;
}

export function setPhaseThresholds(thresholds: PhaseThresholds) {
  runtimeState._phaseThresholds = thresholds;
  resolveTimerPhases(runtimeState);
  runtimeState.timer.phase = getTimerPhase(timerPhaseInput(runtimeState));
}

function resolveTimerPhases(state: RuntimeState) {
  if (state.eventNow === null) {
    state.timer.timeWarning = null;
    state.timer.timeDanger = null;
    return;
  }
  const { timeWarning, timeDanger } = resolvePhaseThresholds(state.eventNow, state._phaseThresholds);
  state.timer.timeWarning = timeWarning;
  state.timer.timeDanger = timeDanger;
}

/**
 * Utility, allows updating data derived from the rundown
 * Expected times depend on the loaded entries, they are recalculated in updateAll()
 */
export function updateRundownData(metadata: RundownMetadata) {
  // we keep this in private state since there is no UI use case for it
  runtimeState._rundown.totalDelay = metadata.totalDelay;

  runtimeState.rundown.numEvents = metadata.timedEventOrder.length;
  runtimeState.rundown.plannedStart = metadata.firstStart;
  runtimeState.rundown.plannedEnd = metadata.firstStart === null ? null : metadata.firstStart + metadata.totalDuration;
}

/**
 * Loads a given event into state
 */
export function load(event: PlayableEvent, rundown: Rundown, metadata: RundownMetadata, at: Instant): boolean {
  clearEventData(at);

  const { timedEventOrder } = metadata;
  if (timedEventOrder.length === 0) {
    return false;
  }

  // filter rundown
  const eventIndex = timedEventOrder.findIndex((entryId) => entryId === event.id);
  if (eventIndex === -1) {
    return false;
  }

  // load events in memory along with their data
  loadNow(rundown, metadata, eventIndex);
  loadNext(rundown, metadata, eventIndex);
  loadGroupFlagAndEnd(rundown, metadata);
  resolveTimerPhases(runtimeState);

  // update state
  runtimeState.timer.playback = Playback.Armed;
  runtimeState.timer.duration = calculateDuration(event.timeStart, event.timeEnd);
  runtimeState.timer.current = getCurrent(currentInput(runtimeState));
  runtimeState.rundown.numEvents = metadata.timedEventOrder.length;
  return event.id === runtimeState.eventNow?.id;
}

/**
 * Loads current event and its public counterpart
 */
export function loadNow(
  rundown: Rundown,
  metadata: RundownMetadata,
  eventIndex: MaybeNumber = runtimeState.rundown.selectedEventIndex,
) {
  if (eventIndex === null) {
    // reset the state to indicate there is no selection
    runtimeState.rundown.selectedEventIndex = null;
    runtimeState.eventNow = null;
    return;
  }

  const eventId = metadata.timedEventOrder[eventIndex];
  if (!eventId) {
    runtimeState.eventNow = null;
    return;
  }
  const event = rundown.entries[eventId] as PlayableEvent;
  runtimeState.rundown.selectedEventIndex = eventIndex;
  runtimeState.eventNow = event;
}

/**
 * Loads the next event and its public counterpart
 */
export function loadNext(
  rundown: Rundown,
  metadata: RundownMetadata,
  eventIndex: MaybeNumber = runtimeState.rundown.selectedEventIndex,
) {
  if (eventIndex === null) {
    // reset the state to indicate there is no future event
    runtimeState.eventNext = null;
    return;
  }
  const nowPlayableIndex = getPlayableIndexFromTimedIndex(metadata, eventIndex);

  if (nowPlayableIndex === null || nowPlayableIndex > metadata.playableEventOrder.length - 2) {
    // we cound not find the event now or the event now is the last playable event
    runtimeState.eventNext = null;
    return;
  }
  const nextId = metadata.playableEventOrder[nowPlayableIndex + 1];
  if (!nextId) {
    runtimeState.eventNext = null;
    return;
  }
  runtimeState.eventNext = rundown.entries[nextId] as PlayableEvent;
}

/**
 * Loads the snapshot's event and continues its playback where the snapshot left it
 */
export function resume(
  snapshot: RuntimeRestore,
  event: PlayableEvent,
  rundown: Rundown,
  metadata: RundownMetadata,
  at: Instant,
) {
  if (load(event, rundown, metadata, at)) {
    restorePlayback(runtimeState, snapshot);
  }
}

/**
 * We only pass an event if we are hot reloading
 * @param {PlayableEvent} event only passed if we are changing the data if a playing timer
 */
export function updateLoaded(event?: PlayableEvent): string | undefined {
  // if there is no event loaded, nothing to do
  if (runtimeState.eventNow === null) {
    return;
  }

  // we only pass an event for hot reloading, ie: the event has changed
  if (event) {
    runtimeState.eventNow = event;

    // update data which is duplicate between eventNow and timer objects
    runtimeState.timer.duration = calculateDuration(runtimeState.eventNow.timeStart, runtimeState.eventNow.timeEnd);
    runtimeState.timer.current = getCurrent(currentInput(runtimeState));
    runtimeState.timer.expectedFinish = getExpectedFinish(expectedFinishInput(runtimeState));

    return runtimeState.eventNow.id;
  }

  // reset changes to timer progress
  runtimeState.timer.playback = Playback.Armed;

  runtimeState.timer.duration = calculateDuration(runtimeState.eventNow.timeStart, runtimeState.eventNow.timeEnd);
  runtimeState.timer.current = runtimeState.timer.duration;

  setStartedAt(runtimeState, null);
  runtimeState._timer.hasFinished = false;
  runtimeState.timer.addedTime = 0;
  runtimeState._timer.pausedAt = null;

  // this could be looked after by the timer
  runtimeState.timer.elapsed = null;
  runtimeState.timer.expectedFinish = getExpectedFinish(expectedFinishInput(runtimeState));

  return runtimeState.eventNow.id;
}

/**
 * Used in situations when we want to hot-reload all events without interrupting timer
 * @returns how many rundown days later the run now counts today, see keepLoadedToday()
 */
export function updateAll(rundown: Rundown, metadata: RundownMetadata): Day {
  const previousEvent = runtimeState.eventNow;
  // event now might have moved so we find the event now id and recalculate the the index again
  // a missing event is passed as null: the default index would load whichever event took its place
  const foundIndex = metadata.timedEventOrder.findIndex((id) => id === runtimeState.eventNow?.id);
  const eventNowIndex = foundIndex >= 0 ? foundIndex : null;

  loadNow(rundown, metadata, eventNowIndex);
  loadNext(rundown, metadata, eventNowIndex);
  const daysMoved = keepLoadedToday(runtimeState, previousEvent);
  updateLoaded(runtimeState.eventNow ?? undefined);
  const { eventNow, _dayZero } = runtimeState;
  if (runtimeState._timer.rollStartsAt !== null && eventNow !== null && _dayZero !== null) {
    // the wait follows the event's new time, delay and rundown day in the run roll is in
    // a wait which has now passed ends on the next update, where roll decides what starts and reports it
    setRollWait(runtimeState, eventNow, _dayZero);
    // roll would hold the events after one it no longer plays, eg: moved out of schedule order
    if (!getRollEvents(rundown, metadata).includes(eventNow)) runtimeState._timer.rollStartsAt = runtimeState._now;
  }
  loadGroupFlagAndEnd(rundown, metadata);
  resolveTimerPhases(runtimeState);
  if (isPlaybackActive(runtimeState.timer.playback)) updateExpectedTimes();
  return daysMoved;
}

/**
 * Moves day zero when an edit puts the loaded event on another rundown day, eg: earlier times pasted above it
 * What is on air stays today, or the offset would jump by whole days
 * A roll wait is for a rundown day still to come, so it follows the edit instead, see updateAll()
 * @returns how many rundown days later the run now counts today
 */
function keepLoadedToday(state: RuntimeState, previous: Maybe<PlayableEvent>): Day {
  const { eventNow, _dayZero, _timer } = state;
  if (previous === null || eventNow === null || _dayZero === null || _timer.rollStartsAt !== null) return 0 as Day;
  const daysLater = eventNow.dayOffset - previous.dayOffset;
  if (daysLater === 0) return 0 as Day;

  // an event given a new start may itself have crossed midnight, so its day is found as when Play starts it
  const dayZero =
    eventNow.timeStart === previous.timeStart
      ? timeCore.instantOnDay(_dayZero, -daysLater as Day, 0 as TimeOfDay)
      : closestDayZero(eventNow, _timer.startedAt ?? state._now);
  state._dayZero = dayZero;
  state.rundown.currentDay = timeCore.daysSinceStart(dayZero, state._now);
  return timeCore.daysSinceStart(dayZero, _dayZero);
}

/**
 * Starts the loaded event, or resumes it from a pause
 * @param rollStart - roll starts the event in Roll, backdated to when it starts, in the run at dayZero
 */
export function start(
  at: Instant,
  state: RuntimeState = runtimeState,
  rollStart?: { startsAt: Instant; dayZero: Instant },
): boolean {
  if (state.eventNow === null) {
    return false;
  }
  if (state.timer.playback === Playback.Play) {
    return false;
  }

  setClock(state, at);
  state.timer.secondaryTimer = null;
  state._timer.rollStartsAt = null;

  // add paused time if it exists
  if (state._timer.pausedAt !== null) {
    const timeToAdd = timeCore.wallTimeSince(at, state._timer.pausedAt);
    state.timer.addedTime += timeToAdd;
    state._timer.pausedDuration = (state._timer.pausedDuration + timeToAdd) as Duration;
    state._timer.pausedAt = null;
  }

  const startedAt = rollStart?.startsAt ?? at;
  if (state._timer.startedAt === null) {
    setStartedAt(state, startedAt);
  }

  if (state._startEpoch === null) {
    // Play finds the day closest to the plan, roll knows it, as it may start an event more than half a day late
    state._dayZero = rollStart?.dayZero ?? closestDayZero(state.eventNow, startedAt);
    setStartEpoch(state, startedAt);
    state.rundown.currentDay = timeCore.daysSinceStart(state._dayZero, at);
  }

  if (state.groupNow !== null && state._groupStartedAt === null) {
    setGroupStartedAt(state, startedAt);
  }

  state.timer.playback = rollStart === undefined ? Playback.Play : Playback.Roll;
  state.timer.current = getCurrent(currentInput(state));
  state.timer.expectedFinish = getExpectedFinish(expectedFinishInput(state));
  state.timer.elapsed = getElapsed(elapsedInput(state));

  // update timer phase
  runtimeState.timer.phase = getTimerPhase(timerPhaseInput(runtimeState));

  // update offset
  const { absolute, relative } = getRuntimeOffset(runtimeOffsetInput(runtimeState));
  runtimeState.offset.absolute = absolute;
  runtimeState.offset.relative = relative;

  // as long as there is a timer, we need an planned end
  // eslint-disable-next-line no-unused-labels -- dev code path
  DEV: {
    if (state.rundown.plannedEnd === null) {
      throw new Error('runtimeState.start: invalid state received');
    }
  }

  updateExpectedTimes();
  return true;
}

export function pause(at: Instant, state: RuntimeState = runtimeState): boolean {
  if (state.timer.playback !== Playback.Play) {
    return false;
  }

  state.timer.playback = Playback.Pause;
  setClock(state, at);
  state._timer.pausedAt = at;
  return true;
}

export function stop(at: Instant, state: RuntimeState = runtimeState): boolean {
  if (state.timer.playback === Playback.Stop) {
    return false;
  }
  clearState(at);
  return true;
}

/**
 * Exposes functionality to add user time to the timer externally
 */
export function addTime(amount: number, at: Instant) {
  if (runtimeState.timer.current === null) {
    return false;
  }

  // as long as there is a timer, we need an expected finish
  // eslint-disable-next-line no-unused-labels -- dev code path
  DEV: {
    if (runtimeState.timer.expectedFinish === null) {
      throw new Error('runtimeState.addTime: invalid state received');
    }
  }

  // handle edge cases
  // !!! we need to handle side effects before updating the state
  const willGoNegative = amount < 0 && Math.abs(amount) > runtimeState.timer.current;

  if (willGoNegative && !runtimeState._timer.hasFinished) {
    // set finished time so side effects are triggered
    runtimeState._timer.forceFinish = at;
  } else {
    const willGoPositive = runtimeState.timer.current < 0 && runtimeState.timer.current + amount > 0;
    if (willGoPositive) {
      runtimeState._timer.hasFinished = false;
    }
  }

  // we can update the state after handling the side effects
  runtimeState.timer.addedTime += amount;
  runtimeState.timer.current += amount;
  runtimeState.timer.elapsed = getElapsed(elapsedInput(runtimeState));

  // update runtime delays: over - under
  const { absolute, relative } = getRuntimeOffset(runtimeOffsetInput(runtimeState));
  runtimeState.offset.absolute = absolute;
  runtimeState.offset.relative = relative;
  runtimeState.timer.expectedFinish = getExpectedFinish(expectedFinishInput(runtimeState));
  updateExpectedTimes();

  return true;
}

/**
 * Time until the next playback boundary, see getTimeToBoundary()
 * Reads the state directly since this is checked on every tick
 */
export function getTimeToNextBoundary(): MaybeNumber {
  return getTimeToBoundary({
    playback: runtimeState.timer.playback,
    current: runtimeState.timer.current as Maybe<Duration>,
    secondaryTimer: runtimeState.timer.secondaryTimer as Maybe<Duration>,
    hasFinished: runtimeState._timer.hasFinished,
    triggerAhead: timerConfig.triggerAhead as Duration,
  });
}

/**
 * hasClockJumped: the clock jumped out of the playing event, eg: the system slept or the clock was set
 * A jump is a long gap since the update or command before, so a short event lateness used up, finishing at once, is
 * no jump. A jump forward past the event's end finishes it, one back before its start leaves it unfinished
 */
export type UpdateResult =
  | { hasTimerFinished: false; hasSecondaryTimerFinished: boolean; hasClockJumped: boolean }
  | {
      hasTimerFinished: true;
      /** when the timer reached its end */
      finishedAt: Instant;
      hasClockJumped: boolean;
      hasSecondaryTimerFinished: false;
    };

export function update(at: Instant): UpdateResult {
  const hasClockJumped = Math.abs(timeCore.timeSince(at, runtimeState._now)) > timerConfig.skipLimit;
  // 0. there are some things we always do
  setClock(runtimeState, at); // we update the clock on every update call

  // 1. is playback idle?
  if (!isPlaybackActive(runtimeState.timer.playback)) {
    return updateIfIdle();
  }

  // before the day zero of a run roll waits to start it is negative, so expected starts stay on the calendar
  if (runtimeState._dayZero !== null) {
    runtimeState.rundown.currentDay = timeCore.daysSinceStart(runtimeState._dayZero, at);
  }

  // 2. are we waiting to roll?
  const { rollStartsAt } = runtimeState._timer;
  if (runtimeState.timer.playback === Playback.Roll && rollStartsAt !== null) {
    const wait = updateRollWait(runtimeState, rollStartsAt);
    return { hasTimerFinished: false, hasSecondaryTimerFinished: wait <= 0, hasClockJumped: false };
  }

  // 3. at this point we know that we are playing an event
  // reset data
  runtimeState.timer.secondaryTimer = null;

  // eslint-disable-next-line no-unused-labels -- dev code path
  DEV: {
    if (runtimeState.timer.duration === null) {
      throw new Error('runtimeState.update: invalid state received');
    }
  }

  // update timer state
  runtimeState.timer.current = getCurrent(currentInput(runtimeState));
  runtimeState.timer.expectedFinish = getExpectedFinish(expectedFinishInput(runtimeState));
  runtimeState.timer.phase = getTimerPhase(timerPhaseInput(runtimeState));
  runtimeState.timer.elapsed = getElapsed(elapsedInput(runtimeState));

  // update runtime, needs up-to-date timer state
  const { absolute, relative } = getRuntimeOffset(runtimeOffsetInput(runtimeState));
  runtimeState.offset.absolute = absolute;
  runtimeState.offset.relative = relative;

  const finishedNow =
    Boolean(runtimeState._timer.forceFinish) ||
    (runtimeState.timer.current <= timerConfig.triggerAhead && !runtimeState._timer.hasFinished);

  updateExpectedTimes();
  if (!finishedNow) {
    // a jump forward which stays in the event, or one past its end once it finished, leaves playback where it is
    const { startedAt } = runtimeState._timer;
    const isBeforeStart = startedAt !== null && timeCore.timeUntil(at, startedAt) > 0;
    return {
      hasTimerFinished: false,
      hasSecondaryTimerFinished: false,
      hasClockJumped: hasClockJumped && isBeforeStart,
    };
  }

  // the end is detected ahead of time or on a later tick, the remaining time places it exactly
  runtimeState._timer.hasFinished = true;
  const finishedAt =
    runtimeState._timer.forceFinish ?? timeCore.addDuration(at, runtimeState.timer.current as Duration);
  runtimeState._timer.forceFinish = null;
  return { hasTimerFinished: true, finishedAt, hasClockJumped, hasSecondaryTimerFinished: false };

  function updateIfIdle(): UpdateResult {
    // if nothing is running, nothing to do
    return { hasTimerFinished: false, hasSecondaryTimerFinished: false, hasClockJumped: false };
  }
}

/** Counts down to the event roll waits for, see setRollWait() */
function updateRollWait(state: RuntimeState, rollStartsAt: Instant): Duration {
  const wait = timeCore.timeUntil(state._now, rollStartsAt);
  state.timer.phase = TimerPhase.Pending;
  state.timer.secondaryTimer = wait;
  return wait;
}

/** Starts roll, or starts the event it waits for once due, see nextRollStep() */
export function roll(rundown: Rundown, metadata: RundownMetadata, at: Instant): RollStep {
  const { playback } = runtimeState.timer;
  if (playback === Playback.Play || playback === Playback.Pause) {
    // roll from a pause resumes the event as Play would, keeping its progress, time given and offset
    if (playback === Playback.Pause) start(at);
    // roll takes over the playing event as it is
    runtimeState.timer.playback = Playback.Roll;
    return { type: 'takeover' };
  }
  return decideAndApply(rollInput(), rundown, metadata, at);
}

/**
 * Moves roll on from the event which finished
 * It ended for roll when it ran out, so time the clock jumped or a late tick is no lateness, but an end detected ahead
 * of time is not in the future
 * @param finishedAt - when the event ran out, see UpdateResult
 */
export function rollNext(rundown: Rundown, metadata: RundownMetadata, at: Instant, finishedAt: Instant): RollStep {
  const eventId = runtimeState.eventNow?.id ?? null;
  const dayZero = runtimeState._dayZero;
  const endedAt = finishedAt < at ? finishedAt : at;
  const input: RollInput =
    dayZero === null ? { eventId, playback: 'stopped' } : { eventId, dayZero, playback: 'finished', endedAt };
  return decideAndApply(input, rundown, metadata, at);
}

/**
 * Rolls again after a restart as after a time skip: roll finds its place by the clock in the run the restore point saved
 * The run keeps where it started, so the rundown day goes on, roll spec "When roll loses its place, it finds it again by the clock, in the run it was in"
 */
export function resumeRoll(
  snapshot: RuntimeRestore,
  rundown: Rundown,
  metadata: RundownMetadata,
  at: Instant,
): RollStep {
  setClock(runtimeState, at);
  const { selectedEventId: eventId, rollStartsAt } = snapshot;
  const event =
    eventId !== null && metadata.playableEventOrder.includes(eventId)
      ? (rundown.entries[eventId] as PlayableEvent)
      : null;

  // roll was playing an event which is still in the rundown: it comes back as Play's restore brings it back, with its
  // progress, time added, pauses, an early or late start and its offset, and sends nothing again
  if (event !== null && rollStartsAt === null) {
    const step = resumeRollPlaying(snapshot, event, rundown, metadata, at);
    if (step !== null) return step;
  }

  const { dayZero } = snapshot;
  // without a run to go back to, eg: the event roll waited for to start a run was deleted, roll starts again
  const wasInRun = snapshot.startEpoch !== null || (event !== null && rollStartsAt !== null);
  if (dayZero === null || !wasInRun) {
    return decideAndApply({ eventId: null, playback: 'stopped' }, rundown, metadata, at);
  }
  const step = nextRollStep(
    { eventId, dayZero, playback: 'resync', wasPlaying: rollStartsAt === null },
    rundown,
    metadata,
    at,
  );
  // roll which starts nothing leaves no run behind
  if (step.type !== 'over') restoreStartAnchor(runtimeState, snapshot);
  applyRollStep(step, dayZero, rundown, metadata, at);
  // back in the run and the group it was in, the group keeps its start, as Play's restore does
  const { groupNow } = runtimeState;
  const savedGroupId = event?.parent ?? null;
  const isSameGroup = groupNow !== null && groupNow.id === savedGroupId && runtimeState._dayZero === dayZero;
  if (isSameGroup && snapshot.groupStartedAt !== null) setGroupStartedAt(runtimeState, snapshot.groupStartedAt);
  return step;
}

/**
 * Puts back the event roll was playing with its saved timer, see resumeRoll()
 * @returns null if there is no timer to put back, roll then finds its place by the clock
 */
function resumeRollPlaying(
  snapshot: RuntimeRestore,
  event: PlayableEvent,
  rundown: Rundown,
  metadata: RundownMetadata,
  at: Instant,
): RollStep | null {
  if (snapshot.startedAt === null || snapshot.startEpoch === null || snapshot.dayZero === null) return null;
  if (!load(event, rundown, metadata, at)) return null;
  restorePlayback(runtimeState, snapshot);
  const { current } = runtimeState.timer;
  if (current !== null && current > 0) {
    // roll advances when the event ends, also an end only the next tick reaches
    runtimeState._timer.hasFinished = false;
    return { type: 'takeover' };
  }

  // the event ran out while the server was down: roll goes on from when it ended, as after a stall over its end,
  // without the event's end actions, which would run late
  return rollNext(rundown, metadata, at, timeCore.addDuration(at, (current ?? 0) as Duration));
}

function rollInput(): RollInput {
  const { timer, _timer, eventNow } = runtimeState;
  const eventId = eventNow?.id ?? null;
  const dayZero = runtimeState._dayZero;
  // a roll from Stop or a loaded event goes by the clock, a run left by earlier playback is not its own
  if (timer.playback !== Playback.Roll || dayZero === null) return { eventId, playback: 'stopped' };
  if (_timer.rollStartsAt !== null) return { eventId, dayZero, playback: 'waiting' };
  // the clock jumped back before the rolling event, see update(), which roll finds again on plan
  return { eventId, dayZero, playback: 'resync', wasPlaying: true };
}

function decideAndApply(input: RollInput, rundown: Rundown, metadata: RundownMetadata, at: Instant): RollStep {
  const step = nextRollStep(input, rundown, metadata, at);
  applyRollStep(step, input.playback === 'stopped' ? null : input.dayZero, rundown, metadata, at);
  return step;
}

/**
 * Applies a step as Play loads and starts an event
 * @param runDayZero - day zero of the run roll was in, an event placed in another run starts its own
 */
function applyRollStep(
  step: RollStep,
  runDayZero: Maybe<Instant>,
  rundown: Rundown,
  metadata: RundownMetadata,
  at: Instant,
) {
  if (step.type === 'takeover') return;
  if (step.type === 'over') {
    // roll with nothing left to roll to, eg: only count to end events with no time left, stops rather than sit in Roll
    // on a finished event, or in a wait which would end again on every update
    if (runtimeState.timer.playback === Playback.Roll) clearState(at);
    return;
  }

  const event = rundown.entries[step.eventId] as PlayableEvent;
  if (step.loads && !load(event, rundown, metadata, at)) {
    throw new Error(`Roll could not load event ${step.eventId}`);
  }
  if (step.dayZero !== runDayZero) {
    clearStartAnchor();
    // a daily loop starts its group again in each run
    setGroupStartedAt(runtimeState, null);
  }

  if (step.type === 'wait') {
    runtimeState.timer.playback = Playback.Roll;
    setRollWait(runtimeState, event, step.dayZero);
    return;
  }

  // an event which starts on its delayed plan leaves a reset nothing to measure from
  if (step.startsAt === scheduledStart(event, step.dayZero)) runtimeState._offsetBaseline = null;
  start(at, runtimeState, step);
}

/** Waits for an event's delayed start, which is on plan, so the wait carries no offset and a reset has nothing to measure from */
function setRollWait(state: RuntimeState, event: PlayableEvent, dayZero: Instant) {
  state._dayZero = dayZero;
  state.rundown.currentDay = timeCore.daysSinceStart(dayZero, state._now);
  state._timer.rollStartsAt = scheduledStart(event, dayZero);
  state.offset.absolute = 0;
  state.offset.relative = 0;
  state._offsetBaseline = null;
  updateRollWait(state, state._timer.rollStartsAt);
}

/** Day zero which puts the event's delayed start closest to when it started, eg: of a run Play starts */
function closestDayZero(event: PlayableEvent, startedAt: Instant): Instant {
  const startDay = findDayOffset(getDelayedStart(event), timeCore.toTimeOfDay(startedAt)) + event.dayOffset;
  return timeCore.instantOnDay(startedAt, -startDay as Day, 0 as TimeOfDay);
}

/**
 * calculates and sets values directly in state
 * - offset.expectedRundownEnd
 * - offset.expectedGroupEnd
 * - offset.expectedFlagStart
 */
function updateExpectedTimes(state = runtimeState) {
  const { offset, rundown } = state;

  if (!state.eventNow) {
    offset.expectedRundownEnd = null;
    offset.expectedGroupEnd = null;
    offset.expectedFlagStart = null;
    return;
  }

  const expectedTimes = getExpectedTimes({
    offset: { absolute: offset.absolute as Duration, relative: offset.relative as Duration },
    currentDay: rundown.currentDay! as Day,
    group: state.groupNow ? state._group : null,
    flag: state.eventFlag ? state._flag : null,
    end: state._end,
  });
  offset.expectedGroupEnd = expectedTimes.expectedGroupEnd;
  offset.expectedFlagStart = expectedTimes.expectedFlagStart;
  offset.expectedRundownEnd = expectedTimes.expectedRundownEnd;
}

/**
 * The timer calculations take explicit inputs
 * these read them from the runtime state, typing its numeric fields by their temporal meaning
 */
function currentInput(state: RuntimeState): CurrentInput {
  // eslint-disable-next-line no-unused-labels -- dev code path
  DEV: {
    if (state.eventNow === null || state.timer.duration === null) {
      throw new Error('runtimeState.currentInput: invalid state received');
    }
  }
  const { eventNow, timer } = state;
  return {
    clock: state.clock,
    event: {
      countToEnd: eventNow.countToEnd,
      timeStart: eventNow.timeStart as TimeOfDay,
      dayOffset: eventNow.dayOffset,
    },
    currentDay: state.rundown.currentDay as Maybe<Day>,
    sinceStart: sinceStart(state),
    duration: timer.duration as Duration,
    addedTime: timer.addedTime as Duration,
    pausedTime: pausedTime(state),
  };
}

function expectedFinishInput(state: RuntimeState): ExpectedFinishInput {
  const { eventNow, timer } = state;
  return {
    event: eventNow && { countToEnd: eventNow.countToEnd, timeEnd: eventNow.timeEnd as TimeOfDay },
    startedAt: timer.startedAt as Maybe<TimeOfDay>,
    duration: timer.duration as Maybe<Duration>,
    addedTime: timer.addedTime as Duration,
    pausedTime: pausedTime(state),
  };
}

function elapsedInput(state: RuntimeState): ElapsedInput {
  return {
    sinceStart: sinceStart(state),
    pausedDuration: state._timer.pausedDuration,
  };
}

/** wall clock time from the start of the loaded event to the pause, or to now when running */
function sinceStart(state: RuntimeState): Maybe<Duration> {
  const { startedAt, pausedAt } = state._timer;
  if (startedAt === null) return null;
  return timeCore.wallTimeSince(pausedAt ?? state._now, startedAt);
}

/** wall clock time spent in the ongoing pause */
function pausedTime(state: RuntimeState): Duration {
  const { pausedAt } = state._timer;
  return pausedAt === null ? (0 as Duration) : timeCore.wallTimeSince(state._now, pausedAt);
}

function runtimeOffsetInput(state: RuntimeState): RuntimeOffsetInput {
  const { eventNow, timer } = state;
  return {
    event: eventNow && {
      countToEnd: eventNow.countToEnd,
      timeStart: eventNow.timeStart as TimeOfDay,
      dayOffset: eventNow.dayOffset,
      delay: eventNow.delay as Duration,
    },
    startedAt: timer.startedAt as Maybe<TimeOfDay>,
    current: timer.current as Maybe<Duration>,
    addedTime: timer.addedTime as Duration,
    pausedTime: pausedTime(state),
    startDayOffset: startedAtDay(state),
    offsetBaseline: state._offsetBaseline,
  };
}

/**
 * The offset there would be now if the loaded event was edited into the given one, the state stays as it is
 * The runtime has no offset for an armed event, here one past its start counts as starting now
 */
export function getOffsetWithEvent(
  event: PlayableEvent,
): Pick<Offset, 'absolute' | 'relative'> & { startedLate: number } {
  const startDay = startedAtDay(runtimeState);
  if (runtimeState.timer.startedAt === null || startDay === null) {
    const startedLate = runtimeState.timer.playback === Playback.Armed ? getOverdueStart(event, runtimeState.clock) : 0;
    // a count to end event holds its deadline for as long as there is time left
    const late = event.countToEnd ? Math.max(0, startedLate + event.delay - event.duration) : startedLate;
    return { absolute: late, relative: late, startedLate };
  }

  const duration = calculateDuration(event.timeStart, event.timeEnd);
  const state: RuntimeState = { ...runtimeState, eventNow: event, timer: { ...runtimeState.timer, duration } };
  state.timer.current = getCurrent(currentInput(state));
  const startedLate = runtimeState.timer.startedAt - getDelayedStart(event) + (startDay - event.dayOffset) * dayInMs;
  return { ...getRuntimeOffset(runtimeOffsetInput(state)), startedLate };
}

/** The rundown day the current event started on */
export function startedAtDay(state: DeepReadonly<RuntimeState>): Maybe<Day> {
  const { startedAt } = state._timer;
  return startedAt === null || state._dayZero === null ? null : timeCore.daysSinceStart(state._dayZero, startedAt);
}

function timerPhaseInput(state: RuntimeState): TimerPhaseInput {
  const { timer } = state;
  const hasThresholds = timer.timeWarning !== null && timer.timeDanger !== null;
  return {
    playback: timer.playback,
    current: timer.current as Maybe<Duration>,
    secondaryTimer: timer.secondaryTimer as Maybe<Duration>,
    event: hasThresholds
      ? { timeDanger: timer.timeDanger as Duration, timeWarning: timer.timeWarning as Duration }
      : null,
  };
}

/**
 * Finds the loaded event's group end, next flag and rundown end
 * The loaded event is located in the timed order by its ID, so a loaded event which is skipped still has downstream events
 */
export function loadGroupFlagAndEnd(
  rundown: Rundown,
  metadata: RundownMetadata,
  state = runtimeState, // used for testing
) {
  const previousGroup = state.groupNow?.id;
  state.groupNow = null;
  state._group = null;
  state.eventFlag = null;
  state._flag = null;
  state._end = null;

  if (state.eventNow === null) {
    setGroupStartedAt(state, null);
    return;
  }

  const loadedId = state.eventNow.id;
  const currentGroupId = state.eventNow.parent;
  const { entries } = rundown;

  const orderInGroup = currentGroupId ? (entries[currentGroupId] as OntimeGroup).entries : null;
  state.groupNow = currentGroupId ? (entries[currentGroupId] as OntimeGroup) : null;
  const lastEventInGroup = orderInGroup ? getLastEventNormal(rundown.entries, orderInGroup).lastEvent : null;

  if (previousGroup !== currentGroupId) {
    setGroupStartedAt(state, null);
  }

  const links = getLinksToLoaded(entries, metadata.timedEventOrder, loadedId);
  const toExpected = (event: OntimeEvent, { totalGap, overlapPush, isLinkedToLoaded }: LinkToLoaded) => ({
    event,
    accumulatedGap: totalGap,
    overlapPush,
    isLinkedToLoaded,
    isLoaded: event.id === loadedId,
  });

  const groupEndLink = lastEventInGroup ? links.get(lastEventInGroup.id) : undefined;
  if (lastEventInGroup && groupEndLink) {
    state._group = toExpected(lastEventInGroup, groupEndLink);
  }

  // the loaded event is not allowed to be the next flag
  const flagId = metadata.flags.find((id) => id !== loadedId && links.has(id));
  if (flagId) {
    const flag = entries[flagId] as PlayableEvent; // flags only hold playable events
    state.eventFlag = flag;
    state._flag = toExpected(flag, links.get(flagId) as LinkToLoaded);
  }

  const lastID = metadata.playableEventOrder.at(-1);
  if (lastID) {
    // the last event is upstream when a skipped event is loaded after it
    const endLink = links.get(lastID) ?? { totalGap: 0, overlapPush: 0, isLinkedToLoaded: true };
    state._end = toExpected(entries[lastID] as OntimeEvent, endLink);
  }
}

/**
 * Measures the offset from now: what is running stays, the schedule after it moves by the current offset
 * The absolute offset, which roll and the hard outs follow, is unchanged
 */
export function resetOffset(): boolean {
  const { timer, offset } = runtimeState;
  if (!isPlaybackActive(timer.playback) || runtimeState._startEpoch === null || offset.relative === 0) {
    return false;
  }
  // a reset which lands on the plan stores no baseline
  setOffsetBaseline(runtimeState, offset.absolute === 0 ? null : (offset.absolute as Duration));
  return true;
}

/** Measures the offset from the plan again, undoing a reset */
export function clearOffsetReset(): boolean {
  if (runtimeState._offsetBaseline === null) {
    return false;
  }
  setOffsetBaseline(runtimeState, null);
  return true;
}

/** A reset only moves the relative offset, the absolute offset stays as it is */
function setOffsetBaseline(state: RuntimeState, baseline: Maybe<Duration>) {
  state._offsetBaseline = baseline;
  state.offset.relative = state.offset.absolute - (baseline ?? 0);
  updateExpectedTimes(state);
}
