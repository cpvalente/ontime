import { type Duration, type Instant, Playback } from 'ontime-types';

import type { RuntimeRestore } from '../../services/restore-service/restore.types.js';
import type { FixtureProjectName } from './projects/index.js';

/** an instant on the show day, away from daylight saving changes in the pinned test timezone, 'hh:mm' or 'hh:mm:ss.mmm' */
export function onShowDay(time: string): Instant {
  const [hours, minutes, seconds = 0, ms = 0] = time.split(/[:.]/).map(Number);
  return new Date(2026, 0, 15, hours, minutes, seconds, ms).getTime() as Instant;
}

const minutes = (n: number) => (n * 60_000) as Duration;

export type FixtureRestorePoint = {
  project: FixtureProjectName;
  restore: RuntimeRestore;
  /** the instants the timer is sampled at after resuming */
  from: Instant;
  step: number;
  count: number;
};

const stopped: Omit<RuntimeRestore, 'playback' | 'selectedEventId'> = {
  rundownId: 'main',
  startedAt: null,
  pausedAt: null,
  pausedDuration: 0 as Duration,
  addedTime: 0 as Duration,
  startEpoch: null,
  startDayOffset: null,
  offsetBaseline: null,
  groupStartedAt: null,
  rollStartsAt: null,
};

/** an event playing since the given time, the first one started */
function playing(eventId: string, startedAt: string, patch: Partial<RuntimeRestore> = {}): RuntimeRestore {
  const start = onShowDay(startedAt);
  return {
    ...stopped,
    playback: Playback.Play,
    selectedEventId: eventId,
    startedAt: start,
    startEpoch: start,
    startDayOffset: 0 as RuntimeRestore['startDayOffset'],
    ...patch,
  };
}

/**
 * Saved playback states the runtime resumes from, each sampled at fixed instants
 * Steady states take a few samples, states crossing an end are sampled closely around it
 * Events with an end action are avoided, their action runs on a timer outside the samples
 */
export const restorePoints = {
  armed: {
    project: 'threeEvents',
    restore: { ...stopped, playback: Playback.Armed, selectedEventId: 'a' },
    from: onShowDay('09:00'),
    step: 500,
    count: 3,
  },
  playingMidEvent: {
    project: 'threeEvents',
    restore: playing('a', '09:00:30'),
    from: onShowDay('09:05'),
    step: 500,
    count: 3,
  },
  paused: {
    project: 'threeEvents',
    restore: playing('a', '09:00', {
      playback: Playback.Pause,
      pausedAt: onShowDay('09:04'),
      pausedDuration: minutes(1),
    }),
    from: onShowDay('09:05'),
    step: 500,
    count: 3,
  },
  // added time, and runs into overtime between samples
  removedTime: {
    project: 'threeEvents',
    restore: playing('a', '09:00', { addedTime: minutes(-2) }),
    from: onShowDay('09:07:59'),
    step: 250,
    count: 9,
  },
  // finished before it was saved, so it must not finish again
  overtime: {
    project: 'threeEvents',
    restore: playing('a', '09:00'),
    from: onShowDay('09:11'),
    step: 500,
    count: 3,
  },
  // started five minutes late, still ends at its scheduled end
  countToEnd: {
    project: 'allEntryTypes',
    restore: playing('workshop-a', '11:05', { groupStartedAt: onShowDay('11:05') }),
    from: onShowDay('11:49:59'),
    step: 250,
    count: 9,
  },
  offsetBaseline: {
    project: 'threeEvents',
    restore: playing('b', '09:12', { offsetBaseline: minutes(2) }),
    from: onShowDay('09:15'),
    step: 500,
    count: 3,
  },
  groupStart: {
    project: 'allEntryTypes',
    restore: playing('panel', '09:46', { startEpoch: onShowDay('09:00'), groupStartedAt: onShowDay('09:16') }),
    from: onShowDay('09:50'),
    step: 500,
    count: 3,
  },
} satisfies Record<string, FixtureRestorePoint>;
