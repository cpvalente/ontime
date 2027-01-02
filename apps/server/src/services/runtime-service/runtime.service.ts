import { deepEqual } from 'fast-equals';
import {
  Day,
  EndAction,
  EntryId,
  Instant,
  LogOrigin,
  OntimeEvent,
  Playback,
  RefetchKey,
  RuntimeStore,
  TimerLifeCycle,
  TimerPhase,
  isOntimeEvent,
  isPlayableEvent,
} from 'ontime-types';
import { getErrorMessage, millisToString, validatePlayback } from 'ontime-utils';

import { triggerAutomations } from '../../api-data/automation/automation.service.js';
import * as logger from '../../api-data/logs/logs.service.js';
import { moveReportDays, triggerReportEntry } from '../../api-data/report/report.service.js';
import {
  getCurrentRundown,
  getCurrentRundownId,
  getEntryWithId,
  getRundownMetadata,
} from '../../api-data/rundown/rundown.dao.js';
import { cloneEntryData, isLoadedPlayable } from '../../api-data/rundown/rundown.utils.js';
import { getSettings } from '../../api-data/settings/settings.dao.js';
import * as timeCore from '../../lib/time-core/timeCore.js';
import { timerConfig } from '../../setup/config.js';
import { eventStore } from '../../stores/EventStore.js';
import * as runtimeState from '../../stores/runtimeState.js';
import type { RuntimeState } from '../../stores/runtimeState.js';
import { type Change, onChange } from '../change-service/change.service.js';
import { restoreService } from '../restore-service/restore.service.js';
import type { RuntimeRestore } from '../restore-service/restore.types.js';
import { followLoadedEvent, onClockTick } from '../teleprompter-service/teleprompter.service.js';
import { type RollStep, findNextRollEvent } from './roll.utils.js';
import {
  findNextPlayableId,
  findNextPlayableWithCue,
  findPreviousPlayableId,
  getEventAtIndex,
  getShouldClockUpdate,
  getShouldOffsetUpdate,
  getShouldTimerUpdate,
  isNewSecond,
} from './runtime.utils.js';
import { createTickingTimer } from './tickingTimer.js';

/**
 * Service manages runtime status of app
 * Coordinating with necessary services
 * A command or tick has one instant, used by every transition it makes;
 * a command takes it as its last parameter, defaulting to the clock
 */
class RuntimeService {
  /** calculates at 30fps, read by broadcastResult to anticipate the next boundary */
  readonly timer = createTickingTimer({
    interval: timerConfig.updateRate,
    onTick: (at) => this.checkTimerUpdate(runtimeState.update(at), at),
  });
  private lastIntegrationClockUpdate = -1;
  private lastIntegrationTimerValue = -1;
  /** a command can also change the phase, eg: taking time away, so ticks compare with what was announced */
  private announcedPhase = TimerPhase.None;
  private stopListening: (() => void) | undefined;

  /** last known state */
  static previousState: RuntimeState;

  constructor() {
    RuntimeService.previousState = {} as RuntimeState;
  }

  /** Measures the offset from now, the schedule after the running event moves with it */
  @broadcastResult
  public resetOffset(): boolean {
    const didReset = runtimeState.resetOffset();
    if (didReset) {
      logger.info(LogOrigin.Playback, 'Offset reset');
    }
    return didReset;
  }

  /** Measures the offset from the plan again */
  @broadcastResult
  public clearOffsetReset(): boolean {
    const didClear = runtimeState.clearOffsetReset();
    if (didClear) {
      logger.info(LogOrigin.Playback, 'Offset back to plan');
    }
    return didClear;
  }

