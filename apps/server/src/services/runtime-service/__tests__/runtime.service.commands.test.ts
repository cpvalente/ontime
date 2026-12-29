/**
 * The commands operators and integrations (eg: Companion) send, run against the real runtime,
 * and what clients are sent as a result
 */
import { type Instant, type OntimeEntry, Playback, type PlayableEvent, TimerLifeCycle } from 'ontime-types';
import { MILLIS_PER_MINUTE, createEvent, createGroup } from 'ontime-utils';

import { triggerAutomations } from '../../../api-data/automation/automation.service.js';
import { makeRundown } from '../../../api-data/rundown/__mocks__/rundown.mocks.js';
import { getCurrentRundownId, rundownCache } from '../../../api-data/rundown/rundown.dao.js';
import { initRundown } from '../../../api-data/rundown/rundown.service.js';
import * as runtimeState from '../../../stores/runtimeState.js';
import { restoreService } from '../../restore-service/restore.service.js';
import { runtimeService } from '../runtime.service.js';

vi.hoisted(() => {
  vi.useFakeTimers();
  vi.setSystemTime('jan 1 10:00');
});

/** the patches sent to clients */
const sent = vi.hoisted(() => [] as Array<Record<string, unknown>>);

vi.mock('../../../adapters/WebsocketAdapter.js', () => ({
  socket: { sendAsJson: vi.fn((_tag: string, patch: Record<string, unknown>) => sent.push(patch)) },
  sendRefetch: vi.fn(),
}));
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

const minute = MILLIS_PER_MINUTE;
const tenOClock = 10 * 60 * minute;

function event(id: string, cue: string, patch: Partial<PlayableEvent> = {}): PlayableEvent {
  return createEvent({ id, cue, timeStart: tenOClock, timeEnd: tenOClock + 10 * minute, ...patch }) as PlayableEvent;
}

/** cues repeat, and the third event is skipped */
const events: OntimeEntry[] = [
  event('first', 'intro'),
  event('second', 'song'),
  { ...event('skipped', 'break'), skip: true } as OntimeEntry,
  event('third', 'intro'),
  createGroup({ id: 'group', title: 'group' }),
];

function rundownOf(entries: OntimeEntry[]) {
  return makeRundown({
    entries: Object.fromEntries(entries.map((entry) => [entry.id, entry])),
    order: entries.map((entry) => entry.id),
  });
}

async function loadRundown(entries: OntimeEntry[] = events) {
  await initRundown(rundownOf(entries), []);
  vi.advanceTimersByTime(0);
}

const state = () => runtimeState.getState();
const loaded = () => [state().eventNow?.id ?? null, state().timer.playback];
const sentKeys = () => sent.flatMap((patch) => Object.keys(patch));

/** lifecycle cycles are delivered once the command returns */
async function cycles() {
  await new Promise<void>((resolve) => process.nextTick(resolve));
  return vi.mocked(triggerAutomations).mock.calls.map(([cycle]) => cycle);
}

beforeAll(() => {
  runtimeService.init(null);
});

afterAll(() => {
  runtimeService.shutdown();
  vi.useRealTimers();
});

beforeEach(async () => {
  runtimeService.stop();
  vi.setSystemTime('jan 1 10:00');
  await loadRundown();
  await cycles();
  vi.clearAllMocks();
  sent.length = 0;
});

