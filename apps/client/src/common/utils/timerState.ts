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

const stateLabels: Record<TimerState, string> = {
  playing: 'Playing',
  paused: 'Paused',
  overtime: 'Overtime',
  roll: 'Roll',
  waiting: 'Roll, starts in',
  loaded: 'Loaded',
  stopped: 'Stopped',
};

/** The state in words, overtime also says when its timer is paused */
export function getStateLabel(playback: Playback, phase: TimerPhase): string {
  const state = getTimerState(playback, phase);
  return state === 'overtime' && playback === Playback.Pause ? 'Overtime, paused' : stateLabels[state];
}

/** What the end time of the running event is, in overtime it has passed so it is no longer expected */
export function getEndLabel(state: TimerState, isCountToEnd: boolean): string {
  if (state === 'overtime') return 'Was due';
  return isCountToEnd ? 'Scheduled end' : 'Expected end';
}
