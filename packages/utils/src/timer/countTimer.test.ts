import {
  Playback,
  SimpleDirection,
  SimplePlayback,
  type TimerState,
  TimerPhase,
  runtimeStorePlaceholder,
} from 'ontime-types';

import { countAuxTimer, countTimer } from './countTimer.js';

const makeTimer = (patch: Partial<TimerState>): TimerState => ({
  ...runtimeStorePlaceholder.timer,
  playback: Playback.Play,
  phase: TimerPhase.Default,
  duration: 60_000,
  current: 50_000,
  elapsed: 10_000,
  timeWarning: 30_000,
  timeDanger: 10_000,
  ...patch,
});

const makeAux = (patch: Partial<typeof runtimeStorePlaceholder.auxtimer1>) => ({
  ...runtimeStorePlaceholder.auxtimer1,
  playback: SimplePlayback.Start,
  current: 5000,
  ...patch,
});

describe('countTimer()', () => {
  it.each([
    ['falls while it plays', {}, 5000, false, { current: 45_000, elapsed: 15_000, phase: TimerPhase.Default }],
    ['enters warning', {}, 20_000, false, { current: 30_000, phase: TimerPhase.Warning }],
    ['enters danger', {}, 40_000, false, { current: 10_000, phase: TimerPhase.Danger }],
    ['runs into overtime', {}, 65_000, false, { current: -15_000, elapsed: 75_000, phase: TimerPhase.Overtime }],
    ['waits at 0 for an end action', {}, 65_000, true, { current: 0, elapsed: 60_000, phase: TimerPhase.Danger }],
    ['waits at 0 in roll', { playback: Playback.Roll }, 65_000, false, { current: 0, phase: TimerPhase.Danger }],
    [
      'waits in roll on an event without a duration',
      { playback: Playback.Roll, current: 0 },
      5000,
      false,
      { current: 0 },
    ],
    ['goes on in overtime with an end action', { current: -1000 }, 5000, true, { current: -6000 }],
    [
      'counts to the start roll waits for, and no further',
      { playback: Playback.Roll, current: null, elapsed: null, secondaryTimer: 3000, phase: TimerPhase.Pending },
      5000,
      false,
      { secondaryTimer: 0, current: null, phase: TimerPhase.Pending },
    ],
  ])('%s', (_name, patch, ms, hasEndAction, expected) => {
    expect(countTimer(makeTimer(patch), ms, hasEndAction)).toMatchObject(expected);
  });

  it.each([Playback.Pause, Playback.Armed, Playback.Stop])('stands still in %s', (playback) => {
    const timer = makeTimer({ playback });
    expect(countTimer(timer, 5000, false)).toBe(timer);
  });
});

describe('countAuxTimer()', () => {
  it('counts a running timer in its direction', () => {
    expect(countAuxTimer(makeAux({ direction: SimpleDirection.CountDown }), 6000).current).toBe(-1000);
    expect(countAuxTimer(makeAux({ direction: SimpleDirection.CountUp }), 6000).current).toBe(11_000);
    expect(countAuxTimer(makeAux({ playback: SimplePlayback.Pause }), 6000).current).toBe(5000);
  });
});