describe('choosing an event', () => {
  it('loads and starts by id and by index, the index counting skipped events', () => {
    expect(runtimeService.loadById('second')).toBe(true);
    expect(loaded()).toEqual(['second', Playback.Armed]);

    expect(runtimeService.startByIndex(3)).toBe(true);
    expect(loaded()).toEqual(['third', Playback.Play]);

    expect(runtimeService.loadByIndex(0)).toBe(true);
    expect(loaded()).toEqual(['first', Playback.Armed]);
  });

  it('refuses an unknown, skipped or non event entry, leaving playback as it is', () => {
    runtimeService.startById('first');

    expect(runtimeService.loadById('unknown')).toBe(false);
    expect(runtimeService.startById('unknown')).toBe(false);
    expect(runtimeService.loadById('group')).toBe(false);
    expect(runtimeService.startById('group')).toBe(false);
    expect(runtimeService.loadById('skipped')).toBe(false);
    expect(runtimeService.startById('skipped')).toBe(false);
    expect(runtimeService.loadByIndex(2)).toBe(false);
    expect(runtimeService.startByIndex(10)).toBe(false);
    expect(runtimeService.loadByCue('break')).toBe(false);
    expect(runtimeService.startByCue('unknown')).toBe(false);

    expect(loaded()).toEqual(['first', Playback.Play]);
  });

  it('finds a repeated cue after the loaded event, then from the top', () => {
    expect(runtimeService.loadByCue('intro')).toBe(true);
    // current behaviour: with nothing loaded the search starts after the first event
    expect(loaded()).toEqual(['third', Playback.Armed]);

    expect(runtimeService.loadByCue('intro')).toBe(true);
    expect(loaded()).toEqual(['first', Playback.Armed]);

    expect(runtimeService.loadByCue('intro')).toBe(true);
    expect(loaded()).toEqual(['third', Playback.Armed]);
  });

  it('starts the armed event when its cue is sent, and the next with that cue once it is playing', () => {
    runtimeService.loadById('first');

    expect(runtimeService.startByCue('intro')).toBe(true);
    expect(loaded()).toEqual(['first', Playback.Play]);

    expect(runtimeService.startByCue('intro')).toBe(true);
    expect(loaded()).toEqual(['third', Playback.Play]);
  });

  it('steps forwards and backwards over playable events', () => {
    expect(runtimeService.loadNext()).toBe(true);
    expect(loaded()).toEqual(['first', Playback.Armed]);

    expect(runtimeService.startNext()).toBe(true);
    expect(loaded()).toEqual(['second', Playback.Play]);

    expect(runtimeService.loadNext()).toBe(true);
    expect(loaded()).toEqual(['third', Playback.Armed]);

    expect(runtimeService.loadPrevious()).toBe(true);
    expect(loaded()).toEqual(['second', Playback.Armed]);

    expect(runtimeService.startPrevious()).toBe(true);
    expect(loaded()).toEqual(['first', Playback.Play]);
  });

  it('has nothing to step to in a rundown without events', async () => {
    await loadRundown([createGroup({ id: 'empty-group' })]);

    expect(runtimeService.loadNext()).toBe(false);
    expect(runtimeService.startNext()).toBe(false);
    expect(runtimeService.loadPrevious()).toBe(false);
    expect(runtimeService.startPrevious()).toBe(false);
  });

  it('reloads the loaded event back to armed, dropping the time it had', () => {
    expect(runtimeService.reload()).toBe(false);

    runtimeService.startById('second');
    runtimeService.addTime(minute);

    expect(runtimeService.reload()).toBe(true);
    expect(loaded()).toEqual(['second', Playback.Armed]);
    expect(state().timer).toMatchObject({ addedTime: 0, startedAt: null, current: 10 * minute });
  });
});

describe('commands which are not allowed', () => {
  it('does nothing without a loaded event, and sends no lifecycle', async () => {
    expect(runtimeService.start()).toBe(false);
    runtimeService.pause();
    expect(runtimeService.stop()).toBe(false);
    runtimeService.addTime(minute);
    expect(runtimeService.resetOffset()).toBe(false);
    expect(runtimeService.clearOffsetReset()).toBe(false);

    expect(state().timer).toMatchObject({ playback: Playback.Stop, addedTime: 0, current: null });
    expect(await cycles()).toEqual([]);
  });

  it('does not pause an armed event, nor start a playing one again', async () => {
    runtimeService.loadById('first');
    runtimeService.pause();
    expect(state().timer.playback).toBe(Playback.Armed);

    runtimeService.start();
    const { startedAt } = state().timer;
    vi.advanceTimersByTime(minute);
    expect(runtimeService.start()).toBe(false);

    expect(state().timer.startedAt).toBe(startedAt);
    expect(await cycles()).not.toContain(TimerLifeCycle.onPause);
  });
});

