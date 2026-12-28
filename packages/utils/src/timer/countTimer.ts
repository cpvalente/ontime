import { Playback, SimpleDirection, SimplePlayback, SimpleTimerState, TimerState } from 'ontime-types';

import { getTimerPhase } from './getTimerPhase.js';

/** How long the server has to say what follows the end of an event, less than a second does not change the time shown */
const waitAtEnd = 1000;

/** The timer some time after the server sent it */
export function countTimer(timer: TimerState, ms: number): TimerState {
  const { playback, current, elapsed, secondaryTimer } = timer;
  if (playback !== Playback.Play && playback !== Playback.Roll) return timer;
  // roll waits for its next event
  if (secondaryTimer !== null) return { ...timer, secondaryTimer: Math.max(0, secondaryTimer - ms) };
  if (current === null || elapsed === null) return timer;

  // only the server knows what follows: roll always goes on to something,
  // while playing it is overtime unless the server says otherwise, eg: an automation starts the next event
  const waitsAtEnd = current >= 0 && (playback === Playback.Roll || ms - current < waitAtEnd);
  const counted = waitsAtEnd ? Math.min(ms, current) : ms;
  const next = { ...timer, current: current - counted, elapsed: elapsed + counted };
  return { ...next, phase: getTimerPhase(next) };
}

/** The aux timer some time after the server sent it */
export function countAuxTimer(timer: SimpleTimerState, ms: number): SimpleTimerState {
  if (timer.playback !== SimplePlayback.Start) return timer;
  return { ...timer, current: timer.current + (timer.direction === SimpleDirection.CountUp ? ms : -ms) };
}
