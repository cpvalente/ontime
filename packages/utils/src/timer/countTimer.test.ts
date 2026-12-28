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
    ['falls while it plays', {}, 5000, { current: 45_000, elapsed: 15_000, phase: TimerPhase.Default }],
    ['enters warning', {}, 20_000, { current: 30_000, phase: TimerPhase.Warning }],
    ['enters danger', {}, 40_000, { current: 10_000, phase: TimerPhase.Danger }],
    ['runs into overtime', {}, 65_000, { current: -15_000, elapsed: 75_000, phase: TimerPhase.Overtime }],
    ['waits at 0 just after the end', {}, 50_999, { current: 0, elapsed: 60_000, phase: TimerPhase.Danger }],
    ['is in overtime a second after the end', {}, 51_000, { current: -1000, phase: TimerPhase.Overtime }],
    ['waits at 0 in roll', { playback: Playback.Roll }, 65_000, { current: 0, phase: TimerPhase.Danger }],
    ['waits in roll on an event without a duration', { playback: Playback.Roll, current: 0 }, 5000, { current: 0 }],
    ['goes on in overtime', { current: -100 }, 500, { current: -600 }],
    [
      'counts to the start roll waits for, and no further',
      { playback: Playback.Roll, current: null, elapsed: null, secondaryTimer: 3000, phase: TimerPhase.Pending },
      5000,
      { secondaryTimer: 0, current: null, phase: TimerPhase.Pending },
    ],
  ])('%s', (_name, patch, ms, expected) => {
    expect(countTimer(makeTimer(patch), ms)).toMatchObject(expected);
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