  /**
   * Checks result of an update and notifies integrations as needed
   * */
  @broadcastResult
  private checkTimerUpdate(result: runtimeState.UpdateResult, at: Instant) {
    const newState = runtimeState.getState();
    // 1. find if we need to dispatch integrations related to the phase
    if (this.announcedPhase !== newState.timer.phase) {
      this.announcedPhase = newState.timer.phase;
      if (newState.timer.phase === TimerPhase.Warning) {
        emitLifecycle({ cycle: TimerLifeCycle.onWarning, state: newState });
      } else if (newState.timer.phase === TimerPhase.Danger) {
        emitLifecycle({ cycle: TimerLifeCycle.onDanger, state: newState });
      }
    }

    // 2. roll moves on by itself, the runtime decides where to
    if (newState.timer.playback === Playback.Roll) {
      if (result.hasSecondaryTimerFinished) {
        // the loaded event we were waiting for is due
        this.handleRollTransition(newState, at, () => runtimeState.roll(getCurrentRundown(), getRundownMetadata(), at));
      } else if (result.hasTimerFinished) {
        emitLifecycle({ cycle: TimerLifeCycle.onFinish, state: newState });
        this.handleRollTransition(newState, at, () =>
          runtimeState.rollNext(getCurrentRundown(), getRundownMetadata(), at, result.finishedAt),
        );
      } else if (result.hasClockJumped) {
        // roll finds its place again by the clock, the time given to the event is lost
        logger.warning(LogOrigin.Playback, 'Roll reloaded', { reason: 'time-skip' });
        this.handleRoll(at, true);
      }
    }

    // 3. find if we need to process actions related to the timer finishing
    if (newState.timer.playback === Playback.Play && result.hasTimerFinished) {
      emitLifecycle({ cycle: TimerLifeCycle.onFinish, state: newState });

      // handle end action if there was a timer playing
      // actions are added to the queue stack to ensure that the order of operations is maintained
      if (newState.eventNow) {
        if (newState.eventNow.endAction === EndAction.LoadNext) {
          logger.info(LogOrigin.Playback, 'End action triggered', {
            action: 'load-next',
            ...eventFields(newState.eventNow),
          });
          setTimeout(() => this.loadNextOnEnd(), 0);
        } else if (newState.eventNow.endAction === EndAction.PlayNext) {
          // the next event starts when this one ends, which may be a moment after it was detected
          const finishedId = newState.eventNow.id;
          const finishedFields = eventFields(newState.eventNow);
          const end = result.finishedAt;
          setTimeout(
            () => this.playNextOnEnd(finishedId, finishedFields, end),
            Math.max(0, timeCore.timeUntil(at, end)),
          );
        }
      }
    }

    // a roll transition above may have loaded another event, the ticks carry the state after it
    const tickState = runtimeState.getState();

    // 4. find if we need to update the timer
    const shouldUpdateTimer = isNewSecond(this.lastIntegrationTimerValue, newState.timer.current);
    if (shouldUpdateTimer) {
      emitLifecycle({ cycle: TimerLifeCycle.onUpdate, state: tickState });
      this.lastIntegrationTimerValue = newState.timer.current ?? -1;
    }

    // 5. find if we need to update the clock
    const shouldUpdateClock = getShouldClockUpdate(this.lastIntegrationClockUpdate, newState.clock);
    if (shouldUpdateClock) {
      emitLifecycle({ cycle: TimerLifeCycle.onClock, state: tickState });
      this.lastIntegrationClockUpdate = newState.clock;
    }
  }

  /**
   * End actions are the runtime's own transitions, they reach clients and integrations like the commands
   * but go through the private handlers, so only an operator command is ever seen as a command
   */
  @broadcastResult
  private loadNextOnEnd() {
    this.handleLoadNext(timeCore.now());
  }

  @broadcastResult
  private playNextOnEnd(finishedId: EntryId, finishedFields: ReturnType<typeof eventFields>, end: Instant) {
    // playback may have changed while waiting
    const { eventNow, timer } = runtimeState.getState();
    if (eventNow?.id !== finishedId || timer.playback !== Playback.Play) return;

    // after a time skip (eg: the system slept) the end is long past, so the next event starts now
    const firedAt = timeCore.now();
    const isOnTime = timeCore.timeSince(firedAt, end) <= timerConfig.skipLimit;
    logger.info(LogOrigin.Playback, 'End action triggered', {
      action: 'play-next',
      ...finishedFields,
      late: !isOnTime || undefined,
    });
    this.handleStartNext(isOnTime ? end : firedAt);
  }

  /** delay initialisation until we have a restore point */
  public init(resumable: RuntimeRestore | null) {
    this.timer.start();

    // the project loads before the runtime, nothing is loaded yet so we only catch up with the rundown data
    runtimeState.updateRundownData(getRundownMetadata());
    runtimeState.setPhaseThresholds(getSettings().phaseThresholds);
    this.stopListening = onChange((change) => this.handleChange(change));

    if (resumable) {
      this.resume(resumable);
      // the phase was announced before the restart
      this.announcedPhase = runtimeState.getState().timer.phase;
    }
  }

