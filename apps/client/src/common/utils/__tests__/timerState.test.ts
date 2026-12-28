import { Playback, TimerPhase } from 'ontime-types';
import { expect, it } from 'vitest';

import { getEndLabel, getStateLabel, getTimerState } from '../timerState';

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

it.each([
  [Playback.Roll, TimerPhase.Pending, 'Roll, starts in'],
  [Playback.Play, TimerPhase.Overtime, 'Overtime'],
  [Playback.Pause, TimerPhase.Overtime, 'Overtime, paused'],
])('describes %s in the %s phase as %s', (playback, phase, label) => {
  expect(getStateLabel(playback, phase)).toBe(label);
});

it('does not expect an end which has passed', () => {
  expect(getEndLabel('playing', false)).toBe('Expected end');
  expect(getEndLabel('playing', true)).toBe('Scheduled end');
  expect(getEndLabel('overtime', false)).toBe('Was due');
});
