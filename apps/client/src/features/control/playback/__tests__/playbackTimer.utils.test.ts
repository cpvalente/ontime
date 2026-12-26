import { Playback, TimerPhase } from 'ontime-types';
import { expect, it } from 'vitest';

import { getTimerState } from '../playback-timer/playbackTimer.utils';

it.each([
  [Playback.Play, TimerPhase.Danger, 'playing'],
  [Playback.Pause, TimerPhase.Default, 'paused'],
  [Playback.Pause, TimerPhase.Overtime, 'overtime'],
  [Playback.Roll, TimerPhase.Default, 'roll'],
  [Playback.Roll, TimerPhase.Pending, 'waiting'],
  [Playback.Armed, TimerPhase.Default, 'loaded'],
  [Playback.Stop, TimerPhase.None, 'stopped'],
])('shows %s in the %s phase as %s', (playback, phase, state) => {
  expect(getTimerState(playback, phase)).toBe(state);
});
