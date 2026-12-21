import { Duration, Instant, Maybe, MaybeString, Playback } from 'ontime-types';

import type { AuxTimers } from '../aux-timer-service/auxTimer.utils.js';

/**
 * What the runtime saves to resume playback: the timer base
 * every other timer value follows from it and the clock
 */
export type RuntimeRestore = {
  rundownId: string;
  playback: Playback;
  selectedEventId: MaybeString;
  startedAt: Maybe<Instant>;
  pausedAt: Maybe<Instant>;
  /** time spent in pauses which have been resumed */
  pausedDuration: Duration;
  addedTime: Duration;
  startEpoch: Maybe<Instant>;
  /** day zero of the run playback is in, known before the run starts while roll waits to start it */
  dayZero: Maybe<Instant>;
  /** the absolute offset when the offset was last reset, null measures from the plan */
  offsetBaseline: Maybe<Duration>;
  groupStartedAt: Maybe<Instant>;
  /** while roll waits, when it starts the loaded event: its delayed start */
  rollStartsAt: Maybe<Instant>;
};

/** each part is missing until it is saved */
export type RestorePoint = {
  /** playback belongs to the project it was saved in */
  runtime?: RuntimeRestore & { projectId: string };
  /** aux timers outlive a project */
  auxTimers?: AuxTimers;
  savedAt: Instant;
};
