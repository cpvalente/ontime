import { type TimerState, TimerPhase } from 'ontime-types';

import { isPlaybackActive } from '../playback-utils/playbackstate.js';

export type TimerPhaseInput = Pick<
  TimerState,
  'playback' | 'current' | 'secondaryTimer' | 'timeWarning' | 'timeDanger'
>;

/**
 * Checks running timer to see which phase it currently is in
 */
export function getTimerPhase(input: TimerPhaseInput): TimerPhase {
  const { playback, current, secondaryTimer, timeWarning, timeDanger } = input;

  if (!isPlaybackActive(playback)) {
    return TimerPhase.None;
  }

  if (current === null || timeWarning === null || timeDanger === null || secondaryTimer !== null) {
    return TimerPhase.Pending;
  }

  if (current < 0) {
    return TimerPhase.Overtime;
  }

  if (current <= timeDanger) {
    return TimerPhase.Danger;
  }

  if (current <= timeWarning) {
    return TimerPhase.Warning;
  }

  return TimerPhase.Default;
}
