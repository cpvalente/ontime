import { Playback, SimpleDirection, SimplePlayback, TimerPhase, runtimeStorePlaceholder } from 'ontime-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { patchRuntime, patchRuntimeProperty, runtimeStore } from '../runtime';

describe('patchRuntimeProperty()', () => {
  it('preserves the previous snapshot when patching a property', () => {
    const initialState = runtimeStore.getState();
    runtimeStore.setState({ ping: 1 });
    const previous = runtimeStore.getState();
    let previousPing: number | undefined;
    const unsubscribe = runtimeStore.subscribe((_state, oldState) => {
      previousPing = oldState.ping;
    });

    try {
      patchRuntimeProperty('ping', 100);

      expect(previous.ping).toBe(1);
      expect(previousPing).toBe(1);
      expect(runtimeStore.getState().ping).toBe(100);
    } finally {
      unsubscribe();
      runtimeStore.setState(initialState, true);
    }
  });
});

describe('patchRuntime()', () => {
  const makeTimer = (current: number, playback = Playback.Play) => ({
    ...runtimeStorePlaceholder.timer,
    playback,
    current,
    elapsed: 60_000 - current,
    timeWarning: 30_000,
    timeDanger: 10_000,
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  });

  afterEach(() => {
    patchRuntime(runtimeStorePlaceholder);
    vi.useRealTimers();
  });

  it('counts on while the server is silent', () => {
    patchRuntime({
      timer: makeTimer(12_000),
      auxtimer1: {
        ...runtimeStorePlaceholder.auxtimer1,
        playback: SimplePlayback.Start,
        direction: SimpleDirection.CountDown,
        current: 5000,
      },
    });
    vi.advanceTimersByTime(13_100);

    const { timer, auxtimer1 } = runtimeStore.getState();
    expect(Math.ceil(timer.current! / 1000)).toBe(-1);
    expect(timer.phase).toBe(TimerPhase.Overtime);
    expect(Math.ceil(auxtimer1.current / 1000)).toBe(-8);
  });

  it('changes once per shown second, also while it waits at 0 for roll to go on', () => {
    patchRuntime({ timer: makeTimer(3000, Playback.Roll) });
    let changes = 0;
    const unsubscribe = runtimeStore.subscribe((state, previous) => {
      if (state.timer !== previous.timer) changes += 1;
    });
    vi.advanceTimersByTime(10_000);
    unsubscribe();

    expect(changes).toBeLessThanOrEqual(11);
    expect(runtimeStore.getState().timer.current).toBe(0);
  });

  it('waits at 0 for up to a second for the server to go on to the next event', () => {
    patchRuntime({ timer: makeTimer(2000), clock: 10_000 });
    vi.advanceTimersByTime(2900);
    expect(runtimeStore.getState()).toMatchObject({ timer: { current: 0, phase: TimerPhase.Danger }, clock: 12_001 });

    vi.advanceTimersByTime(200);
    expect(runtimeStore.getState()).toMatchObject({ timer: { phase: TimerPhase.Overtime }, clock: 12_001 });
  });

  it('stands still once the server says so', () => {
    patchRuntime({ timer: makeTimer(50_000) });
    patchRuntime({ timer: makeTimer(48_000, Playback.Pause) }, 100);
    vi.advanceTimersByTime(5000);

    expect(runtimeStore.getState().timer.current).toBe(48_000);
  });

  it.each([
    ['falling while it plays', makeTimer(60_000), 5001],
    ['falling while nothing runs', runtimeStorePlaceholder.timer, 5001],
    ['in place in a pause, which moves what is expected', makeTimer(60_000, Playback.Pause), 0],
    ['falling until overtime', makeTimer(2500), 2501],
    ['in place in overtime, which moves what is expected', makeTimer(-1000), 0],
  ])('keeps the time until something is expected %s', (_name, timer, counted) => {
    patchRuntime({ timer, clock: 10_000 });
    vi.advanceTimersByTime(5001);

    expect(runtimeStore.getState().clock).toBe(10_000 + counted);
  });
});