describe('offset reset', () => {
  it('sends the new offset at once, and the offset to the plan when cleared', () => {
    vi.setSystemTime('jan 1 10:05');
    runtimeService.startById('first');
    const late = state().offset.absolute;
    // positive is behind
    expect(late).toBe(5 * minute);
    sent.length = 0;

    expect(runtimeService.resetOffset()).toBe(true);
    expect(sent.at(-1)).toMatchObject({ offset: { absolute: late, relative: 0 } });

    expect(runtimeService.clearOffsetReset()).toBe(true);
    expect(sent.at(-1)).toMatchObject({ offset: { relative: late } });
  });
});

describe('adding time', () => {
  const finishes = async () => (await cycles()).filter((cycle) => cycle === TimerLifeCycle.onFinish).length;

  it('finishes an event which is taken past its end, once', async () => {
    runtimeService.startById('first');

    runtimeService.addTime(-15 * minute);
    vi.advanceTimersByTime(2000);

    expect(state().timer.current).toBeLessThan(0);
    expect(await finishes()).toBe(1);
  });

  it('lets an event taken out of overtime finish again', async () => {
    runtimeService.startById('first');
    vi.advanceTimersByTime(11 * minute);
    expect(await finishes()).toBe(1);

    runtimeService.addTime(2 * minute);
    expect(state().timer.current).toBeGreaterThan(0);
    vi.advanceTimersByTime(2 * minute);

    expect(await finishes()).toBe(2);
  });

  it('does not finish again while the event stays in overtime', async () => {
    runtimeService.startById('first');
    vi.advanceTimersByTime(12 * minute);

    runtimeService.addTime(minute);
    runtimeService.addTime(-minute);
    vi.advanceTimersByTime(2000);

    expect(await finishes()).toBe(1);
  });
});

describe('what clients are sent', () => {
  it('sends the clock once a second while idle, and nothing else', () => {
    // the first tick catches up with the time set for this test
    vi.advanceTimersByTime(100);
    sent.length = 0;

    vi.advanceTimersByTime(3000);

    expect(sent).toHaveLength(3);
    expect(new Set(sentKeys())).toEqual(new Set(['clock']));
  });

  it('sends what a command changed in one patch', () => {
    runtimeService.startById('first');

    expect(sent).toHaveLength(1);
    expect(Object.keys(sent[0]).sort()).toEqual(
      ['clock', 'eventNext', 'eventNow', 'offset', 'rundown', 'timer'].sort(),
    );
  });

  it('sends the clock with the timer, without unchanged entries, as the seconds roll over', () => {
    // off the second, so the timer and the clock do not roll over together by themselves
    vi.setSystemTime('jan 1 10:00:00.500');
    runtimeService.startById('first');
    sent.length = 0;

    vi.advanceTimersByTime(3100);

    const timerPatches = sent.filter((patch) => 'timer' in patch);
    expect(timerPatches).toHaveLength(3);
    for (const patch of timerPatches) {
      expect(patch).toHaveProperty('clock');
    }
    expect(sentKeys()).not.toContain('eventNow');
    expect(sentKeys()).not.toContain('rundown');
  });

  it('holds back a ticking offset until the clock ticks', () => {
    runtimeService.startById('first');
    runtimeService.pause();
    sent.length = 0;

    vi.advanceTimersByTime(500);
    expect(sent).toEqual([]);

    vi.advanceTimersByTime(600);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toHaveProperty('offset');
  });

  it('sends an edited entry again, and only that entry', () => {
    runtimeService.startById('first');
    sent.length = 0;

    rundownCache.init(rundownOf([{ ...event('first', 'intro'), title: 'renamed' }, ...events.slice(1)]), []);
    runtimeService.notifyOfChangedEvents();

    expect(sentKeys()).toEqual(['eventNow']);
    expect(sent[0]).toMatchObject({ eventNow: { title: 'renamed' } });
  });
});

describe('restore point', () => {
  it('is saved on transitions, not as the timer ticks', () => {
    runtimeService.startById('first');
    vi.mocked(restoreService.save).mockClear();

    vi.advanceTimersByTime(3000);
    expect(restoreService.save).not.toHaveBeenCalled();

    runtimeService.pause((Date.now() + 1) as Instant);
    expect(restoreService.save).toHaveBeenCalledWith(
      expect.objectContaining({ playback: Playback.Pause, rundownId: getCurrentRundownId() }),
    );
  });
});