  public shutdown() {
    this.stopListening?.();
    this.timer.stop();
  }

  /**
   * Returns the id of the currently loaded event, or null if none is loaded
   */
  public getLoadedEventId(): EntryId | null {
    return runtimeState.getState().eventNow?.id ?? null;
  }

  /**
   * Reconciles with changes to the loaded rundown, a rundown change without an id affects every rundown
   */
  private handleChange({ target, rundownId }: Change) {
    if (target === RefetchKey.All || target === RefetchKey.Settings) {
      this.applyPhaseThresholds();
    }

    const isLoadedRundownChange =
      target === RefetchKey.All ||
      (target === RefetchKey.Rundown && (rundownId === undefined || rundownId === getCurrentRundownId()));
    if (isLoadedRundownChange) {
      this.notifyOfChangedEvents();
    }
  }

  @broadcastResult
  private applyPhaseThresholds() {
    runtimeState.setPhaseThresholds(getSettings().phaseThresholds);
  }

  /**
   * Called after every change to the loaded rundown, in the same call as the commit,
   * so the runtime never runs on stale data
   * Stops playback if the loaded event can no longer play, otherwise hot-reloads the loaded entries
   * The rundown and its metadata are read from the cache, so they are always the loaded and current ones
   */
  @broadcastResult
  public notifyOfChangedEvents() {
    const rundown = getCurrentRundown();
    const metadata = getRundownMetadata();
    runtimeState.updateRundownData(metadata);

    const state = runtimeState.getState();
    if (state.eventNow === null && state.eventNext === null) {
      return;
    }

    // a stop caused by an edit is not an operator command, it reaches clients with this broadcast
    if (metadata.playableEventOrder.length === 0) {
      this.handleStop(timeCore.now());
      logger.warning(LogOrigin.Playback, 'Playback stopped', { reason: 'no-playable-events' });
      return;
    }

    const loadedEventId = this.getLoadedEventId();
    if (loadedEventId !== null && !isLoadedPlayable(loadedEventId, rundown)) {
      this.handleStop(timeCore.now());
      return;
    }

    const daysMoved = runtimeState.updateAll(rundown, metadata);
    if (daysMoved) moveReportDays(daysMoved);
  }

  /**
   * makes calls for loading and starting given event
   * @param {PlayableEvent} event
   * @return {boolean} success - whether an event was loaded
   */
  private loadEvent(event: OntimeEvent, at: Instant): boolean {
    if (!isPlayableEvent(event)) {
      logger.warning(LogOrigin.Playback, 'Event load skipped', { reason: 'marked-skip', ...eventFields(event) });
      return false;
    }
    const previousState = runtimeState.getState();

    // we can ignore events which are not playable
    const rundown = getCurrentRundown();
    const metadata = getRundownMetadata();
    const success = runtimeState.load(event, rundown, metadata, at);

    if (success) {
      logger.info(LogOrigin.Playback, 'Event loaded', eventFields(event));
      this.announcedPhase = TimerPhase.None;
      emitLifecycle({ cycle: TimerLifeCycle.onLoad, state: runtimeState.getState(), unloaded: previousState });
    }
    return success;
  }

  public getRuntimeState() {
    return { playback: runtimeState.getState().timer.playback };
  }

  /**
   * starts event matching given ID
   * @param {string} eventId
   * @return {boolean} success - whether an event was started
   */
  @broadcastResult
  public startById(eventId: string, at: Instant = timeCore.now()): boolean {
    const event = getEntryWithId(eventId);
    if (!event || !isOntimeEvent(event)) {
      return false;
    }
    const loaded = this.loadEvent(event, at);
    if (!loaded) {
      return false;
    }
    return this.handleStart(at);
  }

  /**
   * starts an event at index
   * @param {number} eventIndex
   * @return {boolean} success - whether an event was started
   */
  @broadcastResult
  public startByIndex(eventIndex: number, at: Instant = timeCore.now()): boolean {
    const rundown = getCurrentRundown();
    const { timedEventOrder } = getRundownMetadata();

    const event = getEventAtIndex(rundown, timedEventOrder, eventIndex);

    if (!event) {
      return false;
    }

    const loaded = this.loadEvent(event, at);
    if (!loaded) {
      return false;
    }

    return this.handleStart(at);
  }

