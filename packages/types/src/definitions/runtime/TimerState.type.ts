import type { MaybeNumber } from '../../utils/utils.type.js';
import type { Playback } from './Playback.type.js';

export enum TimerPhase {
  None = 'none',
  Default = 'default',
  Warning = 'warning',
  Danger = 'danger',
  Overtime = 'overtime',
  /** used for waiting to roll */
  Pending = 'pending',
}

/**
 * Gathers the current running timer state
 */
export type TimerState = {
  /** Additional time added to the running timer, can be negative */
  addedTime: number;
  /** Current running timer countdown */
  current: MaybeNumber;
  /** Total duration of the running event */
  duration: MaybeNumber;
  /** Active time elapsed since the timer started */
  elapsed: MaybeNumber;
  /** Timestamp of the expected finish time */
  expectedFinish: MaybeNumber;
  /** Current phase of the running event */
  phase: TimerPhase;
  /** Timer's playback state */
  playback: Playback;
  /** Secondary timer, used to count to an event start in roll mode */
  secondaryTimer: MaybeNumber;
  /** Timestamp when the timer started */
  startedAt: MaybeNumber;
  /** Remaining time at which the loaded event enters warning, the event value or else the project threshold */
  timeWarning: MaybeNumber;
  /** Remaining time at which the loaded event enters danger, the event value or else the project threshold */
  timeDanger: MaybeNumber;
};

/**
 * The loaded group's timer, counting the group budget on the wall clock
 * Overtime is a negative current, the group has no warning or danger
 */
export type GroupTimer = {
  /** time left of the group budget */
  current: number;
  /** the group budget: its target duration, else its planned span */
  duration: number;
  /** null until the first event of the group starts */
  elapsed: MaybeNumber;
  startedAt: MaybeNumber;
  expectedFinish: MaybeNumber;
};
