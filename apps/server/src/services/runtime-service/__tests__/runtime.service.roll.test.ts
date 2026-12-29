import { join } from 'node:path';

import {
  AutomationDTO,
  AutomationTrigger,
  Duration,
  Instant,
  OntimeEntry,
  PlayableEvent,
  Playback,
  TimerLifeCycle,
  TimerPhase,
  runtimeStorePlaceholder,
} from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, createEvent, dayInMs } from 'ontime-utils';

import { addAutomation } from '../../../api-data/automation/automation.dao.js';
import { initAutomations } from '../../../api-data/automation/automation.service.js';
import * as httpClient from '../../../api-data/automation/clients/http.client.js';
import * as logger from '../../../api-data/logs/logs.service.js';
import { makeOntimeDelay, makeOntimeGroup, makeRundown } from '../../../api-data/rundown/__mocks__/rundown.mocks.js';
import { getCurrentRundownId, rundownCache } from '../../../api-data/rundown/rundown.dao.js';
import { getFileToRead, initPersistence } from '../../../classes/data-provider/DataProvider.js';
import * as timeCore from '../../../lib/time-core/timeCore.js';
import { makeNewProject } from '../../../models/dataModel.js';
import { timerConfig } from '../../../setup/config.js';
import { eventStore } from '../../../stores/EventStore.js';
import { clearState, getState, update } from '../../../stores/runtimeState.js';
import { restoreService } from '../../restore-service/restore.service.js';
import type { RuntimeRestore } from '../../restore-service/restore.types.js';
import { runtimeService } from '../runtime.service.js';

const hour = MILLIS_PER_HOUR;
const minute = MILLIS_PER_MINUTE;
const midnight = new Date(2026, 0, 1).getTime();

/** the tick the ticking timer runs, called directly to give it an instant other than the clock */
type TimerUpdate = { checkTimerUpdate: (typeof runtimeService)['checkTimerUpdate'] };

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

function httpAutomation(title: string, triggers: TimerLifeCycle[] = []): AutomationDTO {
  return {
    title,
    triggers,
    filter: { rule: 'all', conditions: [] },
    outputs: [{ type: 'http', url: title }],
  };
}

function onFinish(automationId: string): AutomationTrigger {
  return { id: automationId, cycle: TimerLifeCycle.onFinish, automationId };
}

function lifecycleOutputs() {
  return vi.mocked(httpClient.emitHTTP).mock.calls.map(([output, store]) => ({
    cycle: output.url,
    eventId: store.eventNow?.id,
  }));
}