  /**
   * starts first event matching given cue
   * @param {string} cue
   * @return {boolean} success - whether an event was started
   */
  @broadcastResult
  public startByCue(cue: string, at: Instant = timeCore.now()): boolean {
    const state = runtimeState.getState();
    const rundown = getCurrentRundown();
    const { timedEventOrder } = getRundownMetadata();

    const event = findNextPlayableWithCue(
      rundown,
      timedEventOrder,
      cue,
      state.rundown.selectedEventIndex ?? undefined,
      state.timer.playback === Playback.Armed, // If we are armed allow the armed event to be considered for playback
    );

    if (!event) {
      return false;
    }

    const loaded = this.loadEvent(event, at);
    if (!loaded) {
      return false;
    }
    return this.handleStart(at);
  }

  /**
   * loads event matching given ID
   * @param {string} eventId
   * @return {boolean} success - whether an event was loaded
   */
  @broadcastResult
  public loadById(eventId: string, at: Instant = timeCore.now()): boolean {
    const event = getEntryWithId(eventId);
    if (!event || !isOntimeEvent(event)) {
      return false;
    }
    return this.loadEvent(event, at);
  }

  /**
   * loads event matching given ID
   * @param {number} eventIndex
   * @return {boolean} success - whether an event was loaded
   */
  @broadcastResult
  public loadByIndex(eventIndex: number, at: Instant = timeCore.now()): boolean {
    const rundown = getCurrentRundown();
    const { timedEventOrder } = getRundownMetadata();

    const event = getEventAtIndex(rundown, timedEventOrder, eventIndex);

    if (!event) {
      return false;
    }
    return this.loadEvent(event, at);
  }

  /**
   * loads first event matching given cue
   * @param {string} cue
   * @return {boolean} success - whether an event was loaded
   */
  @broadcastResult
  public loadByCue(cue: string, at: Instant = timeCore.now()): boolean {
    const state = runtimeState.getState();
    const rundown = getCurrentRundown();
    const { playableEventOrder } = getRundownMetadata();

    const event = findNextPlayableWithCue(
      rundown,
      playableEventOrder,
      cue,
      state.rundown.selectedEventIndex ?? undefined,
      false,
    );

    if (!event) {
      return false;
    }

    return this.loadEvent(event, at);
  }

  /**
   * Contains logic for loading the previous event
   *
   * we need to isolate handleLoadPrevious so we have control over the side effects
   * startSelected being a private function does not trigger emits
   */
  private handleLoadPrevious(at: Instant): boolean {
    const state = runtimeState.getState();
    const { playableEventOrder } = getRundownMetadata();

    const previousId = findPreviousPlayableId(playableEventOrder, state.eventNow?.id);
    if (previousId) {
      const previousEvent = getEntryWithId(previousId);
      if (previousEvent && isOntimeEvent(previousEvent)) {
        return this.loadEvent(previousEvent, at);
      }
    }

    return false;
  }

  /**
   * Loads event before currently selected
   * @return {boolean} success - whether an event was loaded
   */
  @broadcastResult
  public loadPrevious(at: Instant = timeCore.now()): boolean {
    return this.handleLoadPrevious(at);
  }

  /**
   * Contains logic for loading the next event
   *
   * we need to isolate handleLoadNext so we have control over the side effects
   * startSelected being a private function does not trigger emits
   */
  private handleLoadNext(at: Instant): boolean {
    const state = runtimeState.getState();
    const metadata = getRundownMetadata();

    // a manual load next during roll passes over the events roll cannot play
    const nextId =
      state.timer.playback === Playback.Roll
        ? findNextRollEvent(getCurrentRundown(), metadata, state.eventNow?.id)?.id
        : findNextPlayableId(metadata.playableEventOrder, state.eventNow?.id);

    if (nextId) {
      const nextEvent = getEntryWithId(nextId);
      if (!nextEvent || !isOntimeEvent(nextEvent)) {
        return false;
      }
      return this.loadEvent(nextEvent, at);
    }

    logger.info(LogOrigin.Playback, 'Load next skipped', { reason: 'no-next-event' });
    return false;
  }
  /**
   * Loads event after currently selected
   * @return {boolean} success
   */
  @broadcastResult
  public loadNext(at: Instant = timeCore.now()): boolean {
    return this.handleLoadNext(at);
  }

