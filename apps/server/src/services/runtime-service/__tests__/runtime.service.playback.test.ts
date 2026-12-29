import { type Duration, EndAction, type Instant, Playback, type PlayableEvent, TimerLifeCycle } from 'ontime-types';

import { triggerAutomations } from '../../../api-data/automation/automation.service.js';
import { moveReportDays, triggerReportEntry } from '../../../api-data/report/report.service.js';
import { makeRundown } from '../../../api-data/rundown/__mocks__/rundown.mocks.js';
import { getCurrentRundownId } from '../../../api-data/rundown/rundown.dao.js';
import { initRundown } from '../../../api-data/rundown/rundown.service.js';
import { timerConfig } from '../../../setup/config.js';
import * as runtimeState from '../../../stores/runtimeState.js';
import { runtimeService } from '../runtime.service.js';

/** time is faked before any import, so ticks keep the same phase as the clock origin */
const origin = vi.hoisted(() => {
  vi.useFakeTimers();
  vi.setSystemTime('jan 1 00:01');
  return Date.now();
});

/** when the runtime first reported the timer as finished */
const finished = vi.hoisted(() => ({ at: null as number | null }));

vi.mock('../../../stores/runtimeState.js', async (importOriginal) => {
  const actual = await importOriginal<typeof runtimeState>();
  return {
    ...actual,
    update: (...args: Parameters<typeof actual.update>) => {
      const result = actual.update(...args);
      if (result.hasTimerFinished) finished.at ??= Date.now();
      return result;
    },
  };
});

// the teleprompter follows rundown changes, which these tests do not look at
vi.mock('../../teleprompter-service/teleprompter.service.js');
vi.mock('../../../classes/data-provider/DataProvider.js', async () => {
  const { defaultPhaseThresholds } = await import('ontime-utils');
  return {
    getDataProvider: () => ({
      setCustomFields: <T>(newData: T) => newData,
      setRundown: <T>(newData: T) => newData,
      getSettings: () => ({ phaseThresholds: defaultPhaseThresholds }),
    }),
  };
});

vi.mock('../../restore-service/restore.service.js', () => ({
  restoreService: { save: vi.fn(() => Promise.resolve()), load: vi.fn(), clear: vi.fn() },
}));
vi.mock('../../../api-data/automation/automation.service.js', () => ({ triggerAutomations: vi.fn() }));
vi.mock('../../../api-data/report/report.service.js', () => ({ triggerReportEntry: vi.fn(), moveReportDays: vi.fn() }));

const interval = timerConfig.updateRate;
// one tick short of the end, the timer still has more than triggerAhead remaining
// and the next tick lands after the end, so only an anticipated tick can catch it in time
const duration = 32 * interval - 15;

function makeEvent(id: string, endAction = EndAction.None) {
  return {
    type: 'event',
    id,
    cue: id,
    timeStart: 0,
    timeEnd: duration,
    duration,
    skip: false,
    parent: null,
    endAction,
  } as PlayableEvent;
}

/** moves time to the next regular tick, so the cases above hold whatever ran before */
function alignToTick() {
  const sinceTick = (Date.now() - origin) % interval;
  if (sinceTick > 0) vi.advanceTimersByTime(interval - sinceTick);
}

/** the end must be seen within triggerAhead of the instant it happens, never after */
function expectFinishedNear(end: number) {
  expect(finished.at).not.toBeNull();
  const drift = finished.at! - end;
  expect(drift).toBeGreaterThanOrEqual(-timerConfig.triggerAhead);
  expect(drift).toBeLessThanOrEqual(0);
}

