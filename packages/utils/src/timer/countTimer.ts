import { Playback, SimpleDirection, SimplePlayback, SimpleTimerState, TimerState } from 'ontime-types';

import { getTimerPhase } from './getTimerPhase.js';

/** The timer some time after the server sent it */
export function countTimer(timer: TimerState, ms: number, hasEndAction: boolean): TimerState {
  const { playback, current, elapsed, secondaryTimer } = timer;
  if (playback !== Playback.Play && playback !== Playback.Roll) return timer;
  // roll waits for its next event
  if (secondaryTimer !== null) return { ...timer, secondaryTimer: Math.max(0, secondaryTimer - ms) };
  if (current === null || elapsed === null) return timer;

  // only the server knows what plays after roll or an end action, so the timer waits for it at 0
  const waitsAtEnd = (playback === Playback.Roll || hasEndAction) && current >= 0;
  const counted = waitsAtEnd ? Math.min(ms, current) : ms;
  const next = { ...timer, current: current - counted, elapsed: elapsed + counted };
  return { ...next, phase: getTimerPhase(next) };
}

/** The aux timer some time after the server sent it */
export function countAuxTimer(timer: SimpleTimerState, ms: number): SimpleTimerState {
  if (timer.playback !== SimplePlayback.Start) return timer;
  return { ...timer, current: timer.current + (timer.direction === SimpleDirection.CountUp ? ms : -ms) };
}
