import { Playback, TimerPhase } from 'ontime-types';

export type TimerState = 'playing' | 'paused' | 'overtime' | 'roll' | 'waiting' | 'loaded' | 'stopped';

/** The state of the running timer in one word, overtime wins as it is what needs attention */
export function getTimerState(playback: Playback, phase: TimerPhase): TimerState {
  if (playback === Playback.Stop) return 'stopped';
  if (playback === Playback.Armed) return 'loaded';
  if (phase === TimerPhase.Overtime) return 'overtime';
  // roll holds here until the next start time
  if (phase === TimerPhase.Pending) return 'waiting';
  if (playback === Playback.Pause) return 'paused';
  return playback === Playback.Roll ? 'roll' : 'playing';
}