describe('runtime service playback', () => {
  beforeAll(() => {
    runtimeService.init(null);
  });

  afterAll(() => {
    runtimeService.shutdown();
    vi.useRealTimers();
  });

  async function loadRundown(...events: PlayableEvent[]) {
    const entries = Object.fromEntries(events.map((event) => [event.id, event]));
    await initRundown(makeRundown({ entries, order: events.map((event) => event.id) }), []);
    vi.advanceTimersByTime(0);
    alignToTick();
    finished.at = null;
  }

  afterEach(() => {
    runtimeService.stop();
  });

  it('starting an event sends load with the event armed, then start with it playing', async () => {
    await loadRundown(makeEvent('direct-start'));
    vi.mocked(triggerAutomations).mockClear();

    runtimeService.startById('direct-start');
    await new Promise<void>((resolve) => process.nextTick(resolve));

    const carried = Object.fromEntries(vi.mocked(triggerAutomations).mock.calls);
    expect(carried[TimerLifeCycle.onLoad]).toMatchObject({
      eventNow: { id: 'direct-start' },
      timer: { playback: Playback.Armed, startedAt: null },
    });
    expect(carried[TimerLifeCycle.onStart]).toMatchObject({
      eventNow: { id: 'direct-start' },
      timer: { playback: Playback.Play, startedAt: expect.any(Number) },
    });
  });

  it('sends start once per event and play every time playback goes to play', async () => {
    await loadRundown(makeEvent('resumed'));
    vi.mocked(triggerAutomations).mockClear();

    runtimeService.startById('resumed');
    vi.advanceTimersByTime(interval);
    runtimeService.pause();
    vi.advanceTimersByTime(interval);
    runtimeService.start();
    await new Promise<void>((resolve) => process.nextTick(resolve));

    const cycles = vi.mocked(triggerAutomations).mock.calls.map(([cycle]) => cycle);
    expect(cycles.filter((cycle) => cycle === TimerLifeCycle.onStart || cycle === TimerLifeCycle.onPlay)).toEqual([
      TimerLifeCycle.onStart,
      TimerLifeCycle.onPlay,
      TimerLifeCycle.onPlay,
    ]);
  });

  it('announces a phase once for each event, however the timer got into it', async () => {
    const thresholds = { timeWarning: duration + 1, timeDanger: 100 };
    await loadRundown({ ...makeEvent('short'), ...thresholds }, { ...makeEvent('shorter'), ...thresholds });
    vi.mocked(triggerAutomations).mockClear();

    runtimeService.startById('short');
    vi.advanceTimersByTime(2 * interval);
    runtimeService.startById('shorter');
    vi.advanceTimersByTime(2 * interval);
    runtimeService.addTime(-(duration - 4 * interval - 90));
    vi.advanceTimersByTime(2 * interval);
    await new Promise<void>((resolve) => process.nextTick(resolve));

    const phases = vi
      .mocked(triggerAutomations)
      .mock.calls.filter(([cycle]) => cycle === TimerLifeCycle.onWarning || cycle === TimerLifeCycle.onDanger)
      .map(([cycle, state]) => `${cycle} ${state.eventNow?.id}`);
    expect(phases).toEqual(['onWarning short', 'onWarning shorter', 'onDanger shorter']);
  });

  it('a restart does not announce the phase again', async () => {
    await loadRundown({ ...makeEvent('warned'), timeWarning: duration + 1, timeDanger: 100 });
    runtimeService.startById('warned');
    vi.advanceTimersByTime(interval);
    const saved = runtimeState.snapshotPlayback(runtimeState.getState(), getCurrentRundownId());
    runtimeService.stop();
    // a new process has announced nothing
    vi.advanceTimersByTime(interval);
    runtimeService.shutdown();
    await new Promise<void>((resolve) => process.nextTick(resolve));
    vi.mocked(triggerAutomations).mockClear();

    runtimeService.init(saved);
    vi.advanceTimersByTime(duration);
    await new Promise<void>((resolve) => process.nextTick(resolve));

    const cycles = vi.mocked(triggerAutomations).mock.calls.map(([cycle]) => cycle);
    expect(cycles).not.toContain(TimerLifeCycle.onWarning);
    expect(cycles).toContain(TimerLifeCycle.onDanger);
  });

  it('moves the report to the new day zero once the event before it has its end', async () => {
    await loadRundown(makeEvent('today'), makeEvent('tomorrow'));
    await new Promise<void>((resolve) => process.nextTick(resolve));
    vi.mocked(triggerReportEntry).mockClear();

    runtimeService.startById('today');
    runtimeService.startById('tomorrow');
    await new Promise<void>((resolve) => process.nextTick(resolve));

    expect(moveReportDays).toHaveBeenCalledExactlyOnceWith(1);
    const [movedAt] = vi.mocked(moveReportDays).mock.invocationCallOrder;
    const { calls, invocationCallOrder } = vi.mocked(triggerReportEntry).mock;
    const reported = calls.map(([cycle, state], index) => ({
      entry: `${cycle} ${state.eventNow?.id}`,
      isAfterMove: invocationCallOrder[index] > movedAt,
    }));
    expect(reported).toContainEqual({ entry: 'onStop today', isAfterMove: false });
    expect(reported).toContainEqual({ entry: 'onStart tomorrow', isAfterMove: true });
  });

  it('runs a command at the instant it is given, not at the clock', async () => {
    await loadRundown(makeEvent('given'));
    const startedAt = (Date.now() - 2000) as Instant;

    runtimeService.startById('given', startedAt);
    runtimeService.pause((startedAt + 1000) as Instant);

    expect(runtimeState.snapshotPlayback(runtimeState.getState(), getCurrentRundownId())).toMatchObject({
      playback: Playback.Pause,
      startedAt,
      pausedAt: startedAt + 1000,
    });
  });

  it('observes the end of an event ahead of its nominal end', async () => {
    await loadRundown(makeEvent('end'));

    const nominalEnd = Date.now() + duration;
    expect(runtimeService.startById('end')).toBe(true);

    vi.advanceTimersByTime(duration + interval);
    expectFinishedNear(nominalEnd);
  });

  it('reschedules the boundary after adding time', async () => {
    await loadRundown(makeEvent('add-time'));
    const startedAt = Date.now();
    runtimeService.startById('add-time');
    vi.advanceTimersByTime(10 * interval);

    // bring the end inside the current interval, ahead of the next regular tick
    const remaining = duration - 10 * interval;
    runtimeService.addTime(-(remaining - 20));

    vi.advanceTimersByTime(interval);
    expectFinishedNear(startedAt + 10 * interval + 20);
  });

  it('holds the end while paused and observes it after resuming', async () => {
    await loadRundown(makeEvent('pause'));
    runtimeService.startById('pause');
    vi.advanceTimersByTime(16 * interval);

    runtimeService.pause();
    vi.advanceTimersByTime(2 * duration);
    expect(finished.at).toBeNull();

    alignToTick();
    const resumedEnd = Date.now() + duration - 16 * interval;
    runtimeService.start();

    vi.advanceTimersByTime(duration);
    expectFinishedNear(resumedEnd);
  });

  it('does not observe an end after stopping', async () => {
    await loadRundown(makeEvent('stop'));
    runtimeService.startById('stop');
    vi.advanceTimersByTime(interval);

    expect(runtimeService.stop()).toBe(true);
    vi.advanceTimersByTime(2 * duration);

    expect(finished.at).toBeNull();
    expect(runtimeState.getState().timer.playback).toBe(Playback.Stop);
  });

  it('plays the next event when an event with PlayNext ends', async () => {
    await loadRundown(makeEvent('first', EndAction.PlayNext), makeEvent('second'));
    runtimeService.startById('first');

    vi.advanceTimersByTime(duration + interval);

    const { eventNow, timer } = runtimeState.getState();
    expect(eventNow?.id).toBe('second');
    expect(timer.playback).toBe(Playback.Play);
  });

  it('does not finish again or run the end action when resuming a timer past its end', async () => {
    await loadRundown(makeEvent('overtime', EndAction.PlayNext), makeEvent('next'));
    const startedAt = (Date.now() - 2 * duration) as Instant;
    runtimeService.resume({
      rundownId: getCurrentRundownId(),
      playback: Playback.Play,
      selectedEventId: 'overtime',
      startedAt,
      pausedAt: null,
      pausedDuration: 0 as Duration,
      addedTime: 0 as Duration,
      startEpoch: startedAt,
      dayZero: new Date(startedAt).setHours(0, 0, 0, 0) as Instant,
      offsetBaseline: null,
      groupStartedAt: null,
      rollStartsAt: null,
    });

    vi.advanceTimersByTime(4 * interval);

    expect(finished.at).toBeNull();
    const { eventNow, timer } = runtimeState.getState();
    expect(eventNow?.id).toBe('overtime');
    expect(timer.playback).toBe(Playback.Play);
  });
});

describe('runtime service timer', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not tick when imported', async () => {
    vi.useFakeTimers();
    vi.resetModules();
    await import('../runtime.service.js');

    expect(vi.getTimerCount()).toBe(0);
  });
});
