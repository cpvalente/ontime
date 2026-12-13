import { Day, Duration, Instant, Maybe, MaybeString, Playback } from 'ontime-types';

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
  /** rundown day playback started on */
  startDayOffset: Maybe<Day>;
  /** the absolute offset when the offset was last reset, null measures from the plan */
  offsetBaseline: Maybe<Duration>;
  groupStartedAt: Maybe<Instant>;
  /**
   * while roll waits, when it starts the loaded event: its planned start plus the lateness roll carries
   * a run it starts has no start anchor yet, so its day zero is read from this
   */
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