  /**
   * Contains logic for starting selected event
   *
   * we need to isolate handleStart so we have control over the side effects
   * startSelected being a private function does not trigger emits
   */
  private handleStart(at: Instant): boolean {
    const previousState = runtimeState.getState();
    const canStart = validatePlayback(previousState.timer.playback, previousState.timer.phase).start;
    if (!canStart) {
      return false;
    }

    const didStart = runtimeState.start(at);
    const newState = runtimeState.getState();
    logger.info(LogOrigin.Playback, 'Playback changed', { state: newState.timer.playback });

    if (didStart) {
      // onStart is once per event, onPlay is every time playback goes to play
      if (previousState._timer.startedAt === null) {
        const daysMoved = getDaysMoved(previousState, newState);
        emitLifecycle({ cycle: TimerLifeCycle.onStart, state: newState, daysMoved });
      }
      emitLifecycle({ cycle: TimerLifeCycle.onPlay, state: newState });
    }
    return didStart;
  }

  /**
   * Starts playback on selected event
   */
  @broadcastResult
  public start(at: Instant = timeCore.now()): boolean {
    return this.handleStart(at);
  }

  /**
   * Starts playback on previous event
   */
  @broadcastResult
  public startPrevious(at: Instant = timeCore.now()): boolean {
    const hasPrevious = this.handleLoadPrevious(at);
    if (!hasPrevious) {
      return false;
    }

    return this.handleStart(at);
  }

  /**
   * Starts playback on next event
   */
  @broadcastResult
  public startNext(at: Instant = timeCore.now()): boolean {
    return this.handleStartNext(at);
  }

  private handleStartNext(at: Instant): boolean {
    const hasNext = this.handleLoadNext(at);
    if (!hasNext) {
      return false;
    }
    return this.handleStart(at);
  }

  /**
   * Pauses playback on selected event
   */
  @broadcastResult
  public pause(at: Instant = timeCore.now()) {
    const state = runtimeState.getState();
    const canPause = validatePlayback(state.timer.playback, state.timer.phase).pause;
    if (!canPause) {
      return;
    }
    runtimeState.pause(at);
    const newState = runtimeState.getState();
    logger.info(LogOrigin.Playback, 'Playback changed', { state: newState.timer.playback });
    emitLifecycle({ cycle: TimerLifeCycle.onPause, state: newState });
  }

  /**
   * Stops timer and unloads any events
   */
  @broadcastResult
  public stop(at: Instant = timeCore.now()): boolean {
    return this.handleStop(at);
  }

  private handleStop(at: Instant): boolean {
    const previousState = runtimeState.getState();
    const canStop = validatePlayback(previousState.timer.playback, previousState.timer.phase).stop;
    if (!canStop) {
      return false;
    }
    const didStop = runtimeState.stop(at);
    if (didStop) {
      const newState = runtimeState.getState();
      logger.info(LogOrigin.Playback, 'Playback changed', { state: newState.timer.playback });
      emitLifecycle({ cycle: TimerLifeCycle.onStop, state: newState, unloaded: previousState });

      return true;
    }
    return false;
  }

  /**
   * Reloads current event
   */
  @broadcastResult
  public reload(at: Instant = timeCore.now()) {
    const state = runtimeState.getState();
    if (state.eventNow) {
      return this.loadEvent(state.eventNow, at);
    }
    return false;
  }

  /**
   * Sets playback to roll
   */
  @broadcastResult
  public roll(at: Instant = timeCore.now()) {
    this.handleRoll(at);
  }

  /**
   * Contains logic for setting playback to roll
   *
   * we need to isolate handleRoll so we have control over the side effects
   * handleRoll being a private function does not trigger emits
   */
  private handleRoll(at: Instant, skipCheck: boolean = false) {
    const previousState = runtimeState.getState();
    if (!skipCheck) {
      const canRoll = validatePlayback(previousState.timer.playback, previousState.timer.phase).roll;
      if (!canRoll) {
        return;
      }
    }

    const didRoll = this.handleRollTransition(previousState, at, () =>
      runtimeState.roll(getCurrentRundown(), getRundownMetadata(), at),
    );
    if (!didRoll) {
      return;
    }

    const newState = runtimeState.getState();
    if (previousState.timer.playback !== newState.timer.playback) {
      logger.info(LogOrigin.Playback, 'Playback changed', { state: newState.timer.playback });
    }
  }

