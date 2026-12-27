import { Playback, TimerPhase } from 'ontime-types';

import { TimerState, getTimerState } from '../../../common/utils/timerState';

export type PreviewState = 'blackout' | 'onAir' | Exclude<TimerState, 'playing' | 'roll'>;

/** What the screens show: a blackout hides everything, and roll looks like any running timer */
export function getPreviewState(playback: Playback, phase: TimerPhase, blackout: boolean): PreviewState {
  if (blackout) return 'blackout';
  const state = getTimerState(playback, phase);
  return state === 'playing' || state === 'roll' ? 'onAir' : state;
}