beforeEach(async () => {
  const project = makeNewProject();
  const cycles = [
    TimerLifeCycle.onLoad,
    TimerLifeCycle.onStart,
    TimerLifeCycle.onPlay,
    TimerLifeCycle.onFinish,
    TimerLifeCycle.onStop,
  ];
  for (const cycle of cycles) {
    project.automation.automations[cycle] = { ...httpAutomation(cycle, [cycle]), id: cycle };
  }
  await initPersistence(join(process.env.ONTIME_DATA!, 'roll.json'), project);
  initAutomations();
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

describe('roll lifecycle', () => {
  test('joining an event sends load then start once, and ordinary ticks do not repeat them', async () => {
    prepare([event('now', hour, 2 * hour)], hour + 5 * minute);

    runtimeService.roll();
    await flushLifecycle();
    await tickAt(hour + 5 * minute + timerConfig.updateRate);

    expect(lifecycleOutputs()).toEqual([
      { cycle: TimerLifeCycle.onLoad, eventId: 'now' },
      { cycle: TimerLifeCycle.onStart, eventId: 'now' },
    ]);
  });

  test('pre-roll sends load immediately and start only when the countdown finishes', async () => {
    prepare([event('next', hour, 2 * hour)], hour - 100);

    runtimeService.roll();
    await flushLifecycle();
    expect(lifecycleOutputs()).toEqual([{ cycle: TimerLifeCycle.onLoad, eventId: 'next' }]);

    await tickAt(hour);
    expect(lifecycleOutputs()).toEqual([
      { cycle: TimerLifeCycle.onLoad, eventId: 'next' },
      { cycle: TimerLifeCycle.onStart, eventId: 'next' },
    ]);
    expect(getState().timer).toMatchObject({ playback: Playback.Roll, secondaryTimer: null });
  });

  test('taking over manual playback preserves its timing without repeating load or start automations', async () => {
    prepare([event('now', hour, 2 * hour)], hour + 5 * minute);
    runtimeService.startById('now');
    runtimeService.addTime(2 * minute);
    await flushLifecycle();
    vi.mocked(httpClient.emitHTTP).mockClear();

    runtimeService.roll();
    await tickAt(hour + 6 * minute);

    expect(lifecycleOutputs()).toEqual([]);
    expect(getState()).toMatchObject({
      timer: {
        playback: Playback.Roll,
        startedAt: hour + 5 * minute,
        addedTime: 2 * minute,
        current: 61 * minute,
        elapsed: minute,
      },
      offset: { absolute: 7 * minute },
    });
  });

  test('rolling from a pause on the event on air sends neither start nor play', async () => {
    prepare([event('now', hour, 2 * hour)], hour + 5 * minute);
    runtimeService.startById('now');
    runtimeService.pause();
    await flushLifecycle();
    vi.mocked(httpClient.emitHTTP).mockClear();

    runtimeService.roll();
    await flushLifecycle();

    expect(lifecycleOutputs()).toEqual([]);
  });

  test('roll ignores the automation which starts the next event and waits through a gap before starting the next event', async () => {
    prepare(
      [
        event('now', hour, 2 * hour, { triggers: [onFinish('start-next')] }),
        event('next', 2 * hour + minute, 3 * hour),
      ],
      2 * hour - 100,
    );
    runtimeService.roll();
    await flushLifecycle();
    vi.mocked(httpClient.emitHTTP).mockClear();

    await tickAt(2 * hour);
    expect(getState()).toMatchObject({
      eventNow: { id: 'next' },
      timer: { playback: Playback.Roll, phase: TimerPhase.Pending, secondaryTimer: minute },
    });
    expect(lifecycleOutputs().map(({ cycle }) => cycle)).toEqual([TimerLifeCycle.onFinish, TimerLifeCycle.onLoad]);

    await tickAt(2 * hour + minute);
    expect(lifecycleOutputs().map(({ cycle }) => cycle)).toEqual([
      TimerLifeCycle.onFinish,
      TimerLifeCycle.onLoad,
      TimerLifeCycle.onStart,
    ]);
  });

  test.each([
    {
      transition: 'the running event finishes',
      entries: [event('now', hour, 2 * hour), event('next', 2 * hour + minute, 3 * hour)],
      expected: { phase: TimerPhase.Pending, secondaryTimer: minute },
    },
    {
      transition: 'the event it waits for is due',
      entries: [event('next', 2 * hour, 3 * hour)],
      expected: { secondaryTimer: null },
    },
  ])('a roll transition on a late tick measures from the tick: $transition', ({ entries, expected }) => {
    prepare(entries, 2 * hour - 100);
    runtimeService.roll();

    const tick = (midnight + 2 * hour) as Instant;
    vi.setSystemTime(tick + 7);
    (runtimeService as unknown as TimerUpdate).checkTimerUpdate(update(tick), tick);

    expect(getState()).toMatchObject({ eventNow: { id: 'next' }, clock: 2 * hour, timer: expected });
  });
});

describe('automations which move on when an event finishes', () => {
  test.each([
    { automationId: 'start-next', playback: Playback.Play, startedAt: 2 * hour },
    { automationId: 'load-next', playback: Playback.Armed, startedAt: null },
  ])('$automationId leaves the next event in $playback', async ({ automationId, playback, startedAt }) => {
    prepare(
      [event('now', hour, 2 * hour, { triggers: [onFinish(automationId)] }), event('next', 3 * hour, 4 * hour)],
      hour,
    );
    runtimeService.startById('now');

    // seen a moment ahead of the end, the next event still starts at the end
    await tickAt(2 * hour - 5);
    vi.advanceTimersByTime(5);

    expect(getState()).toMatchObject({ eventNow: { id: 'next' }, timer: { playback, startedAt } });
  });
});

describe('roll refusal', () => {
  test('roll is refused while rolling or in overtime', async () => {
    prepare([event('A', 9 * hour, 10 * hour), event('B', 10 * hour, 11 * hour)], 9 * hour + 30 * minute);
    runtimeService.roll();
    const rolling = getState();

    runtimeService.roll();
    expect(getState()).toStrictEqual(rolling);

    runtimeService.stop();
    // started half an hour late, A runs until 10:30
    runtimeService.startById('A');
    await tickAt(10 * hour + 35 * minute);
    runtimeService.roll();
    expect(getState().timer).toMatchObject({ playback: Playback.Play, phase: TimerPhase.Overtime });
  });
});

describe('roll timer phases', () => {
  test('warning and danger automations are sent once as the timer reaches them', async () => {
    for (const cycle of [TimerLifeCycle.onWarning, TimerLifeCycle.onDanger]) {
      await addAutomation(httpAutomation(cycle, [cycle]));
    }
    prepare([event('now', hour, 2 * hour, { timeWarning: 10 * minute, timeDanger: 5 * minute })], hour + 40 * minute);
    runtimeService.roll();
    await flushLifecycle();

    await tickAt(hour + 50 * minute);
    await tickAt(hour + 51 * minute);
    await tickAt(hour + 55 * minute);
    await tickAt(hour + 56 * minute);

    expect(
      lifecycleOutputs().filter(({ cycle }) => cycle === TimerLifeCycle.onWarning || cycle === TimerLifeCycle.onDanger),
    ).toEqual([
      { cycle: TimerLifeCycle.onWarning, eventId: 'now' },
      { cycle: TimerLifeCycle.onDanger, eventId: 'now' },
    ]);
  });
});

describe('roll after the clock jumps', () => {
  test('a clock moved back is a time skip: roll waits for the event again, without loading it again', async () => {
    prepare([event('now', hour, 2 * hour)], hour + 5 * minute);
    runtimeService.roll();
    await flushLifecycle();
    vi.mocked(httpClient.emitHTTP).mockClear();

    await tickAt(30 * minute);

    expect(lifecycleOutputs()).toEqual([]);
    expect(getState()).toMatchObject({
      eventNow: { id: 'now' },
      timer: { playback: Playback.Roll, phase: TimerPhase.Pending, secondaryTimer: 30 * minute },
    });

    // the clock reached its start again, roll starts it as after any wait
    await tickAt(hour);
    expect(lifecycleOutputs()).toEqual([{ cycle: TimerLifeCycle.onStart, eventId: 'now' }]);
  });

  // a jump forward finishes the running event before the time skip check runs
  test('a clock moved past the end between ticks adds no lateness: roll joins the event on now', async () => {
    prepare([event('first', hour, 2 * hour), event('later', 3 * hour, 4 * hour)], hour + 5 * minute);
    runtimeService.roll();
    await flushLifecycle();
    vi.mocked(httpClient.emitHTTP).mockClear();

    await tickAt(3 * hour + 30 * minute);

    expect(lifecycleOutputs().map(({ cycle }) => cycle)).toEqual([
      TimerLifeCycle.onFinish,
      TimerLifeCycle.onLoad,
      TimerLifeCycle.onStart,
    ]);
    expect(getState()).toMatchObject({
      eventNow: { id: 'later' },
      timer: { playback: Playback.Roll, current: 30 * minute },
      offset: { absolute: 0 },
    });
  });
});

/** a restore point of roll on B, a patch saves what roll did */
const restorePoint = (patch: Partial<RuntimeRestore>): RuntimeRestore => ({
  rundownId: getCurrentRundownId(),
  playback: Playback.Roll,
  selectedEventId: 'B',
  startedAt: null,
  pausedAt: null,
  pausedDuration: 0 as Duration,
  addedTime: 0 as Duration,
  startEpoch: null,
  dayZero: null,
  offsetBaseline: null,
  groupStartedAt: null,
  rollStartsAt: null,
  ...patch,
});

describe('roll after a restart', () => {
  test('roll waiting for a run it started keeps waiting, from the restore point it saved', () => {
    // second starts with first, so it is on the second day, which roll waits for tomorrow
    prepare([event('first', 9 * hour, 10 * hour), event('second', 9 * hour, 10 * hour)], 10 * hour + 30 * minute);
    runtimeService.loadById('second');
    runtimeService.roll();
    const wait = 22 * hour + 30 * minute;
    expect(getState().timer.secondaryTimer).toBe(wait);
    const saved = vi.mocked(restoreService.save).mock.lastCall![0];

    clearState(timeCore.now());
    runtimeService.resume(saved);

    expect(getState()).toMatchObject({
      eventNow: { id: 'second' },
      timer: { playback: Playback.Roll, phase: TimerPhase.Pending, secondaryTimer: wait },
    });
  });

  test('roll waiting after a late end keeps waiting for the next event on plan, from the restore point it saved', async () => {
    prepare([event('A', 9 * hour, 10 * hour), event('B', 10 * hour + 30 * minute, 11 * hour)], 9 * hour + 30 * minute);
    runtimeService.roll();
    runtimeService.addTime(5 * minute);
    await tickAt(10 * hour + 5 * minute);
    expect(getState()).toMatchObject({ timer: { secondaryTimer: 25 * minute }, offset: { absolute: 0 } });
    const saved = vi.mocked(restoreService.save).mock.lastCall![0];

    vi.setSystemTime(midnight + 10 * hour + 20 * minute);
    clearState(timeCore.now());
    runtimeService.resume(saved);

    expect(getState()).toMatchObject({
      eventNow: { id: 'B' },
      timer: { playback: Playback.Roll, phase: TimerPhase.Pending, secondaryTimer: 10 * minute },
      offset: { absolute: 0 },
    });
  });

  test('roll waiting for an event a delay moved past midnight waits as long after a restart', () => {
    prepare(
      [
        event('show', 22 * hour, 23 * hour),
        // the gap absorbs 50 minutes
        makeOntimeDelay({ duration: 80 * minute }),
        event('late show', 23 * hour + 50 * minute, 30 * minute),
      ],
      23 * hour + 10 * minute,
    );
    runtimeService.roll();
    expect(getState().timer.secondaryTimer).toBe(70 * minute);
    const saved = vi.mocked(restoreService.save).mock.lastCall![0];

    vi.setSystemTime(midnight + 23 * hour + 30 * minute);
    clearState(timeCore.now());
    runtimeService.resume(saved);

    expect(getState()).toMatchObject({
      eventNow: { id: 'late show' },
      timer: { playback: Playback.Roll, phase: TimerPhase.Pending, secondaryTimer: 50 * minute },
    });
  });

  test('roll keeps the start of the group it was in', () => {
    const group = makeOntimeGroup({ id: 'group', entries: ['A', 'B'] });
    prepare(
      [
        group,
        event('A', 9 * hour, 10 * hour, { parent: group.id }),
        event('B', 10 * hour, 11 * hour, { parent: group.id }),
      ],
      10 * hour + 30 * minute,
      [group.id],
    );
    const startedAt = (midnight + 9 * hour) as Instant;

    runtimeService.resume(
      restorePoint({
        selectedEventId: 'A',
        startedAt,
        startEpoch: startedAt,
        dayZero: midnight as Instant,
        groupStartedAt: startedAt,
      }),
    );

    expect(getState()).toMatchObject({ eventNow: { id: 'B' }, rundown: { actualGroupStart: 9 * hour } });
  });

  test('roll picks up the event on now without running its load or start automations again', async () => {
    prepare([event('A', 9 * hour, 10 * hour), event('B', 10 * hour, 11 * hour)], 9 * hour + 30 * minute);
    const startedAt = (midnight + 9 * hour) as Instant;

    runtimeService.resume(
      restorePoint({ selectedEventId: 'A', startedAt, startEpoch: startedAt, dayZero: midnight as Instant }),
    );
    await tickAt(9 * hour + 30 * minute + timerConfig.updateRate);

    expect(lifecycleOutputs()).toEqual([]);
    expect(getState()).toMatchObject({
      eventNow: { id: 'A' },
      timer: { playback: Playback.Roll, current: 30 * minute - timerConfig.updateRate },
    });
  });

  test('roll waiting for an event which is due after the restart starts it, without loading it again', async () => {
    prepare([event('A', 9 * hour, 10 * hour), event('B', 10 * hour, 11 * hour)], 10 * hour + 30 * minute);

    runtimeService.resume(
      restorePoint({ dayZero: midnight as Instant, rollStartsAt: (midnight + 10 * hour) as Instant }),
    );
    await flushLifecycle();

    expect(lifecycleOutputs()).toEqual([{ cycle: TimerLifeCycle.onStart, eventId: 'B' }]);
    expect(getState()).toMatchObject({ eventNow: { id: 'B' }, timer: { playback: Playback.Roll } });
  });

  test('roll restarted after the last day of a rundown over several days loops to its first event', async () => {
    // B starts earlier than A, so it is on the second day
    prepare([event('A', 9 * hour, 10 * hour), event('B', 8 * hour, 12 * hour)], dayInMs + 13 * hour);

    runtimeService.resume(
      restorePoint({
        startedAt: (midnight + dayInMs + 8 * hour) as Instant,
        startEpoch: (midnight + 9 * hour) as Instant,
        dayZero: midnight as Instant,
      }),
    );
    await flushLifecycle();

    expect(lifecycleOutputs()).toEqual([{ cycle: TimerLifeCycle.onLoad, eventId: 'A' }]);
    expect(getState()).toMatchObject({
      eventNow: { id: 'A' },
      timer: { playback: Playback.Roll, phase: TimerPhase.Pending, secondaryTimer: 20 * hour },
    });
  });

  test('roll restarted after a wait ended in a start goes on with the event, without starting it again', async () => {
    prepare([event('A', 9 * hour, 10 * hour), event('B', 10 * hour + 30 * minute, 11 * hour)], 10 * hour + 10 * minute);
    runtimeService.roll();
    await tickAt(10 * hour + 30 * minute);
    await tickAt(10 * hour + 31 * minute);
    // the restart reads the point saved last, which has the start
    const saved = vi.mocked(restoreService.save).mock.lastCall![0];
    expect(saved).toMatchObject({
      selectedEventId: 'B',
      rollStartsAt: null,
      startedAt: midnight + 10 * hour + 30 * minute,
    });
    vi.mocked(httpClient.emitHTTP).mockClear();

    vi.setSystemTime(midnight + 10 * hour + 40 * minute);
    clearState(timeCore.now());
    runtimeService.resume(saved);
    await flushLifecycle();

    expect(lifecycleOutputs()).toEqual([]);
    expect(getState()).toMatchObject({
      eventNow: { id: 'B' },
      timer: { playback: Playback.Roll, current: 20 * minute },
    });
  });

  test('roll restarted keeps the time added to the event it plays', async () => {
    prepare([event('A', 9 * hour, 10 * hour), event('B', 10 * hour, 11 * hour)], 9 * hour + 10 * minute);
    runtimeService.roll();
    runtimeService.addTime(5 * minute);
    await flushLifecycle();
    const saved = vi.mocked(restoreService.save).mock.lastCall![0];
    vi.mocked(httpClient.emitHTTP).mockClear();

    vi.setSystemTime(midnight + 9 * hour + 30 * minute);
    clearState(timeCore.now());
    runtimeService.resume(saved);
    await flushLifecycle();

    expect(lifecycleOutputs()).toEqual([]);
    expect(getState()).toMatchObject({
      eventNow: { id: 'A' },
      timer: { playback: Playback.Roll, addedTime: 5 * minute, current: 35 * minute },
      offset: { absolute: 5 * minute },
    });
  });

  test('roll restarted on an event started ahead of plan goes on with it as it was', async () => {
    prepare([event('A', 9 * hour, 10 * hour), event('B', 11 * hour, 12 * hour)], 9 * hour + 10 * minute);
    // Play, then Roll, starts roll from another event
    runtimeService.loadById('B');
    runtimeService.start();
    runtimeService.roll();
    await flushLifecycle();
    const saved = vi.mocked(restoreService.save).mock.lastCall![0];
    vi.mocked(httpClient.emitHTTP).mockClear();

    vi.setSystemTime(midnight + 9 * hour + 30 * minute);
    clearState(timeCore.now());
    runtimeService.resume(saved);
    await tickAt(9 * hour + 31 * minute);

    // B started at 09:10, so it keeps its 21 minutes of progress rather than waiting for 11:00
    expect(lifecycleOutputs()).toEqual([]);
    expect(getState()).toMatchObject({
      eventNow: { id: 'B' },
      timer: { playback: Playback.Roll, phase: TimerPhase.Default, current: 39 * minute },
    });
  });

  test('roll restarted after the event it played ran out goes on to the next one, without its automations on finish', async () => {
    prepare([event('A', 9 * hour, 10 * hour), event('B', 10 * hour, 11 * hour)], 9 * hour + 10 * minute);
    runtimeService.roll();
    await flushLifecycle();
    const saved = vi.mocked(restoreService.save).mock.lastCall![0];
    vi.mocked(httpClient.emitHTTP).mockClear();

    vi.setSystemTime(midnight + 10 * hour + 30 * minute);
    clearState(timeCore.now());
    runtimeService.resume(saved);
    await flushLifecycle();

    expect(lifecycleOutputs()).toEqual([
      { cycle: TimerLifeCycle.onLoad, eventId: 'B' },
      { cycle: TimerLifeCycle.onStart, eventId: 'B' },
    ]);
    expect(getState()).toMatchObject({
      eventNow: { id: 'B' },
      timer: { playback: Playback.Roll, current: 30 * minute },
    });
  });
});

const rollLogs = () =>
  logger
    .getRecentEntries()
    .map(({ text }) => text)
    .filter((text) => text.startsWith('Roll') || text.startsWith('Event missed'));

describe('roll logs', () => {
  test('logs the events it passed after a clock jump, also past the end of a rundown over several days', async () => {
    prepare(
      [
        event('A', 9 * hour, 10 * hour),
        event('B', 10 * hour, 11 * hour),
        event('C', 8 * hour, 9 * hour),
        event('D', 9 * hour, 12 * hour),
      ],
      9 * hour + 30 * minute,
    );
    runtimeService.roll();
    const before = rollLogs().length;

    await tickAt(dayInMs + 8 * hour + 30 * minute);
    await tickAt(dayInMs + 13 * hour);

    expect(rollLogs().slice(before)).toEqual(['Event missed id=B', 'Event missed id=D']);
    // roll loops the rundown, it waits for its first event in the next run
    expect(getState()).toMatchObject({ eventNow: { id: 'A' }, timer: { phase: TimerPhase.Pending } });
  });

  test('logs the events it missed while the server was down', () => {
    prepare(
      [event('A', 9 * hour, 10 * hour), event('B', 10 * hour, 11 * hour), event('C', 11 * hour, 12 * hour)],
      11 * hour + 30 * minute,
    );
    const before = rollLogs().length;

    const startedAt = (midnight + 9 * hour) as Instant;
    runtimeService.resume(
      restorePoint({ selectedEventId: 'A', startedAt, startEpoch: startedAt, dayZero: midnight as Instant }),
    );

    expect(rollLogs().slice(before)).toEqual(['Event missed id=B']);
    expect(getState()).toMatchObject({ eventNow: { id: 'C' }, timer: { playback: Playback.Roll } });
  });
});

describe('roll and rundown edits', () => {
  /** every event left as a count to end one whose delay uses up its duration */
  function editToNoTimeLeft(events: PlayableEvent[]) {
    const delay = makeOntimeDelay({ id: 'delay', duration: 2 * hour });
    rundownCache.init(
      makeRundown({
        entries: Object.fromEntries([delay, ...events.map((e) => ({ ...e, countToEnd: true }))].map((e) => [e.id, e])),
        order: ['delay', ...events.map(({ id }) => id)],
      }),
      [],
    );
    runtimeService.notifyOfChangedEvents();
  }

  test('roll whose wait ends with nothing left to roll to stops, logging it once', async () => {
    const events = [event('A', 9 * hour, 10 * hour), event('B', 10 * hour, 11 * hour)];
    prepare(events, 8 * hour + 30 * minute);
    runtimeService.roll();
    const before = rollLogs().length;
    await flushLifecycle();
    vi.mocked(httpClient.emitHTTP).mockClear();

    editToNoTimeLeft(events);
    await tickAt(11 * hour);
    await tickAt(11 * hour + minute);

    expect(rollLogs().slice(before)).toEqual(['Roll skipped reason=no-events']);
    expect(getState().timer.playback).toBe(Playback.Stop);
    expect(lifecycleOutputs()).toEqual([{ cycle: TimerLifeCycle.onStop, eventId: undefined }]);
  });

  test('roll playing an event an edit leaves with nothing to roll to stops', async () => {
    const events = [event('A', 9 * hour, 10 * hour), event('B', 10 * hour, 11 * hour)];
    prepare(events, 9 * hour + 30 * minute);
    runtimeService.roll();
    await flushLifecycle();
    vi.mocked(httpClient.emitHTTP).mockClear();

    editToNoTimeLeft(events);
    await tickAt(10 * hour);

    expect(getState().timer.playback).toBe(Playback.Stop);
    expect(lifecycleOutputs()).toEqual([
      { cycle: TimerLifeCycle.onFinish, eventId: 'A' },
      { cycle: TimerLifeCycle.onStop, eventId: undefined },
    ]);
  });

  test('an event without a duration moved out of order while roll waits for it does not hold the show', async () => {
    const show = [event('A', 9 * hour, 10 * hour), event('B', 10 * hour + 30 * minute, 11 * hour)];
    const zeroAt = (at: number) => [show[0], event('zero', at, at), show[1]];
    prepare(zeroAt(10 * hour + 10 * minute), 10 * hour + minute);
    runtimeService.roll();
    expect(getState().eventNow?.id).toBe('zero');

    const edited = zeroAt(15 * hour);
    rundownCache.init(
      makeRundown({ entries: Object.fromEntries(edited.map((e) => [e.id, e])), order: edited.map((e) => e.id) }),
      [],
    );
    runtimeService.notifyOfChangedEvents();
    await tickAt(10 * hour + 2 * minute);

    expect(getState()).toMatchObject({ eventNow: { id: 'B' }, timer: { secondaryTimer: 28 * minute } });
  });

  test('deleting the event roll waits for stops playback, leaving no wait behind', async () => {
    const events = [event('A', 9 * hour, 10 * hour), event('B', 11 * hour, 12 * hour)];
    prepare(events, 10 * hour + 30 * minute);
    runtimeService.loadById('B');
    runtimeService.roll();
    await flushLifecycle();
    vi.mocked(httpClient.emitHTTP).mockClear();

    rundownCache.init(makeRundown({ entries: { A: events[0] }, order: ['A'] }), []);
    runtimeService.notifyOfChangedEvents();
    await tickAt(11 * hour);

    expect(getState()).toMatchObject({
      eventNow: null,
      timer: { playback: Playback.Stop },
      _timer: { rollStartsAt: null },
    });
    expect(lifecycleOutputs()).toEqual([{ cycle: TimerLifeCycle.onStop, eventId: undefined }]);
  });
});

describe('roll automations', () => {
  test('events without a duration at the same time play at once, in order, and clients only see the event after them', async () => {
    const zeroLength = ['one', 'two'].map((id) => event(id, 2 * hour, 2 * hour));
    prepare([event('first', hour, 2 * hour), ...zeroLength, event('next', 2 * hour, 3 * hour)], 2 * hour - 100);
    runtimeService.roll();
    await flushLifecycle();
    vi.mocked(httpClient.emitHTTP).mockClear();

    await tickAt(2 * hour);

    expect(lifecycleOutputs().map(({ cycle, eventId }) => `${cycle} ${eventId}`)).toEqual([
      'onFinish first',
      ...['one', 'two'].flatMap((id) => [`onLoad ${id}`, `onStart ${id}`, `onFinish ${id}`]),
      'onLoad next',
      'onStart next',
    ]);
    expect(getState()).toMatchObject({ eventNow: { id: 'next' }, timer: { startedAt: 2 * hour } });
    expect(eventStore.poll().eventNow?.id).toBe('next');
  });

  test('a late count to end event without a duration carries the lateness into the event after it', async () => {
    const zeroLength = event('zero', 2 * hour, 2 * hour, { countToEnd: true });
    prepare([event('first', hour, 2 * hour), zeroLength, event('next', 2 * hour, 3 * hour)], 2 * hour - minute);
    runtimeService.roll();
    runtimeService.addTime(minute);
    vi.advanceTimersByTime(2 * minute);

    expect(getState()).toMatchObject({
      eventNow: { id: 'next' },
      offset: { absolute: minute - timerConfig.triggerAhead },
    });
  });

  test('finish automations receive the event that finished when rolling into the next event', async () => {
    prepare([event('first', hour, 2 * hour), event('next', 2 * hour, 3 * hour)], 2 * hour - 100);
    runtimeService.roll();
    await flushLifecycle();
    vi.mocked(httpClient.emitHTTP).mockClear();

    await tickAt(2 * hour);

    expect(lifecycleOutputs()).toEqual([
      { cycle: TimerLifeCycle.onFinish, eventId: 'first' },
      { cycle: TimerLifeCycle.onLoad, eventId: 'next' },
      { cycle: TimerLifeCycle.onStart, eventId: 'next' },
    ]);
  });

  test("a cue's own finish automation is sent when roll advances to the next cue", async () => {
    const automation = await addAutomation(httpAutomation('event-finish'));
    const first = event('first', hour, 2 * hour, {
      triggers: [{ id: 'event-finish', cycle: TimerLifeCycle.onFinish, automationId: automation.id }],
    });
    prepare([first, event('next', 2 * hour, 3 * hour)], 2 * hour - 100);
    runtimeService.roll();
    await flushLifecycle();
    vi.mocked(httpClient.emitHTTP).mockClear();

    await tickAt(2 * hour);

    expect(lifecycleOutputs()).toContainEqual({ cycle: 'event-finish', eventId: 'first' });
  });

  test('clock automations on the tick roll advances report the event it advanced to', async () => {
    await addAutomation(httpAutomation(TimerLifeCycle.onClock, [TimerLifeCycle.onClock]));
    prepare([event('first', 4 * hour, 5 * hour), event('next', 5 * hour, 6 * hour)], 5 * hour - 100);
    runtimeService.roll();
    await flushLifecycle();
    vi.mocked(httpClient.emitHTTP).mockClear();

    await tickAt(5 * hour);

    expect(lifecycleOutputs()).toContainEqual({ cycle: TimerLifeCycle.onClock, eventId: 'next' });
    expect(lifecycleOutputs()).not.toContainEqual({ cycle: TimerLifeCycle.onClock, eventId: 'first' });
  });
});

describe('roll at the end of the show (edge case for repeated rundowns)', () => {
  test('finishing the last cue waits for tomorrow without emitting a new start automation', async () => {
    prepare([event('last', hour, 2 * hour)], 2 * hour - 100);
    runtimeService.roll();
    await flushLifecycle();
    vi.mocked(httpClient.emitHTTP).mockClear();

    await tickAt(2 * hour);

    expect(lifecycleOutputs()).toEqual([
      { cycle: TimerLifeCycle.onFinish, eventId: 'last' },
      { cycle: TimerLifeCycle.onLoad, eventId: 'last' },
    ]);
    expect(getState().timer).toMatchObject({ phase: TimerPhase.Pending, secondaryTimer: 23 * hour });
  });
});