  /**
   * Runs a roll transition and reports what it did, the runtime decides the transition
   * A transition which fails stops playback, as roll could not go on: it would sit on a finished event, or retry a wait
   * on every update, and roll runs unattended, so the stop is what an operator and integrations see
   * @param stateBefore - the runtime before the transition, reported as unloaded if the transition loads an event
   * @returns whether the transition ran
   */
  private handleRollTransition(stateBefore: Readonly<RuntimeState>, at: Instant, transition: () => RollStep): boolean {
    try {
      const step = transition();
      const newState = runtimeState.getState();

      // the event already started and playback stays in roll, so taking it over, also from a pause, sends neither start nor play
      if (step.type === 'takeover') return true;
      if (step.type === 'over') {
        logger.warning(LogOrigin.Playback, 'Roll skipped', { reason: step.reason });
        // roll which waited stops, see runtimeState.applyRollStep()
        if (stateBefore.timer.playback !== Playback.Stop && newState.timer.playback === Playback.Stop) {
          emitLifecycle({ cycle: TimerLifeCycle.onStop, state: newState, unloaded: stateBefore });
        }
        return true;
      }
      logMissed(step.missed);
      // roll picking up the event it was on, eg: after a restart, does not run its automations again
      if (step.loads && step.resumed === null) {
        logger.info(LogOrigin.Playback, 'Event loaded', eventFields(newState.eventNow));
        this.announcedPhase = TimerPhase.None;
        emitLifecycle({ cycle: TimerLifeCycle.onLoad, state: newState, unloaded: stateBefore });
      }
      if (step.type === 'start' && step.resumed !== 'started') {
        emitLifecycle({ cycle: TimerLifeCycle.onStart, state: newState });
      }
      if (step.type === 'start' && newState.eventNow?.duration === 0) this.finishZeroLengthEvent(at);
      return true;
    } catch (error) {
      logger.error(LogOrigin.Playback, 'Roll failed', { error: getErrorMessage(error) });
      // the transition may have changed the state before it failed, eg: loaded the event it would start
      if (runtimeState.stop(at) && stateBefore.timer.playback !== Playback.Stop) {
        emitLifecycle({ cycle: TimerLifeCycle.onStop, state: runtimeState.getState(), unloaded: stateBefore });
      }
      return false;
    }
  }

  /**
   * Roll moves on in the same update: on the next tick, several at the same time would flash through the views in
   * overtime, and those more than a second behind would be missed
   */
  private finishZeroLengthEvent(at: Instant) {
    runtimeState.update(at);
    const finishedState = runtimeState.getState();
    emitLifecycle({ cycle: TimerLifeCycle.onFinish, state: finishedState });
    const endedAt = finishedState._timer.startedAt ?? at;
    this.handleRollTransition(finishedState, at, () =>
      runtimeState.rollNext(getCurrentRundown(), getRundownMetadata(), at, endedAt),
    );
  }

  /**
   * @description resume playback state given a restore point
   * @param restorePoint
   */
  @broadcastResult
  public resume(restorePoint: RuntimeRestore, at: Instant = timeCore.now()) {
    if (restorePoint.rundownId !== getCurrentRundownId()) {
      logger.warning(LogOrigin.Server, 'Restore skipped', { reason: 'other-rundown', rundown: restorePoint.rundownId });
      return;
    }

    const { selectedEventId, playback } = restorePoint;
    const rundown = getCurrentRundown();
    const metadata = getRundownMetadata();

    if (playback === Playback.Roll) {
      const didResume = this.handleRollTransition(runtimeState.getState(), at, () =>
        runtimeState.resumeRoll(restorePoint, rundown, metadata, at),
      );
      const { timer, eventNow } = runtimeState.getState();
      if (didResume && timer.playback === Playback.Roll) {
        logger.info(LogOrigin.Playback, 'Playback resumed', { state: timer.playback, ...eventFields(eventNow) });
      }
      return;
    }

    if (!selectedEventId) {
      return;
    }

    // the db would have to change for the event not to exist
    // we do not know the reason for the crash, so we check anyway
    const event = getEntryWithId(selectedEventId);
    if (!isOntimeEvent(event) || !isPlayableEvent(event)) {
      logger.warning(LogOrigin.Server, 'Restore skipped', { reason: 'event-not-playable', id: selectedEventId });
      return;
    }

    runtimeState.resume(restorePoint, event, rundown, metadata, at);

    logger.info(LogOrigin.Playback, 'Playback resumed', { state: playback, ...eventFields(event) });
  }

