import { Playback, TimerPhase } from 'ontime-types';

import { type TimerPhaseInput, getTimerPhase } from './getTimerPhase.js';

describe('getTimerPhase()', () => {
  const makeInput = (patch: Partial<TimerPhaseInput>): TimerPhaseInput => ({
    playback: Playback.Play,
    current: null,
    secondaryTimer: null,
    timeWarning: 200,
    timeDanger: 100,
    ...patch,
  });

  it('should be None if the timer is not running', () => {
    const phase = getTimerPhase(makeInput({ playback: Playback.Stop, timeWarning: null, timeDanger: null }));
    expect(phase).toBe(TimerPhase.None);
  });

  it('can be in overtime', () => {
    const phase = getTimerPhase(makeInput({ current: -50 }));
    expect(phase).toBe(TimerPhase.Overtime);
  });

  it('can be danger', () => {
    const phase = getTimerPhase(makeInput({ current: 0 }));
    expect(phase).toBe(TimerPhase.Danger);
  });

  it('can be warning', () => {
    const phase = getTimerPhase(makeInput({ current: 150 }));
    expect(phase).toBe(TimerPhase.Warning);
  });

  it('is default if the timer is playing and there is none of the above', () => {
    const phase = getTimerPhase(makeInput({ current: 250 }));
    expect(phase).toBe(TimerPhase.Default);
  });

  it.each([
    ['warning', 200, TimerPhase.Warning],
    ['danger', 100, TimerPhase.Danger],
  ])('has entered the phase at exactly %s', (_name, current, expected) => {
    expect(getTimerPhase(makeInput({ current: current }))).toBe(expected);
  });

  it('keeps the phase while paused', () => {
    const phase = getTimerPhase(makeInput({ playback: Playback.Pause, current: 150 }));
    expect(phase).toBe(TimerPhase.Warning);
  });

  it('#1042 identifies waiting to roll', () => {
    const phase = getTimerPhase(
      makeInput({ playback: Playback.Roll, timeWarning: null, timeDanger: null, secondaryTimer: 168950 }),
    );
    expect(phase).toBe(TimerPhase.Pending);
  });
});
