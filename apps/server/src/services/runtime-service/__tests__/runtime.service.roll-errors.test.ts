import { join } from 'node:path';

import {
  AutomationTrigger,
  OntimeEntry,
  PlayableEvent,
  Playback,
  TimerLifeCycle,
  runtimeStorePlaceholder,
} from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, createEvent } from 'ontime-utils';

import * as httpClient from '../../../api-data/automation/clients/http.client.js';
import * as logger from '../../../api-data/logs/logs.service.js';
import { makeRundown } from '../../../api-data/rundown/__mocks__/rundown.mocks.js';
import { rundownCache } from '../../../api-data/rundown/rundown.dao.js';
import { getFileToRead, initPersistence } from '../../../classes/data-provider/DataProvider.js';
import * as timeCore from '../../../lib/time-core/timeCore.js';
import { makeNewProject } from '../../../models/dataModel.js';
import { timerConfig } from '../../../setup/config.js';
import { eventStore } from '../../../stores/EventStore.js';
import { clearState, getState } from '../../../stores/runtimeState.js';
import { restoreService } from '../../restore-service/restore.service.js';
import { runtimeService } from '../runtime.service.js';

/** makes roll's decision fail, as a bug in it would */
const control = vi.hoisted(() => ({ throwMode: 'never' as 'never' | 'once' | 'always' }));
vi.mock('../roll.utils.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../roll.utils.js')>();
  return {
    ...actual,
    nextRollStep: vi.fn((...args: Parameters<typeof actual.nextRollStep>) => {
      if (control.throwMode === 'always') throw new Error('boom');
      if (control.throwMode === 'once') {
        control.throwMode = 'never';
        throw new Error('boom');
      }
      return actual.nextRollStep(...args);
    }),
  };
});

const hour = MILLIS_PER_HOUR;
const minute = MILLIS_PER_MINUTE;
const midnight = new Date(2026, 0, 1).getTime();

function event(id: string, timeStart: number, timeEnd: number, patch?: Partial<PlayableEvent>): PlayableEvent {
  return createEvent({ id, timeStart, timeEnd, ...patch }) as PlayableEvent;
}

function prepare(entries: OntimeEntry[], clock: number, order = entries.map((entry) => entry.id)) {
  vi.setSystemTime(midnight + clock);
  clearState(timeCore.now());
  rundownCache.init(
    makeRundown({
      entries: Object.fromEntries(entries.map((entry) => [entry.id, entry])),
      order,
    }),
    [],
  );
  runtimeService.init(null);
}

// Moving the wall clock alone does not run timers; advance one interval to deliver the update.
async function tickAt(clock: number) {
  vi.setSystemTime(midnight + clock - timerConfig.updateRate);
  vi.advanceTimersByTime(timerConfig.updateRate);
  await flushLifecycle();
}

function flushLifecycle() {
  return new Promise<void>((resolve) => process.nextTick(resolve));
}

function lifecycleOutputs() {
  return vi.mocked(httpClient.emitHTTP).mock.calls.map(([output, store]) => ({
    cycle: output.url,
    eventId: store.eventNow?.id,
  }));
}

beforeEach(async () => {
  const project = makeNewProject();
  const triggers: AutomationTrigger[] = [
    { cycle: TimerLifeCycle.onLoad },
    { cycle: TimerLifeCycle.onStart, skipOnResume: false },
    { cycle: TimerLifeCycle.onPlay },
    { cycle: TimerLifeCycle.onFinish },
    { cycle: TimerLifeCycle.onStop },
  ];
  for (const trigger of triggers) {
    project.automation.automations[trigger.cycle] = {
      id: trigger.cycle,
      title: trigger.cycle,
      triggers: [trigger],
      filter: { rule: 'all', conditions: [] },
      outputs: [{ type: 'http', url: trigger.cycle }],
    };
  }
  await initPersistence(join(process.env.ONTIME_DATA!, 'roll.json'), project);
  vi.useFakeTimers();
  vi.spyOn(httpClient, 'emitHTTP').mockImplementation(() => {});
  vi.spyOn(restoreService, 'save').mockResolvedValue();
  eventStore.init(structuredClone(runtimeStorePlaceholder));
  runtimeService.stop();
  await flushLifecycle();
});

afterEach(async () => {
  runtimeService.shutdown();
  await flushLifecycle();
  clearState(timeCore.now());
  await getFileToRead();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const failLogs = () =>
  logger
    .getRecentEntries()
    .map(({ text }) => text)
    .filter((text) => text.startsWith('Roll failed'));

describe('a roll transition which fails', () => {
  afterEach(() => {
    control.throwMode = 'never';
  });

  test('after an event finished, stops playback once rather than sit in overtime', async () => {
    prepare([event('A', 9 * hour, 10 * hour), event('B', 10 * hour, 11 * hour)], 10 * hour - minute);
    runtimeService.roll();
    await flushLifecycle();
    vi.mocked(httpClient.emitHTTP).mockClear();
    const failsBefore = failLogs().length;

    control.throwMode = 'once';
    await tickAt(10 * hour);
    await tickAt(10 * hour + minute);

    expect(failLogs().length - failsBefore).toBe(1);
    expect(lifecycleOutputs()).toEqual([
      { cycle: TimerLifeCycle.onFinish, eventId: 'A' },
      { cycle: TimerLifeCycle.onStop, eventId: undefined },
    ]);
    expect(getState()).toMatchObject({ eventNow: null, timer: { playback: Playback.Stop } });

    // the operator can roll again
    runtimeService.roll();
    expect(getState()).toMatchObject({ eventNow: { id: 'B' }, timer: { playback: Playback.Roll } });
  });

  test('when a wait ends, stops playback once rather than retry on every update', async () => {
    prepare([event('A', 9 * hour, 10 * hour), event('B', 11 * hour, 12 * hour)], 10 * hour + 30 * minute);
    runtimeService.roll();
    await flushLifecycle();
    vi.mocked(httpClient.emitHTTP).mockClear();
    const failsBefore = failLogs().length;

    control.throwMode = 'always';
    for (let tick = 0; tick < 30; tick++) await tickAt(11 * hour + tick * 32);

    expect(failLogs().length - failsBefore).toBe(1);
    expect(lifecycleOutputs()).toEqual([{ cycle: TimerLifeCycle.onStop, eventId: undefined }]);
    expect(getState()).toMatchObject({ eventNow: null, timer: { playback: Playback.Stop } });
  });
});