  /**
   * Adds time to current event
   * @param {number} time - time to add in milliseconds
   */
  @broadcastResult
  public addTime(time: number, at: Instant = timeCore.now()) {
    if (runtimeState.addTime(time, at)) {
      logger.info(LogOrigin.Playback, 'Time adjusted', {
        by: `${time > 0 ? '+' : '-'}${millisToString(Math.abs(time))}`,
      });
    }
  }
}

export const runtimeService = new RuntimeService();

/**
 * Something that happened to playback, with the runtime as it was when it happened
 */
type LifecycleEvent = {
  cycle: TimerLifeCycle;
  /** the runtime the cycle concerns, eg: a finish carries the event which finished */
  state: Readonly<RuntimeState>;
  /** the runtime before the cycle, its event's report entry ends */
  unloaded?: Readonly<RuntimeState>;
  /** how many rundown days later the cycle made today, what was reported before moves with it */
  daysMoved?: Day;
};

/**
 * Reports a playback cycle to reports and automations
 * Delivery waits for the current call to finish, so the runtime has committed and broadcast its state,
 * events are delivered once, in the order they were emitted
 * Automations read the runtime keys as they were at emit, other store keys (eg: message) as they are at delivery
 */
function emitLifecycle({ cycle, state, unloaded, daysMoved }: LifecycleEvent) {
  const carried = toCarriedStore(state);
  process.nextTick(() => {
    // a failing consumer must not break playback
    try {
      if (unloaded) {
        triggerReportEntry(TimerLifeCycle.onStop, unloaded);
      }
      if (daysMoved) moveReportDays(daysMoved);
      if (cycle === TimerLifeCycle.onStart) {
        triggerReportEntry(TimerLifeCycle.onStart, state);
      }
      triggerAutomations(cycle, carried);
    } catch (error) {
      logger.error(LogOrigin.Playback, 'Lifecycle delivery failed', { cycle, error: getErrorMessage(error) });
    }
  });
}

/** the store keys the runtime owns, taken from a state snapshot (getState copies) */
function toCarriedStore(state: Readonly<RuntimeState>): Partial<RuntimeStore> {
  return {
    clock: state.clock,
    timer: state.timer,
    rundown: state.rundown,
    offset: state.offset,
    eventNow: state.eventNow,
    eventNext: state.eventNext,
    eventFlag: state.eventFlag,
    groupNow: state.groupNow,
  };
}

function logMissed(missed: EntryId[]) {
  for (const id of missed) {
    logger.warning(LogOrigin.Playback, 'Event missed', eventFields(getCurrentRundown().entries[id] as OntimeEvent));
  }
}

/** identifies an event as users know it, by cue and title, with the id only when both are empty */
function eventFields(event: OntimeEvent | null) {
  if (!event) return {};
  return { cue: event.cue, title: event.title, id: event.cue || event.title ? undefined : event.id };
}

/** How many rundown days later a start made today, see runtimeState.start() */
function getDaysMoved(before: Readonly<RuntimeState>, after: Readonly<RuntimeState>): Day {
  if (before._startEpoch === null || before._dayZero === null || after._dayZero === null) return 0 as Day;
  return timeCore.daysSinceStart(after._dayZero, before._dayZero);
}

type EntryUpdateKeys = keyof Pick<RuntimeState, 'eventNow' | 'eventNext' | 'eventFlag' | 'groupNow'>;

/** The restore point saved last, a point is saved again only once it changes */
let lastRestorePoint: RuntimeRestore | null = null;

/**
 * Saves the restore point when it changed, so a restart finds playback as it is, eg: once a roll wait ends in a start
 * None of its fields tick, so this saves on transitions only
 * @param force - saves even an unchanged point, eg: on big changes, see broadcastResult()
 */
function saveRestorePoint(state: Readonly<RuntimeState>, force: boolean) {
  const point = runtimeState.snapshotPlayback(state, getCurrentRundownId());
  if (!force && lastRestorePoint !== null && deepEqual(lastRestorePoint, point)) return;
  lastRestorePoint = point;
  restoreService.save(point).catch((_e) => {
    //we don't do anything with the error here
  });
}

/**
 * Decorator manages side effects from updating the runtime
 * This should only be applied to functions that are exposed for consumption
 * ie: whenever an external service makes a request, we update the state with the mutation result
 */
