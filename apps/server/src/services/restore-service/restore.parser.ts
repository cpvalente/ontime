import { Instant, Playback, SimpleDirection, SimplePlayback } from 'ontime-types';

import { is } from '../../utils/is.js';
import type { AuxTimer, AuxTimers } from '../aux-timer-service/auxTimer.utils.js';
import type { RestorePoint } from './restore.types.js';

/**
 * Reads a restore point
 * @returns null if it is not a valid restore point
 */
export function parseRestorePoint(value: unknown): RestorePoint | null {
  if (!is.object(value) || !is.objectWithKeys(value, ['savedAt']) || !is.number(value.savedAt)) {
    return null;
  }

  const savedRuntime = 'runtime' in value ? value.runtime : undefined;
  if (savedRuntime !== undefined && !isSavedRuntime(savedRuntime)) {
    return null;
  }
  // a point saved before roll kept its wait, or with a roll start no clock reaches, restores without it:
  // playback and aux timers are kept, and roll finds its place again by the clock
  const runtime =
    savedRuntime === undefined ? undefined : { ...savedRuntime, rollStartsAt: asInstant(savedRuntime.rollStartsAt) };

  const auxTimers = 'auxTimers' in value ? value.auxTimers : undefined;
  if (auxTimers !== undefined && !isAuxTimers(auxTimers)) {
    return null;
  }

  return { runtime, auxTimers, savedAt: value.savedAt as Instant };
}

const isMaybeNumber = (value: unknown): value is number | null => value === null || is.number(value);

/** The latest instant a Date can hold */
const maxInstant = 8.64e15;

/** An instant a clock can reach, or null */
function asInstant(value: unknown): Instant | null {
  return is.number(value) && Number.isFinite(value) && Math.abs(value) <= maxInstant ? (value as Instant) : null;
}

type SavedRuntime = NonNullable<RestorePoint['runtime']>;

function isSavedRuntime(point: unknown): point is SavedRuntime {
  if (
    !is.object(point) ||
    !is.objectWithKeys(point, [
      'projectId',
      'rundownId',
      'playback',
      'selectedEventId',
      'startedAt',
      'pausedAt',
      'pausedDuration',
      'addedTime',
      'startEpoch',
      'dayZero',
      'offsetBaseline',
      'groupStartedAt',
    ])
  ) {
    return false;
  }

  if (!is.string(point.projectId) || !is.string(point.rundownId)) {
    return false;
  }

  if (!Object.values(Playback).includes(point.playback as Playback)) {
    return false;
  }

  if (!is.string(point.selectedEventId) && point.selectedEventId !== null) {
    return false;
  }

  if (!is.number(point.pausedDuration) || !is.number(point.addedTime)) {
    return false;
  }

  if (
    ![
      point.startedAt,
      point.startEpoch,
      point.dayZero,
      point.pausedAt,
      point.groupStartedAt,
      point.offsetBaseline,
    ].every(isMaybeNumber) ||
    ('rollStartsAt' in point && !isMaybeNumber(point.rollStartsAt))
  ) {
    return false;
  }

  // a run which started has a day zero, one roll waits to start has only that
  return point.startEpoch === null || point.dayZero !== null;
}

function isAuxTimers(timers: unknown): timers is AuxTimers {
  return is.array(timers) && timers.length === 3 && timers.every(isAuxTimer);
}

function isAuxTimer(timer: unknown): timer is AuxTimer {
  if (!is.object(timer) || !is.objectWithKeys(timer, ['playback', 'direction', 'duration', 'value', 'startedAt'])) {
    return false;
  }

  if (!Object.values(SimplePlayback).includes(timer.playback as SimplePlayback)) {
    return false;
  }

  if (!Object.values(SimpleDirection).includes(timer.direction as SimpleDirection)) {
    return false;
  }

  if (!is.number(timer.duration) || !is.number(timer.value)) {
    return false;
  }

  // only a running timer counts from the instant it started
  const isRunning = timer.playback === SimplePlayback.Start;
  return isRunning ? is.number(timer.startedAt) : timer.startedAt === null;
}