function broadcastResult(_target: any, _propertyKey: string, descriptor: PropertyDescriptor) {
  const originalMethod = descriptor.value;

  descriptor.value = function (this: RuntimeService, ...args: any[]) {
    // call the original method and get the state
    const result = originalMethod.apply(this, args);
    const state = runtimeState.getState();
    const batch = eventStore.createBatch();

    // we do the comparison by explicitly for each property
    // to apply custom logic for different datasets

    const loadedIdChanged = RuntimeService.previousState.eventNow?.id !== state.eventNow?.id;

    // Update the entry if they have changed
    const eventNowChanged = updateMaybeEntryIfChanged('eventNow');
    const eventNextChanged = updateMaybeEntryIfChanged('eventNext');
    const eventFlagChanged = updateMaybeEntryIfChanged('eventFlag');
    const groupNowChanged = updateMaybeEntryIfChanged('groupNow');
    const entryChanged = eventNowChanged || eventNextChanged || eventFlagChanged || groupNowChanged;

    // for the very fist run there will be nothing in the previousState so we force an update
    const justStarted = !RuntimeService.previousState?.timer;

    // the offset was reset or went back to plan
    const offsetBaselineChanged = RuntimeService.previousState._offsetBaseline !== state._offsetBaseline;
    RuntimeService.previousState._offsetBaseline = state._offsetBaseline;

    // if playback changes most things should update
    const hasChangedPlayback = RuntimeService.previousState.timer?.playback !== state.timer.playback;

    const addedTimeChanged = !justStarted && RuntimeService.previousState?.timer.addedTime !== state.timer.addedTime;

    // combine all big changes
    const hasImmediateChanges =
      entryChanged || justStarted || hasChangedPlayback || offsetBaselineChanged || addedTimeChanged;

    /**
     * if any values have changed.
     * values that have the possibility to tick are updated when the seconds roll over
     */
    const updateTimer = getShouldTimerUpdate(RuntimeService.previousState?.timer, state.timer);
    if (updateTimer) {
      batch.add('timer', state.timer);
      RuntimeService.previousState.timer = { ...state.timer };
    }

    /**
     * clock has changed by a second or more.
     * or the timer updated so we ensure that the timer and clock ticks are in sync
     */
    const updateClock = updateTimer || getShouldClockUpdate(RuntimeService.previousState.clock, state.clock);
    if (updateClock) {
      batch.add('clock', state.clock);
      RuntimeService.previousState.clock = state.clock;

      // a playing teleprompter reads on with the clock, so the event it reaches arrives in the same frame
      onClockTick(batch);
    }

    /**
     * if any values have changed.
     * values that have the possibility to tick are modulated by `updateClock || hasImmediateChanges`
     */
    const updateRuntime = getShouldOffsetUpdate(
      RuntimeService.previousState?.offset,
      state.offset,
      updateClock || hasImmediateChanges,
    );
    if (updateRuntime) {
      batch.add('offset', state.offset);
      RuntimeService.previousState.offset = structuredClone(state.offset);
    }

    /**
     * if any values have changed.
     */
    const updateRundownData = !deepEqual(RuntimeService.previousState.rundown, state.rundown);
    if (updateRundownData) {
      batch.add('rundown', state.rundown);
      RuntimeService.previousState.rundown = structuredClone(state.rundown);
    }

    function updateMaybeEntryIfChanged<K extends EntryUpdateKeys>(key: K) {
      const previousEntry = RuntimeService.previousState[key];
      const currentEntry = state[key];

      if (!previousEntry && !currentEntry) return false; // if both are null -> skip

      // if they have the same id the check if the contents have changed
      if (previousEntry?.id === currentEntry?.id) {
        if (deepEqual(previousEntry, currentEntry)) return false; // contents are the same -> skip
      }
      // at this point we know that either the id or the contents has changed
      batch.add(key, currentEntry as RuntimeStore[K]); // we know that there is the necessary overlap in the types to cast this
      RuntimeService.previousState[key] = currentEntry ? cloneEntryData(currentEntry) : null;
      return true;
    }

    // save the restore state, on big changes and whenever what a restart restores changed
    saveRestorePoint(state, hasImmediateChanges);

    batch.send();

    if (loadedIdChanged) {
      followLoadedEvent(state.eventNow?.id ?? null);
    }

    // any mutation may have moved the boundary, so we anticipate it here
    this.timer.scheduleBoundary(runtimeState.getTimeToNextBoundary());
    return result;
  };

  return descriptor;
}
