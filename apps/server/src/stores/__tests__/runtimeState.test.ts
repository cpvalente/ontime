import {
  type Day,
  type Duration,
  Instant,
  type Maybe,
  OntimeEvent,
  PlayableEvent,
  Playback,
  type Rundown,
  SupportedEntry,
  TimerPhase,
  TimerType,
} from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, defaultPhaseThresholds } from 'ontime-utils';

import {
  makeOntimeDelay,
  makeOntimeEvent,
  makeOntimeGroup,
  makeOntimeMilestone,
  makeRundown,
} from '../../api-data/rundown/__mocks__/rundown.mocks.js';
import { rundownCache } from '../../api-data/rundown/rundown.dao.js';
import { initRundown } from '../../api-data/rundown/rundown.service.js';
import { RundownMetadata } from '../../api-data/rundown/rundown.types.js';
import * as timeCore from '../../lib/time-core/timeCore.js';
import {
  type RuntimeState,
  addTime,
  clearOffsetReset,
  clearState,
  getGroupTimerState,
  getState,
  load,
  loadGroupFlagAndEnd,
  pause,
  resetOffset,
  resume,
  roll,
  rollNext,
  setPhaseThresholds,
  snapshotPlayback,
  start,
  stop,
  update,
  updateAll,
  updateRundownData,
} from '../runtimeState.js';

/**
 * Loads a rundown and gives the runtime state its derived data
 * outside of tests, the runtime service does this when it is told of the change
 */
async function initTestRundown(rundown: Rundown) {
  await initRundown(rundown, []);
  vi.runAllTimers();
  updateRundownData(rundownCache.get().metadata);
}

const mockEvent = {
  type: 'event',
  id: 'mock',
  cue: 'mock',
  timeStart: 0,
  timeEnd: 1000,
  duration: 1000,
  skip: false,
  parent: null,
} as PlayableEvent;

const mockState = {
  clock: 666,
  eventNow: null,
  eventNext: null,
  rundown: {
    selectedEventIndex: null,
    numEvents: 0,
  },
  timer: {
    addedTime: 0,
    current: null,
    duration: null,
    elapsed: null,
    expectedFinish: null,
    playback: Playback.Stop,
    secondaryTimer: null,
    startedAt: null,
  },
  _timer: {
    pausedAt: null,
    hasFinished: false,
  },
} as RuntimeState;

// the teleprompter follows rundown changes, which these tests do not look at
vi.mock('../../services/teleprompter-service/teleprompter.service.js');
vi.mock('../../classes/data-provider/DataProvider.js', () => {
  return {
    getDataProvider: vi.fn().mockImplementation(() => {
      return {
        setCustomFields: vi.fn().mockImplementation((newData) => newData),
        setRundown: vi.fn().mockImplementation((newData) => newData),
        getAutomation: vi.fn().mockReturnValue({
          enabledAutomations: false,
          enabledOscIn: false,
          oscPortIn: 0,
          triggers: [],
          automations: {},
        }),
      };
    }),
  };
});

describe('mutation on runtimeState', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime('jan 1 00:01');
  });
  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  describe('playback operations', () => {
    it('refuses if nothing is loaded', async () => {
      // force update
      await initTestRundown(makeRundown({}));

      let success = start(timeCore.now(), mockState);
      expect(success).toBe(false);

      success = pause(timeCore.now());
      expect(success).toBe(false);
    });

    test('normal playback cycle', async () => {
      // 1. Load event
      const mockRundown = makeRundown({
        entries: { [mockEvent.id]: mockEvent, event2: { ...mockEvent, id: 'event2' } },
        order: [mockEvent.id, 'event2'],
      });
      // force update
      await initTestRundown(mockRundown);

      const { metadata, rundown } = rundownCache.get();
      load(mockEvent, rundown, metadata, timeCore.now());
      let newState = getState();
      expect(newState.eventNow?.id).toBe(mockEvent.id);
      expect(newState.eventNext?.id).toBe('event2');
      expect(newState.timer.playback).toBe(Playback.Armed);
      expect(newState.clock).not.toBe(666);
      expect(newState.groupNow).toBeNull();

      // 2. Start event
      vi.setSystemTime('jan 1 00:02');
      let success = start(timeCore.now());
      newState = getState();
      expect(success).toBe(true);
      expect(newState.timer).toMatchObject({
        playback: Playback.Play,
      });
      expect(newState.rundown.actualStart).toBe(newState.clock);

      // 3. Pause event
      vi.setSystemTime('jan 1 00:03');
      success = pause(timeCore.now());
      newState = getState();
      expect(success).toBe(true);
      expect(newState.clock).not.toBe(666);
      expect(newState.timer).toMatchObject({
        playback: Playback.Pause,
        addedTime: 0,
      });
      expect(newState._timer.pausedAt).toEqual(Date.now());

      success = pause(timeCore.now());
      expect(success).toBe(false);

      // 4. Restart event
      vi.setSystemTime('jan 1 00:04');
      success = start(timeCore.now());
      newState = getState();
      expect(success).toBe(true);
      expect(newState.timer).toMatchObject({
        playback: Playback.Play,
        secondaryTimer: null,
      });
      expect(newState.timer).toEqual(
        expect.objectContaining({
          current: expect.any(Number),
          duration: expect.any(Number),
          elapsed: expect.any(Number),
          expectedFinish: expect.any(Number),
          startedAt: expect.any(Number),
        }),
      );
      expect(newState._timer.pausedAt).toBeNull();

      // 5. Stop event
      vi.setSystemTime('jan 1 00:05');
      success = stop(timeCore.now());
      newState = getState();
      expect(success).toBe(true);
      expect(newState.eventNow).toBe(null);
      expect(newState.timer).toMatchObject({
        playback: Playback.Stop,
        duration: null,
        elapsed: null,
        expectedFinish: null,
        startedAt: null,
      });
      expect(newState.rundown.actualStart).toBeNull();
    });

    test('elapsed remains active time when adding and removing time', async () => {
      clearState(timeCore.now());
      const event = {
        ...mockEvent,
        id: 'elapsed-add-time',
        timeStart: 0,
        timeEnd: 10 * MILLIS_PER_MINUTE,
        duration: 10 * MILLIS_PER_MINUTE,
      };
      const mockRundown = makeRundown({
        entries: { [event.id]: event },
        order: [event.id],
      });

      await initTestRundown(mockRundown);

      const { metadata, rundown } = rundownCache.get();
      vi.setSystemTime('jan 1 00:00');
      load(event, rundown, metadata, timeCore.now());
      start(timeCore.now());

      vi.setSystemTime('jan 1 00:02');
      update(timeCore.now());

      addTime(5 * MILLIS_PER_MINUTE, timeCore.now());
      let state = getState();
      expect(state.timer.elapsed).toBe(2 * MILLIS_PER_MINUTE);
      expect(state.timer.duration! - state.timer.current!).toBe(-3 * MILLIS_PER_MINUTE);

      addTime(-8 * MILLIS_PER_MINUTE, timeCore.now());
      state = getState();
      expect(state.timer.elapsed).toBe(2 * MILLIS_PER_MINUTE);
      expect(state.timer.duration! - state.timer.current!).toBe(5 * MILLIS_PER_MINUTE);
    });

    test('elapsed excludes time spent paused after resume', async () => {
      clearState(timeCore.now());
      const event = {
        ...mockEvent,
        id: 'elapsed-pause',
        timeStart: 0,
        timeEnd: 10 * MILLIS_PER_MINUTE,
        duration: 10 * MILLIS_PER_MINUTE,
      };
      const mockRundown = makeRundown({
        entries: { [event.id]: event },
        order: [event.id],
      });

      await initTestRundown(mockRundown);

      const { metadata, rundown } = rundownCache.get();
      vi.setSystemTime('jan 1 00:00');
      load(event, rundown, metadata, timeCore.now());
      start(timeCore.now());

      vi.setSystemTime('jan 1 00:02');
      update(timeCore.now());
      pause(timeCore.now());

      vi.setSystemTime('jan 1 00:07');
      start(timeCore.now());
      let state = getState();
      expect(state.timer.elapsed).toBe(2 * MILLIS_PER_MINUTE);

      vi.setSystemTime('jan 1 00:08');
      update(timeCore.now());
      state = getState();
      expect(state.timer.elapsed).toBe(3 * MILLIS_PER_MINUTE);
    });

    test('a pause across midnight keeps the countdown frozen and resumes with five minutes of delay', async () => {
      clearState(timeCore.now());
      const event = {
        ...mockEvent,
        id: 'midnight-pause',
        timeStart: 23 * MILLIS_PER_HOUR,
        timeEnd: MILLIS_PER_HOUR,
        duration: 2 * MILLIS_PER_HOUR,
      };
      await initTestRundown(makeRundown({ entries: { [event.id]: event }, order: [event.id] }));
      const { metadata, rundown } = rundownCache.get();

      vi.setSystemTime('jan 1 23:50');
      load(event, rundown, metadata, timeCore.now());
      start(timeCore.now());
      vi.setSystemTime('jan 1 23:58');
      update(timeCore.now());
      pause(timeCore.now());

      vi.setSystemTime('jan 2 00:03');
      update(timeCore.now());
      let state = getState();
      expect(state.timer.current).toBe(112 * MILLIS_PER_MINUTE);
      expect(state.timer.elapsed).toBe(8 * MILLIS_PER_MINUTE);
      expect(state.timer.expectedFinish).toBe(1 * MILLIS_PER_HOUR + 55 * MILLIS_PER_MINUTE);
      expect(state.offset.absolute).toBe(55 * MILLIS_PER_MINUTE);

      start(timeCore.now());
      state = getState();
      expect(state._timer.pausedDuration).toBe(5 * MILLIS_PER_MINUTE);
      expect(state.timer.current).toBe(112 * MILLIS_PER_MINUTE);
      expect(state.timer.elapsed).toBe(8 * MILLIS_PER_MINUTE);
      expect(state.offset.absolute).toBe(55 * MILLIS_PER_MINUTE);

      vi.setSystemTime('jan 2 00:05');
      update(timeCore.now());
      state = getState();
      expect(state.timer.current).toBe(110 * MILLIS_PER_MINUTE);
      expect(state.timer.elapsed).toBe(10 * MILLIS_PER_MINUTE);
    });

    test('a count to end event counts through midnight to its end the day after', async () => {
      clearState(timeCore.now());
      const event = {
        ...mockEvent,
        id: 'count-to-end-overnight',
        timeStart: 23 * MILLIS_PER_HOUR,
        timeEnd: MILLIS_PER_HOUR,
        duration: 2 * MILLIS_PER_HOUR,
        countToEnd: true,
      };
      await initTestRundown(makeRundown({ entries: { [event.id]: event }, order: [event.id] }));
      const { metadata, rundown } = rundownCache.get();

      vi.setSystemTime('jan 1 23:00');
      load(event, rundown, metadata, timeCore.now());
      start(timeCore.now());

      vi.setSystemTime('jan 2 00:30');
      update(timeCore.now());
      let state = getState();
      expect(state.timer.current).toBe(30 * MILLIS_PER_MINUTE);
      expect(state.offset.absolute).toBe(0);

      vi.setSystemTime('jan 2 01:10');
      update(timeCore.now());
      state = getState();
      expect(state.timer.current).toBe(-10 * MILLIS_PER_MINUTE);
      expect(state.offset.absolute).toBe(10 * MILLIS_PER_MINUTE);
    });

    test('a count to end event does not finish while paused past its planned end', async () => {
      clearState(timeCore.now());
      const event = {
        ...mockEvent,
        id: 'count-to-end-pause-past-end',
        timeStart: 10 * MILLIS_PER_HOUR,
        timeEnd: 10 * MILLIS_PER_HOUR + 30 * MILLIS_PER_MINUTE,
        duration: 30 * MILLIS_PER_MINUTE,
        countToEnd: true,
      };
      await initTestRundown(makeRundown({ entries: { [event.id]: event }, order: [event.id] }));
      const { metadata, rundown } = rundownCache.get();

      vi.setSystemTime('jan 1 10:00');
      load(event, rundown, metadata, timeCore.now());
      start(timeCore.now());
      vi.setSystemTime('jan 1 10:25');
      update(timeCore.now());
      pause(timeCore.now());

      vi.setSystemTime('jan 1 10:35');
      const { hasTimerFinished } = update(timeCore.now());
      const state = getState();
      expect(hasTimerFinished).toBe(false);
      expect(state.timer.current).toBe(5 * MILLIS_PER_MINUTE);
      expect(state.timer.phase).not.toBe(TimerPhase.Overtime);
    });

    test('a pause gives a count to end event time, as added time does', async () => {
      clearState(timeCore.now());
      const event = {
        ...mockEvent,
        id: 'count-to-end-pause',
        timeStart: 10 * MILLIS_PER_HOUR,
        timeEnd: 10 * MILLIS_PER_HOUR + 30 * MILLIS_PER_MINUTE,
        duration: 30 * MILLIS_PER_MINUTE,
        countToEnd: true,
      };
      await initTestRundown(makeRundown({ entries: { [event.id]: event }, order: [event.id] }));
      const { metadata, rundown } = rundownCache.get();

      vi.setSystemTime('jan 1 10:00');
      load(event, rundown, metadata, timeCore.now());
      start(timeCore.now());
      vi.setSystemTime('jan 1 10:10');
      update(timeCore.now());
      pause(timeCore.now());

      // while paused, the countdown holds and the end moves by the time paused
      vi.setSystemTime('jan 1 10:12');
      update(timeCore.now());
      let state = getState();
      expect(state.timer.current).toBe(20 * MILLIS_PER_MINUTE);
      expect(state.timer.expectedFinish).toBe(10 * MILLIS_PER_HOUR + 32 * MILLIS_PER_MINUTE);
      expect(state.offset.absolute).toBe(2 * MILLIS_PER_MINUTE);

      // resuming keeps the pause as added time, nothing jumps
      start(timeCore.now());
      state = getState();
      expect(state.timer.addedTime).toBe(2 * MILLIS_PER_MINUTE);
      expect(state.timer.current).toBe(20 * MILLIS_PER_MINUTE);
      expect(state.timer.expectedFinish).toBe(10 * MILLIS_PER_HOUR + 32 * MILLIS_PER_MINUTE);
      expect(state.offset.absolute).toBe(2 * MILLIS_PER_MINUTE);

      vi.setSystemTime('jan 1 10:13');
      update(timeCore.now());
      state = getState();
      expect(state.timer.current).toBe(19 * MILLIS_PER_MINUTE);
      expect(state.timer.expectedFinish).toBe(10 * MILLIS_PER_HOUR + 32 * MILLIS_PER_MINUTE);
      expect(state.offset.absolute).toBe(2 * MILLIS_PER_MINUTE);
    });

    test('a pause longer than a day gives the event all the time paused', async () => {
      clearState(timeCore.now());
      const event = {
        ...mockEvent,
        id: 'long-pause',
        timeStart: 0,
        timeEnd: MILLIS_PER_HOUR,
        duration: MILLIS_PER_HOUR,
      };
      await initTestRundown(makeRundown({ entries: { [event.id]: event }, order: [event.id] }));
      const { metadata, rundown } = rundownCache.get();

      vi.setSystemTime('jan 1 10:00');
      load(event, rundown, metadata, timeCore.now());
      start(timeCore.now());
      vi.setSystemTime('jan 1 10:10');
      pause(timeCore.now());

      vi.setSystemTime('jan 2 11:10');
      update(timeCore.now());
      let state = getState();
      expect(state.timer.current).toBe(50 * MILLIS_PER_MINUTE);

      start(timeCore.now());
      state = getState();
      expect(state.timer.addedTime).toBe(25 * MILLIS_PER_HOUR);
      expect(state.timer.current).toBe(50 * MILLIS_PER_MINUTE);
      expect(state.timer.elapsed).toBe(10 * MILLIS_PER_MINUTE);
    });

    test('a timer playing across a DST change counts to its planned end', async () => {
      clearState(timeCore.now());
      // Europe/Copenhagen springs forward at 02:00 on 2026-03-29
      const event = {
        ...mockEvent,
        id: 'dst-play',
        timeStart: MILLIS_PER_HOUR + 30 * MILLIS_PER_MINUTE,
        timeEnd: 3 * MILLIS_PER_HOUR + 30 * MILLIS_PER_MINUTE,
        duration: 2 * MILLIS_PER_HOUR,
      };
      await initTestRundown(makeRundown({ entries: { [event.id]: event }, order: [event.id] }));
      const { metadata, rundown } = rundownCache.get();

      vi.setSystemTime(new Date(2026, 2, 29, 1, 30));
      load(event, rundown, metadata, timeCore.now());
      start(timeCore.now());
      vi.setSystemTime(new Date(2026, 2, 29, 3, 30));
      update(timeCore.now());

      const state = getState();
      expect(state.timer.current).toBe(0);
      expect(state.timer.expectedFinish).toBe(event.timeEnd);
      expect(state.offset.absolute).toBe(0);
    });

    test('resume keeps a paused timer paused, with the time it was paused', async () => {
      clearState(timeCore.now());
      const event = { ...mockEvent, id: 'paused', timeStart: 0, timeEnd: MILLIS_PER_HOUR, duration: MILLIS_PER_HOUR };
      await initTestRundown(makeRundown({ entries: { [event.id]: event }, order: [event.id] }));
      const { metadata, rundown } = rundownCache.get();

      // started at 10:00, paused 10:05 to 10:07, paused again since 10:20
      const startedAt = new Date('jan 1 10:00').getTime() as Instant;
      vi.setSystemTime('jan 1 10:30');
      resume(
        {
          rundownId: rundown.id,
          playback: Playback.Pause,
          selectedEventId: event.id,
          startedAt,
          pausedAt: new Date('jan 1 10:20').getTime() as Instant,
          pausedDuration: (2 * MILLIS_PER_MINUTE) as Duration,
          addedTime: (2 * MILLIS_PER_MINUTE) as Duration,
          startEpoch: startedAt,
          startDayOffset: 0 as Day,
          offsetBaseline: null,
          groupStartedAt: null,
        },
        event,
        rundown,
        metadata,
        timeCore.now(),
      );

      let state = getState();
      expect(state.timer.playback).toBe(Playback.Pause);
      expect(state.timer.elapsed).toBe(18 * MILLIS_PER_MINUTE);
      expect(state.timer.current).toBe(42 * MILLIS_PER_MINUTE);

      start(timeCore.now());
      state = getState();
      expect(state.timer.addedTime).toBe(12 * MILLIS_PER_MINUTE);
      expect(state._timer.pausedDuration).toBe(12 * MILLIS_PER_MINUTE);
      expect(state.timer.current).toBe(42 * MILLIS_PER_MINUTE);
      expect(state.timer.elapsed).toBe(18 * MILLIS_PER_MINUTE);
    });

    /** a counting down group from 10:00 to 11:00 with two half hour events */
    async function initTimedGroup() {
      clearState(timeCore.now());
      const group = makeOntimeGroup({ id: 'group', entries: ['first', 'second'], timerType: TimerType.CountDown });
      const first = {
        ...mockEvent,
        id: 'first',
        timeStart: 10 * MILLIS_PER_HOUR,
        timeEnd: 10.5 * MILLIS_PER_HOUR,
        duration: 0.5 * MILLIS_PER_HOUR,
        parent: group.id,
      };
      const second = { ...first, id: 'second', timeStart: 10.5 * MILLIS_PER_HOUR, timeEnd: 11 * MILLIS_PER_HOUR };
      await initTestRundown(makeRundown({ entries: { [group.id]: group, first, second }, order: [group.id] }));
      return { ...rundownCache.get(), first, second };
    }

    test('a group timer counts the group from its start on the wall clock, whatever the event timer does', async () => {
      const { metadata, rundown, first, second } = await initTimedGroup();

      vi.setSystemTime('jan 1 10:00');
      load(first, rundown, metadata, timeCore.now());
      // armed, the group budget is the planned span of its events
      expect(getGroupTimerState()).toMatchObject({ current: MILLIS_PER_HOUR, elapsed: null });

      start(timeCore.now());
      vi.setSystemTime('jan 1 10:10');
      pause(timeCore.now());
      addTime(5 * MILLIS_PER_MINUTE, timeCore.now());
      vi.setSystemTime('jan 1 10:15');
      update(timeCore.now());
      expect(getState().timer.current).toBe(25 * MILLIS_PER_MINUTE);
      expect(getGroupTimerState()).toMatchObject({ current: 45 * MILLIS_PER_MINUTE, elapsed: 15 * MILLIS_PER_MINUTE });

      // the next event in the same group keeps the group start
      load(second, rundown, metadata, timeCore.now());
      start(timeCore.now());
      vi.setSystemTime('jan 1 11:05');
      update(timeCore.now());
      expect(getGroupTimerState()).toMatchObject({ current: -5 * MILLIS_PER_MINUTE });
    });

    test('roll into the middle of a group counts the group from its planned start', async () => {
      const { metadata, rundown } = await initTimedGroup();

      vi.setSystemTime('jan 1 10:40');
      roll(rundown, metadata, timeCore.now());

      expect(getState().eventNow?.id).toBe('second');
      expect(getGroupTimerState()).toMatchObject({ current: 20 * MILLIS_PER_MINUTE, elapsed: 40 * MILLIS_PER_MINUTE });
    });

    test('roll looping back into the same group counts the group again', async () => {
      const { metadata, rundown } = await initTimedGroup();

      vi.setSystemTime('jan 1 10:40');
      roll(rundown, metadata, timeCore.now());
      vi.setSystemTime('jan 1 11:00');
      update(timeCore.now());
      rollNext(rundown, metadata, timeCore.now());

      vi.setSystemTime('jan 2 10:05');
      update(timeCore.now());
      roll(rundown, metadata, timeCore.now());
      expect(getState().eventNow?.id).toBe('first');
      expect(getGroupTimerState()).toMatchObject({ elapsed: 5 * MILLIS_PER_MINUTE });
    });

    test('a group made around the running event counts from when the event started', async () => {
      clearState(timeCore.now());
      const solo = { ...mockEvent, id: 'solo', timeStart: 10 * MILLIS_PER_HOUR, timeEnd: 11 * MILLIS_PER_HOUR };
      const group = makeOntimeGroup({ id: 'group', entries: ['solo'], timerType: TimerType.CountDown });
      await initTestRundown(
        makeRundown({ entries: { group, solo: { ...solo, parent: group.id } }, order: [group.id] }),
      );
      const grouped = rundownCache.get();
      await initTestRundown(makeRundown({ entries: { solo }, order: ['solo'] }));
      const { rundown, metadata } = rundownCache.get();

      vi.setSystemTime('jan 1 10:00');
      load(solo, rundown, metadata, timeCore.now());
      start(timeCore.now());
      vi.setSystemTime('jan 1 10:10');
      updateAll(grouped.rundown, grouped.metadata);
      vi.setSystemTime('jan 1 10:15');
      update(timeCore.now());
      expect(getGroupTimerState()).toMatchObject({ elapsed: 15 * MILLIS_PER_MINUTE });
    });

    test('resume keeps the group start and the start day it was saved with', async () => {
      clearState(timeCore.now());
      const group = makeOntimeGroup({ id: 'group', entries: ['in-group'] });
      const event = {
        ...mockEvent,
        id: 'in-group',
        timeStart: 10 * MILLIS_PER_HOUR,
        timeEnd: 11 * MILLIS_PER_HOUR,
        duration: MILLIS_PER_HOUR,
        parent: group.id,
      };
      await initTestRundown(makeRundown({ entries: { [group.id]: group, [event.id]: event }, order: [group.id] }));
      const { metadata, rundown } = rundownCache.get();

      const groupStartedAt = new Date('jan 1 09:55').getTime() as Instant;
      const startedAt = new Date('jan 1 10:05').getTime() as Instant;
      vi.setSystemTime('jan 1 10:15');
      resume(
        {
          rundownId: rundown.id,
          playback: Playback.Play,
          selectedEventId: event.id,
          startedAt,
          pausedAt: null,
          pausedDuration: 0 as Duration,
          addedTime: 0 as Duration,
          startEpoch: groupStartedAt,
          startDayOffset: 1 as Day,
          offsetBaseline: null,
          groupStartedAt,
        },
        event,
        rundown,
        metadata,
        timeCore.now(),
      );

      const state = getState();
      expect(state.rundown.actualGroupStart).toBe(9 * MILLIS_PER_HOUR + 55 * MILLIS_PER_MINUTE);
      expect(state._groupStartedAt).toBe(groupStartedAt);
      // the saved start day is kept, not rebuilt from the start event
      expect(state._startDayOffset).toBe(1);
      expect(state.rundown.currentDay).toBe(1);
      expect(state.timer.current).toBe(50 * MILLIS_PER_MINUTE);
      expect(state.timer.elapsed).toBe(10 * MILLIS_PER_MINUTE);
    });

    test('the expected group and rundown end follow the time given to a loaded count to end event', async () => {
      clearState(timeCore.now());
      const group = makeOntimeGroup({ id: 'group', entries: ['count-to-end-end'] });
      const event = {
        ...mockEvent,
        id: 'count-to-end-end',
        timeStart: 10 * MILLIS_PER_HOUR,
        timeEnd: 10 * MILLIS_PER_HOUR + 30 * MILLIS_PER_MINUTE,
        duration: 30 * MILLIS_PER_MINUTE,
        countToEnd: true,
        parent: group.id,
      };
      await initTestRundown(makeRundown({ entries: { [group.id]: group, [event.id]: event }, order: [group.id] }));
      const { metadata, rundown } = rundownCache.get();

      vi.setSystemTime('jan 1 10:00');
      load(event, rundown, metadata, timeCore.now());
      start(timeCore.now());
      vi.setSystemTime('jan 1 10:10');
      update(timeCore.now());
      let state = getState();
      expect(state.offset.expectedGroupEnd).toBe(10 * MILLIS_PER_HOUR + 30 * MILLIS_PER_MINUTE);
      expect(state.offset.expectedRundownEnd).toBe(10 * MILLIS_PER_HOUR + 30 * MILLIS_PER_MINUTE);

      addTime(5 * MILLIS_PER_MINUTE, timeCore.now());
      state = getState();
      expect(state.timer.expectedFinish).toBe(10 * MILLIS_PER_HOUR + 35 * MILLIS_PER_MINUTE);
      expect(state.offset.expectedGroupEnd).toBe(10 * MILLIS_PER_HOUR + 35 * MILLIS_PER_MINUTE);
      expect(state.offset.expectedRundownEnd).toBe(10 * MILLIS_PER_HOUR + 35 * MILLIS_PER_MINUTE);

      pause(timeCore.now());
      vi.setSystemTime('jan 1 10:12');
      update(timeCore.now());
      state = getState();
      expect(state.timer.expectedFinish).toBe(10 * MILLIS_PER_HOUR + 37 * MILLIS_PER_MINUTE);
      expect(state.offset.expectedGroupEnd).toBe(10 * MILLIS_PER_HOUR + 37 * MILLIS_PER_MINUTE);
      expect(state.offset.expectedRundownEnd).toBe(10 * MILLIS_PER_HOUR + 37 * MILLIS_PER_MINUTE);
    });
  });

  describe('timer phases', () => {
    const at = (hours: number, minutes = 0) => hours * MILLIS_PER_HOUR + minutes * MILLIS_PER_MINUTE;
    const makePhasedRundown = async () => {
      const own = makeOntimeEvent({
        id: 'own',
        timeStart: at(9),
        timeEnd: at(10),
        duration: at(1),
        timeWarning: 15 * MILLIS_PER_MINUTE,
        timeDanger: null,
      });
      const outside = makeOntimeEvent({ id: 'outside', timeStart: at(11), timeEnd: at(12), duration: at(1) });
      await initTestRundown(makeRundown({ entries: { own, outside }, order: ['own', 'outside'] }));
      return rundownCache.get();
    };

    // time thresholds, the default is a share of the duration
    beforeEach(() =>
      setPhaseThresholds({
        warning: { unit: 'time', value: 2 * MILLIS_PER_MINUTE },
        danger: { unit: 'time', value: MILLIS_PER_MINUTE },
      }),
    );
    afterEach(() => setPhaseThresholds(defaultPhaseThresholds));

    test('resolves the loaded event thresholds from the event or the project', async () => {
      clearState(timeCore.now());
      const { rundown, metadata } = await makePhasedRundown();

      load(rundown.entries.own as PlayableEvent, rundown, metadata, timeCore.now());
      expect(getState().timer).toMatchObject({ timeWarning: 15 * MILLIS_PER_MINUTE, timeDanger: MILLIS_PER_MINUTE });

      load(rundown.entries.outside as PlayableEvent, rundown, metadata, timeCore.now());
      expect(getState().timer).toMatchObject({ timeWarning: 2 * MILLIS_PER_MINUTE, timeDanger: MILLIS_PER_MINUTE });

      clearState(timeCore.now());
      expect(getState().timer).toMatchObject({ timeWarning: null, timeDanger: null });
    });

    test('follows edits to the loaded event', async () => {
      clearState(timeCore.now());
      const { rundown, metadata } = await makePhasedRundown();
      load(rundown.entries.own as PlayableEvent, rundown, metadata, timeCore.now());

      const own = { ...rundown.entries.own, timeWarning: null } as OntimeEvent;
      updateAll({ ...rundown, entries: { ...rundown.entries, own } }, metadata);
      expect(getState().timer).toMatchObject({ timeWarning: 2 * MILLIS_PER_MINUTE, timeDanger: MILLIS_PER_MINUTE });
    });

    test('a running timer follows changes to the project thresholds', async () => {
      clearState(timeCore.now());
      const { rundown, metadata } = await makePhasedRundown();
      vi.setSystemTime('jan 1 11:00');
      load(rundown.entries.outside as PlayableEvent, rundown, metadata, timeCore.now());
      start(timeCore.now());
      vi.setSystemTime('jan 1 11:50');
      update(timeCore.now());
      expect(getState().timer.phase).toBe(TimerPhase.Default);

      setPhaseThresholds({
        warning: { unit: 'percent', value: 20 },
        danger: { unit: 'time', value: MILLIS_PER_MINUTE },
      });
      expect(getState().timer.phase).toBe(TimerPhase.Warning);
    });
  });

  describe('delays, see docs/agent-guides/domain-invariants.md#delays', () => {
    const at = (hours: number, minutes = 0) => hours * MILLIS_PER_HOUR + minutes * MILLIS_PER_MINUTE;
    const makeDelayedRundown = async () => {
      const a = makeOntimeEvent({ id: 'a', timeStart: at(9), timeEnd: at(10), duration: at(1) });
      const delay = makeOntimeDelay({ id: 'delay', duration: 10 * MILLIS_PER_MINUTE });
      const b = makeOntimeEvent({ id: 'b', timeStart: at(10), timeEnd: at(11), duration: at(1), linkStart: true });
      const c = makeOntimeEvent({ id: 'c', timeStart: at(11), timeEnd: at(12), duration: at(1), linkStart: true });
      await initTestRundown(
        makeRundown({
          entries: { a, delay, b, c },
          order: ['a', 'delay', 'b', 'c'],
          flatOrder: ['a', 'delay', 'b', 'c'],
        }),
      );
      return rundownCache.get();
    };

    test('a delay ahead moves the expected rundown end', async () => {
      clearState(timeCore.now());
      const { rundown, metadata } = await makeDelayedRundown();
      vi.setSystemTime('jan 1 09:00');
      load(rundown.entries.a as PlayableEvent, rundown, metadata, timeCore.now());
      start(timeCore.now());
      const state = getState();
      expect(state.offset.absolute).toBe(0);
      expect(state.offset.expectedRundownEnd).toBe(at(12, 10));
    });

    test('a delay the show has passed is not counted twice', async () => {
      clearState(timeCore.now());
      const { rundown, metadata } = await makeDelayedRundown();
      // B starts on its delayed time
      vi.setSystemTime('jan 1 10:10');
      load(rundown.entries.b as PlayableEvent, rundown, metadata, timeCore.now());
      start(timeCore.now());
      const state = getState();
      expect(state.offset.absolute).toBe(0);
      expect(state.offset.relative).toBe(0);
      expect(state.offset.expectedRundownEnd).toBe(at(12, 10));
    });

    test('starting on the planned time despite a delay is ahead of the delayed plan', async () => {
      clearState(timeCore.now());
      const { rundown, metadata } = await makeDelayedRundown();
      vi.setSystemTime('jan 1 10:00');
      load(rundown.entries.b as PlayableEvent, rundown, metadata, timeCore.now());
      start(timeCore.now());
      const state = getState();
      expect(state.offset.absolute).toBe(-10 * MILLIS_PER_MINUTE);
      expect(state.offset.expectedRundownEnd).toBe(at(12));
    });
  });

  test('runtime offset', async () => {
    const entries = {
      event1: { ...mockEvent, id: 'event1', timeStart: 0, timeEnd: 1000, duration: 1000, parent: null },
      event2: { ...mockEvent, id: 'event2', timeStart: 1000, timeEnd: 1500, duration: 500, parent: null },
    };
    const mockRundown = makeRundown({ entries, order: ['event1', 'event2'] });

    // force update
    await initTestRundown(mockRundown);

    const { metadata, rundown } = rundownCache.get();

    // 1. Load event
    vi.setSystemTime('jan 1 00:09');
    load(entries.event1, rundown, metadata, timeCore.now());
    let newState = getState();
    expect(newState.rundown.actualStart).toBeNull();
    expect(newState.rundown.plannedStart).toBe(0);
    expect(newState.rundown.plannedEnd).toBe(1500);
    expect(newState.groupNow).toBeNull();
    expect(newState.offset.absolute).toBe(0);

    // 2. Start event
    vi.setSystemTime('jan 1 00:10');
    start(timeCore.now());
    newState = getState();
    const firstStart = newState.clock;
    if (newState.offset.absolute === null) {
      throw new Error('Value cannot be null at this stage');
    }

    expect(newState.rundown.actualStart).toBe(newState.clock);
    expect(newState.offset.absolute).toBe(newState.clock - entries.event1.timeStart);
    expect(newState.offset.expectedRundownEnd).toBe(entries.event2.timeEnd + newState.offset.absolute);

    // 3. Next event
    vi.setSystemTime('jan 1 00:12');
    load(entries.event2, rundown, metadata, timeCore.now());
    start(timeCore.now());

    newState = getState();
    if (newState.rundown.actualStart === null || newState.offset.absolute === null) {
      throw new Error('Value cannot be null at this stage');
    }

    // there is a case where the calculation time overflows the millisecond which makes
    // tests fail
    const forgivingActualStart = Math.abs(newState.rundown.actualStart - firstStart);
    expect(forgivingActualStart).toBeLessThanOrEqual(1);
    // we are over-under, the difference between the schedule and the actual start
    const delayBefore = newState.clock - entries.event2.timeStart;
    expect(newState.offset.absolute).toBe(delayBefore);
    // finish is the difference between the runtime and the schedule
    expect(newState.offset.expectedRundownEnd).toBe(newState.offset.absolute + entries.event2.timeEnd);
    expect(newState.groupNow).toBeNull();

    // 4. Add time
    addTime(10, timeCore.now());
    newState = getState();
    if (newState.offset.absolute === null) {
      throw new Error('Value cannot be null at this stage');
    }

    expect(newState.offset.absolute).toBe(delayBefore + 10);
    expect(newState.offset.expectedRundownEnd).toBe(entries.event2.timeEnd + newState.offset.absolute);

    // 5. Stop event
    stop(timeCore.now());
    newState = getState();
    expect(newState.rundown.actualStart).toBeNull();
    expect(newState.offset.absolute).toBe(0);
    expect(newState.offset.expectedRundownEnd).toBeNull();
  });

  test('resume counts the current day from the saved start day', async () => {
    clearState(timeCore.now());
    const mockRundown = makeRundown({
      entries: {
        event1: { ...mockEvent, id: 'event1', timeStart: 0, timeEnd: 1000, duration: 1000, dayOffset: 0 as Day },
      },
      order: ['event1'],
    });

    const startEpoch = new Date('jan 1 00:01').getTime() as Instant;
    vi.setSystemTime('jan 3 23:59:59');

    await initTestRundown(mockRundown);

    const { rundown, metadata } = rundownCache.get();
    resume(
      {
        rundownId: rundown.id,
        playback: Playback.Play,
        selectedEventId: 'event1',
        startedAt: startEpoch,
        pausedAt: null,
        pausedDuration: 0 as Duration,
        addedTime: 0 as Duration,
        startEpoch,
        startDayOffset: 0 as Day,
        offsetBaseline: null,
        groupStartedAt: null,
      },
      mockRundown.entries.event1 as PlayableEvent,
      rundown,
      metadata,
      timeCore.now(),
    );

    const newState = getState();
    expect(newState.rundown.actualStart).toBe(60 * 1000);
    expect(newState.rundown.currentDay).toBe(2);

    // crossing midnight increments currentDay
    vi.setSystemTime('jan 4 00:00:01');
    update(timeCore.now());
    expect(getState().rundown.currentDay).toBe(3);
  });

  describe('resume and the timer end', () => {
    const event = {
      ...mockEvent,
      id: 'resumed',
      timeStart: 10 * MILLIS_PER_HOUR,
      timeEnd: 11 * MILLIS_PER_HOUR,
      duration: MILLIS_PER_HOUR,
    };

    /** resumes a timer started at 10:00 for an event planned 10:00 to 11:00 */
    async function resumeAt(time: string, playback: Playback, pausedAt: Maybe<Instant> = null) {
      clearState(timeCore.now());
      vi.setSystemTime(time);
      await initTestRundown(makeRundown({ entries: { [event.id]: event }, order: [event.id] }));
      const { rundown, metadata } = rundownCache.get();
      const startedAt = new Date('jan 1 10:00').getTime() as Instant;
      resume(
        {
          rundownId: rundown.id,
          playback,
          selectedEventId: event.id,
          startedAt,
          pausedAt,
          pausedDuration: 0 as Duration,
          addedTime: 0 as Duration,
          startEpoch: startedAt,
          startDayOffset: 0 as Day,
          offsetBaseline: null,
          groupStartedAt: null,
        },
        event,
        rundown,
        metadata,
        timeCore.now(),
      );
    }

    test('a timer resumed past its end does not finish again', async () => {
      await resumeAt('jan 1 11:10', Playback.Play);

      expect(update(timeCore.now()).hasTimerFinished).toBe(false);
    });

    test('a timer paused past its end does not finish again when started', async () => {
      await resumeAt('jan 1 11:20', Playback.Pause, new Date('jan 1 11:10').getTime() as Instant);

      start(timeCore.now());
      expect(update(timeCore.now()).hasTimerFinished).toBe(false);
      expect(getState().timer.current).toBe(-10 * MILLIS_PER_MINUTE);
    });

    test('a timer resumed before its end finishes once when its end comes', async () => {
      await resumeAt('jan 1 10:30', Playback.Play);
      expect(update(timeCore.now()).hasTimerFinished).toBe(false);

      vi.setSystemTime('jan 1 11:00');
      expect(update(timeCore.now()).hasTimerFinished).toBe(true);

      vi.setSystemTime('jan 1 11:01');
      expect(update(timeCore.now()).hasTimerFinished).toBe(false);
    });
  });

  describe('restore point', () => {
    test('resuming from a snapshot gives back the same timer', async () => {
      const event = { ...mockEvent, id: 'saved', timeStart: 10 * MILLIS_PER_HOUR, timeEnd: 11 * MILLIS_PER_HOUR };
      vi.setSystemTime('jan 1 10:00');
      await initTestRundown(makeRundown({ entries: { [event.id]: event }, order: [event.id] }));
      const { rundown, metadata } = rundownCache.get();
      load(event, rundown, metadata, timeCore.now());
      start(timeCore.now());
      vi.setSystemTime('jan 1 10:20');
      addTime(MILLIS_PER_MINUTE, timeCore.now());
      pause(timeCore.now());
      update(timeCore.now());
      const before = structuredClone(getState());
      const snapshot = snapshotPlayback(before, rundown.id);

      // a restart clears the state and resumes at the same instant
      clearState(timeCore.now());
      resume(snapshot, event, rundown, metadata, timeCore.now());
      update(timeCore.now());

      const after = getState();
      expect(snapshotPlayback(after, rundown.id)).toStrictEqual(snapshot);
      expect(after.timer).toStrictEqual(before.timer);
      expect(after.offset).toStrictEqual(before.offset);
      expect(after.rundown).toStrictEqual(before.rundown);
    });
  });

  describe('multi-day rundown', () => {
    const at = (date: string) => {
      vi.setSystemTime(date);
      return new Date(date).getTime() as Instant;
    };
    const event = (id: string, start: number, end: number) =>
      ({ ...mockEvent, id, timeStart: start, timeEnd: end, duration: end - start }) as PlayableEvent;

    // three days, each one from 09:00 to 10:00
    async function initThreeDays() {
      clearState(timeCore.now());
      const entries = {
        day0: event('day0', 9 * MILLIS_PER_HOUR, 10 * MILLIS_PER_HOUR),
        day1: event('day1', 9 * MILLIS_PER_HOUR, 10 * MILLIS_PER_HOUR),
        day2: event('day2', 9 * MILLIS_PER_HOUR, 10 * MILLIS_PER_HOUR),
      };
      await initTestRundown(makeRundown({ entries, order: ['day0', 'day1', 'day2'] }));
      return rundownCache.get();
    }

    test('starting from a later day measures the offset from that day', async () => {
      const { rundown, metadata } = await initThreeDays();

      load(rundown.entries.day2 as PlayableEvent, rundown, metadata, timeCore.now());
      start(at('jan 1 09:05'));

      const state = getState();
      expect(state.rundown.currentDay).toBe(2);
      expect(state.offset.absolute).toBe(5 * MILLIS_PER_MINUTE);
      // with no reset, the relative offset is the absolute one
      expect(state.offset.relative).toBe(state.offset.absolute);
    });

    test('a show running past midnight keeps its run', async () => {
      clearState(timeCore.now());
      const entries = {
        late: event(
          'late',
          23 * MILLIS_PER_HOUR + 30 * MILLIS_PER_MINUTE,
          23 * MILLIS_PER_HOUR + 45 * MILLIS_PER_MINUTE,
        ),
        afterMidnight: event('afterMidnight', 10 * MILLIS_PER_MINUTE, MILLIS_PER_HOUR),
      };
      await initTestRundown(makeRundown({ entries, order: ['late', 'afterMidnight'] }));
      const { rundown, metadata } = rundownCache.get();

      load(rundown.entries.late as PlayableEvent, rundown, metadata, timeCore.now());
      start(at('jan 1 23:35'));

      // the next event is planned for the day after, we reach it early
      at('jan 1 23:50');
      load(rundown.entries.afterMidnight as PlayableEvent, rundown, metadata, timeCore.now());
      start(at('jan 1 23:50'));

      const state = getState();
      expect(state.rundown.actualStart).toBe(23 * MILLIS_PER_HOUR + 35 * MILLIS_PER_MINUTE);
      expect(state.rundown.currentDay).toBe(0);
      expect(state.offset.absolute).toBe(-20 * MILLIS_PER_MINUTE);
      expect(state.offset.relative).toBe(state.offset.absolute);
    });

    test('resume keeps a run started from a later day and its offset reset', async () => {
      const { rundown, metadata } = await initThreeDays();
      const startEpoch = at('jan 1 09:05');
      at('jan 1 09:10');

      resume(
        {
          rundownId: rundown.id,
          playback: Playback.Play,
          selectedEventId: 'day2',
          startedAt: startEpoch,
          pausedAt: null,
          pausedDuration: 0 as Duration,
          addedTime: 0 as Duration,
          startEpoch,
          startDayOffset: 2 as Day,
          offsetBaseline: (5 * MILLIS_PER_MINUTE) as Duration,
          groupStartedAt: null,
        },
        rundown.entries.day2 as PlayableEvent,
        rundown,
        metadata,
        timeCore.now(),
      );

      const state = getState();
      expect(state.offset.absolute).toBe(5 * MILLIS_PER_MINUTE);
      expect(state.offset.relative).toBe(0);
    });

    test('a new rundown day is measured from the plan again', async () => {
      const { rundown, metadata } = await initThreeDays();
      load(rundown.entries.day0 as PlayableEvent, rundown, metadata, timeCore.now());
      start(at('jan 1 09:05'));
      expect(resetOffset()).toBe(true);

      load(rundown.entries.day1 as PlayableEvent, rundown, metadata, timeCore.now());
      start(at('jan 2 09:05'));
      const state = getState();
      expect(state.offset.relative).toBe(state.offset.absolute);
    });
  });

  describe('offset reset', () => {
    async function startLate() {
      clearState(timeCore.now());
      const group = makeOntimeGroup({ id: 'group', entries: ['first', 'last'] });
      const entries = {
        [group.id]: group,
        first: { ...mockEvent, id: 'first', timeStart: 0, timeEnd: 60_000, duration: 60_000, parent: group.id },
        last: { ...mockEvent, id: 'last', timeStart: 60_000, timeEnd: 120_000, duration: 60_000, parent: group.id },
      };
      await initTestRundown(makeRundown({ entries, order: [group.id] }));
      const { rundown, metadata } = rundownCache.get();
      load(rundown.entries.first as PlayableEvent, rundown, metadata, timeCore.now());
      // ten seconds behind the plan
      vi.setSystemTime('jan 1 00:00:10');
      start(timeCore.now());
    }

    test('measures the offset from the reset, the absolute offset and roll keep the plan', async () => {
      await startLate();
      expect(getState().offset.expectedRundownEnd).toBe(130_000);

      expect(resetOffset()).toBe(true);
      let state = getState();
      expect(state.offset.absolute).toBe(10_000);
      expect(state.offset.relative).toBe(0);
      expect(state.offset.expectedRundownEnd).toBe(130_000);

      // five more seconds lost after the reset
      vi.setSystemTime('jan 1 00:00:20');
      pause(timeCore.now());
      vi.setSystemTime('jan 1 00:00:25');
      update(timeCore.now());
      state = getState();
      expect(state.offset.absolute).toBe(15_000);
      expect(state.offset.relative).toBe(5_000);
      expect(state.offset.expectedRundownEnd).toBe(135_000);
    });

    test('a reset while waiting to roll keeps the offset roll follows', async () => {
      clearState(timeCore.now());
      const entries = {
        first: { ...mockEvent, id: 'first', timeStart: 0, timeEnd: 60_000, duration: 60_000 },
        later: { ...mockEvent, id: 'later', timeStart: 120_000, timeEnd: 180_000, duration: 60_000 },
      };
      await initTestRundown(makeRundown({ entries, order: ['first', 'later'] }));
      const { rundown, metadata } = rundownCache.get();
      load(rundown.entries.first as PlayableEvent, rundown, metadata, timeCore.now());
      vi.setSystemTime('jan 1 00:00:10');
      start(timeCore.now());
      roll(rundown, metadata, timeCore.now());
      // the first event ends ten seconds late, roll waits for the second one
      vi.setSystemTime('jan 1 00:01:10');
      update(timeCore.now());
      rollNext(rundown, metadata, timeCore.now());
      expect(getState().timer.secondaryTimer).toBe(60_000);

      // the roll countdown follows the absolute offset, which a reset keeps
      expect(resetOffset()).toBe(true);
      const state = getState();
      expect(state.offset.absolute).toBe(10_000);
      expect(state.offset.relative).toBe(0);

      // roll starts the next event on plan, which drops the reset
      vi.setSystemTime('jan 1 00:02:11');
      update(timeCore.now());
      roll(rundown, metadata, timeCore.now());
      update(timeCore.now());
      const started = getState();
      expect(started.eventNow?.id).toBe('later');
      expect(started.offset.absolute).toBe(0);
      expect(started.offset.relative).toBe(0);
    });

    test('back to plan measures from the published times again', async () => {
      await startLate();
      resetOffset();

      expect(clearOffsetReset()).toBe(true);
      expect(getState().offset.relative).toBe(10_000);
      expect(clearOffsetReset()).toBe(false);
    });

    test('a stop forgets the reset and the group start', async () => {
      await startLate();
      resetOffset();
      expect(getState().rundown.actualGroupStart).not.toBeNull();
      stop(timeCore.now());
      expect(getState().rundown.actualGroupStart).toBeNull();

      // a new start is measured from the plan, in a group which starts again
      vi.setSystemTime('jan 1 00:00:20');
      const { rundown, metadata } = rundownCache.get();
      load(rundown.entries.first as PlayableEvent, rundown, metadata, timeCore.now());
      const state = getState();
      expect(state.rundown.actualGroupStart).toBeNull();
      start(timeCore.now());
      expect(getState().offset.relative).toBe(getState().offset.absolute);
    });
  });
});

describe('roll mode', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime('jan 1 00:00');
    clearState(timeCore.now());
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('overnight event sets correct currentDay', () => {
    test('roll into overnight event after midnight sets currentDay correctly', async () => {
      // Event spans 23:30 to 00:30 (overnight)
      const mockRundown = makeRundown({
        entries: {
          1: {
            ...mockEvent,
            id: '1',
            timeStart: 23 * 60 * 60 * 1000 + 30 * 60 * 1000, // 23:30
            timeEnd: 30 * 60 * 1000, // 00:30
            duration: 60 * 60 * 1000, // 1 hour
            dayOffset: 0 as Day,
          },
        },
        order: ['1'],
      });

      await initTestRundown(mockRundown);

      // Clock is at 00:10 (morning part of overnight event)
      vi.setSystemTime('jan 1 00:10');
      const { rundown, metadata } = rundownCache.get();
      const result = roll(rundown, metadata, timeCore.now());

      expect(result.eventId).toBe('1');
      expect(result.didStart).toBe(true);

      const state = getState();
      // currentDay should be 1 because we're in the "next day" part of the overnight event
      expect(state.rundown.currentDay).toBe(1);
    });

    test('roll into overnight event before midnight sets currentDay correctly', async () => {
      // Event spans 23:30 to 00:30 (overnight)
      const mockRundown = makeRundown({
        entries: {
          1: {
            ...mockEvent,
            id: '1',
            timeStart: 23 * 60 * 60 * 1000 + 30 * 60 * 1000, // 23:30
            timeEnd: 30 * 60 * 1000, // 00:30
            duration: 60 * 60 * 1000, // 1 hour
            dayOffset: 0 as Day,
          },
        },
        order: ['1'],
      });

      await initTestRundown(mockRundown);

      // Clock is at 23:40 (evening part of overnight event)
      vi.setSystemTime('jan 1 23:40');
      const { rundown, metadata } = rundownCache.get();
      const result = roll(rundown, metadata, timeCore.now());

      expect(result.eventId).toBe('1');
      expect(result.didStart).toBe(true);

      const state = getState();
      // currentDay should be 0 because we're still on the same day as the event start
      expect(state.rundown.currentDay).toBe(0);
    });

    test('currentDay increments when crossing midnight during roll', async () => {
      const mockRundown = makeRundown({
        entries: {
          1: {
            ...mockEvent,
            id: '1',
            timeStart: 23 * 60 * 60 * 1000 + 30 * 60 * 1000, // 23:30
            timeEnd: 30 * 60 * 1000, // 00:30
            duration: 60 * 60 * 1000, // 1 hour
            dayOffset: 0 as Day,
          },
        },
        order: ['1'],
      });

      await initTestRundown(mockRundown);

      // Start at 23:40
      vi.setSystemTime('jan 1 23:40');
      const { rundown, metadata } = rundownCache.get();
      roll(rundown, metadata, timeCore.now());

      expect(getState().rundown.currentDay).toBe(0);

      // Cross midnight
      vi.setSystemTime('jan 2 00:10');
      update(timeCore.now());

      expect(getState().rundown.currentDay).toBe(1);
    });

    test('pending roll crossing midnight keeps currentDay null', async () => {
      // Event starts at 01:00 (future event, will be pending)
      const mockRundown = makeRundown({
        entries: {
          1: {
            ...mockEvent,
            id: '1',
            timeStart: 1 * MILLIS_PER_HOUR, // 01:00
            timeEnd: 2 * MILLIS_PER_HOUR, // 02:00
            duration: 1 * MILLIS_PER_HOUR, // 1 hour
            dayOffset: 0 as Day,
          },
        },
        order: ['1'],
      });

      await initTestRundown(mockRundown);

      // Clock is at 23:50 (before midnight, event is pending for tomorrow 01:00)
      vi.setSystemTime('jan 1 23:50');
      const { rundown, metadata } = rundownCache.get();
      const result = roll(rundown, metadata, timeCore.now());

      expect(result.eventId).toBe('1');
      expect(result.didStart).toBe(false);

      const stateBeforeMidnight = getState();
      expect(stateBeforeMidnight.timer.secondaryTimer).not.toBeNull();
      // currentDay is null when pending (rundown hasn't started)
      expect(stateBeforeMidnight.rundown.currentDay).toBeNull();

      // Cross midnight while still pending
      vi.setSystemTime('jan 2 00:10');
      update(timeCore.now());

      const stateAfterMidnight = getState();
      // currentDay stays null while pending (rundown hasn't started yet)
      expect(stateAfterMidnight.rundown.currentDay).toBeNull();
      // should still be pending (event starts at 01:00)
      expect(stateAfterMidnight.timer.secondaryTimer).not.toBeNull();
    });

    test('waiting between events crossing midnight increments currentDay', async () => {
      // Event 1: 23:00-23:30, Event 2: 00:30-01:00 (gap over midnight)
      const mockRundown = makeRundown({
        entries: {
          1: {
            ...mockEvent,
            id: '1',
            timeStart: 23 * MILLIS_PER_HOUR, // 23:00
            timeEnd: 23 * MILLIS_PER_HOUR + 30 * MILLIS_PER_MINUTE, // 23:30
            duration: 30 * MILLIS_PER_MINUTE,
            dayOffset: 0 as Day,
          },
          2: {
            ...mockEvent,
            id: '2',
            timeStart: 30 * MILLIS_PER_MINUTE, // 00:30
            timeEnd: 1 * MILLIS_PER_HOUR, // 01:00
            duration: 30 * MILLIS_PER_MINUTE,
            dayOffset: 0 as Day,
          },
        },
        order: ['1', '2'],
      });

      await initTestRundown(mockRundown);

      const { rundown, metadata } = rundownCache.get();

      // Start event 1 at 23:05
      vi.setSystemTime('jan 1 23:05');
      let result = roll(rundown, metadata, timeCore.now());
      expect(result.eventId).toBe('1');
      expect(result.didStart).toBe(true);
      expect(getState().rundown.currentDay).toBe(0);

      // Simulate event 1 finishing and loading event 2 (what runtime service does)
      // Load event 2 and call roll to put it in pending state
      vi.setSystemTime('jan 1 23:35');
      load(rundown.entries['2'] as PlayableEvent, rundown, metadata, timeCore.now());
      result = roll(rundown, metadata, timeCore.now());
      expect(result.eventId).toBe('2');
      expect(result.didStart).toBe(false); // pending for 00:30
      expect(getState().timer.secondaryTimer).not.toBeNull();
      expect(getState().rundown.currentDay).toBe(0);

      // Cross midnight while waiting for event 2
      vi.setSystemTime('jan 2 00:10');
      update(timeCore.now());

      // currentDay should increment even while waiting between events
      expect(getState().rundown.currentDay).toBe(1);
      expect(getState().timer.secondaryTimer).not.toBeNull(); // still waiting
    });

    test('pending roll sets currentDay to 0 when event starts (rundown starts fresh)', async () => {
      // Event starts at 01:00
      const mockRundown = makeRundown({
        entries: {
          1: {
            ...mockEvent,
            id: '1',
            timeStart: 1 * MILLIS_PER_HOUR, // 01:00
            timeEnd: 2 * MILLIS_PER_HOUR, // 02:00
            duration: 1 * MILLIS_PER_HOUR, // 1 hour
            dayOffset: 0 as Day,
          },
        },
        order: ['1'],
      });

      await initTestRundown(mockRundown);

      // Start pending at 23:50
      vi.setSystemTime('jan 1 23:50');
      const { rundown, metadata } = rundownCache.get();
      roll(rundown, metadata, timeCore.now());

      // Cross midnight
      vi.setSystemTime('jan 2 00:10');
      update(timeCore.now());

      // Now the event starts at 01:05 - call roll again to simulate runtime service
      vi.setSystemTime('jan 2 01:05');
      const result = roll(rundown, metadata, timeCore.now());

      expect(result.didStart).toBe(true);

      const state = getState();
      // currentDay is 0 because the rundown just started (this is day 0)
      // the pending time before midnight doesn't count as rundown time
      expect(state.rundown.currentDay).toBe(0);
    });

    test('pending roll crossing midnight updates secondaryTimer correctly', async () => {
      // Event starts at 01:00
      const mockRundown = makeRundown({
        entries: {
          1: {
            ...mockEvent,
            id: '1',
            timeStart: 1 * MILLIS_PER_HOUR, // 01:00
            timeEnd: 2 * MILLIS_PER_HOUR, // 02:00
            duration: 1 * MILLIS_PER_HOUR, // 1 hour
            dayOffset: 0 as Day,
          },
        },
        order: ['1'],
      });

      await initTestRundown(mockRundown);

      // Clock is at 23:50
      vi.setSystemTime('jan 1 23:50');
      const { rundown, metadata } = rundownCache.get();
      roll(rundown, metadata, timeCore.now());

      const stateBeforeMidnight = getState();
      // secondaryTimer should be time until 01:00 (1h 10min = 70 min)
      expect(stateBeforeMidnight.timer.secondaryTimer).toBe(70 * MILLIS_PER_MINUTE);

      // Cross midnight to 00:10
      vi.setSystemTime('jan 2 00:10');
      update(timeCore.now());

      const stateAfterMidnight = getState();
      // secondaryTimer should now be 50 minutes until 01:00
      expect(stateAfterMidnight.timer.secondaryTimer).toBe(50 * MILLIS_PER_MINUTE);
    });

    test('rolling into overnight event after midnight has correct offset and expected times', async () => {
      // Simulates a rundown with:
      // - A group starting at 13:00, containing an overnight event
      // - Overnight event: 23:50 to 01:50 (2 hours)
      // Roll into the event at 00:21 (31 minutes into the event)
      const groupId = 'group-1';
      const eventId = 'event-1';
      const eventStart = 23 * MILLIS_PER_HOUR + 50 * MILLIS_PER_MINUTE; // 23:50
      const eventEnd = 1 * MILLIS_PER_HOUR + 50 * MILLIS_PER_MINUTE; // 01:50
      const eventDuration = 2 * MILLIS_PER_HOUR; // 2 hours
      const groupStart = 13 * MILLIS_PER_HOUR; // 13:00
      const groupDuration = 12 * MILLIS_PER_HOUR + 50 * MILLIS_PER_MINUTE; // 12h 50m (ends at 01:50)

      const mockRundown = makeRundown({
        entries: {
          [groupId]: {
            id: groupId,
            type: SupportedEntry.Group,
            title: 'Test Group',
            timeStart: groupStart,
            timeEnd: eventEnd,
            duration: groupDuration,
            entries: [eventId],
            colour: '',
            note: '',
            custom: {},
            revision: 0,
            isFirstLinked: false,
            targetDuration: null,
            timerType: TimerType.None,
          },
          [eventId]: {
            ...mockEvent,
            id: eventId,
            timeStart: eventStart,
            timeEnd: eventEnd,
            duration: eventDuration,
            dayOffset: 0 as Day,
            parent: groupId,
          },
        },
        order: [groupId],
      });

      await initTestRundown(mockRundown);

      const { rundown, metadata } = rundownCache.get();

      // Roll into the event AFTER midnight at 00:21 (31 minutes into the 2-hour event)
      const rollTime = 21 * MILLIS_PER_MINUTE; // 00:21
      vi.setSystemTime('jan 2 00:21');
      const result = roll(rundown, metadata, timeCore.now());

      expect(result.eventId).toBe(eventId);
      expect(result.didStart).toBe(true);

      // Call update to recalculate all state (like runtime service does)
      update(timeCore.now());

      const state = getState();

      // currentDay should be 1 (we're on the next day after midnight)
      expect(state.rundown.currentDay).toBe(1);

      // offset.absolute should be 0 (event started on time, backdated to planned start)
      expect(state.offset.absolute).toBe(0);

      // Timer should show correct remaining time
      // Event started at 23:50, duration is 2 hours, clock is 00:21
      // Time elapsed = 31 minutes, time remaining = 2h - 31m = 1h 29m = 89 minutes
      const expectedRemaining = eventDuration - (rollTime + (24 * MILLIS_PER_HOUR - eventStart));
      expect(state.timer.current).toBe(expectedRemaining);

      // expectedFinish should be 01:50 (event end time)
      expect(state.timer.expectedFinish).toBe(eventEnd);

      // expectedRundownEnd should be 01:50 (same as event end, only one event)
      expect(state.offset.expectedRundownEnd).toBe(eventEnd);

      // expectedGroupEnd should be 01:50 (group ends when the event ends)
      expect(state.offset.expectedGroupEnd).toBe(eventEnd);

      // Verify timer started at correct backdated time
      expect(state.timer.startedAt).toBe(eventStart);

      // Verify actualStart is backdated to planned start
      expect(state.rundown.actualStart).toBe(eventStart);
      // the group started at the planned start, on the day before
      expect(state._groupStartedAt).toBe(new Date('jan 1 23:50').getTime());
      expect(state.rundown.actualGroupStart).toBe(eventStart);
    });

    test('rolling into an event across a DST change keeps its planned times', async () => {
      // Europe/Copenhagen springs forward at 02:00 on 2026-03-29, the 01:30 to 04:00 event runs 1.5 real hours
      const event = {
        ...mockEvent,
        id: 'dst',
        timeStart: MILLIS_PER_HOUR + 30 * MILLIS_PER_MINUTE,
        timeEnd: 4 * MILLIS_PER_HOUR,
        duration: 2 * MILLIS_PER_HOUR + 30 * MILLIS_PER_MINUTE,
      };
      await initTestRundown(makeRundown({ entries: { [event.id]: event }, order: [event.id] }));
      const { rundown, metadata } = rundownCache.get();

      vi.setSystemTime(new Date(2026, 2, 29, 3, 30));
      roll(rundown, metadata, timeCore.now());
      update(timeCore.now());

      const state = getState();
      expect(state.timer.startedAt).toBe(event.timeStart);
      expect(state.rundown.actualStart).toBe(event.timeStart);
      expect(state.timer.current).toBe(30 * MILLIS_PER_MINUTE);
      expect(state.timer.expectedFinish).toBe(event.timeEnd);
      expect(state.offset.absolute).toBe(0);
    });

    test('rundown loops back after finishing and resets currentDay when first event starts again', async () => {
      // Rundown: 09:00-23:00, then overnight event 23:00-01:00
      const mockRundown = makeRundown({
        entries: {
          1: {
            ...mockEvent,
            id: '1',
            timeStart: 9 * MILLIS_PER_HOUR, // 09:00
            timeEnd: 23 * MILLIS_PER_HOUR, // 23:00
            duration: 14 * MILLIS_PER_HOUR, // 14 hours
            dayOffset: 0 as Day,
          },
          2: {
            ...mockEvent,
            id: '2',
            timeStart: 23 * MILLIS_PER_HOUR, // 23:00
            timeEnd: 1 * MILLIS_PER_HOUR, // 01:00 (next day)
            duration: 2 * MILLIS_PER_HOUR, // 2 hours
            dayOffset: 0 as Day,
          },
        },
        order: ['1', '2'],
      });

      await initTestRundown(mockRundown);

      const { rundown, metadata } = rundownCache.get();

      // Day 1: Start at 09:05 - first event is playing
      vi.setSystemTime('jan 1 09:05');
      let result = roll(rundown, metadata, timeCore.now());
      expect(result.eventId).toBe('1');
      expect(result.didStart).toBe(true);
      expect(getState().rundown.currentDay).toBe(0);

      // Day 1: Move to 23:05 - second event (overnight) is playing
      vi.setSystemTime('jan 1 23:05');
      result = roll(rundown, metadata, timeCore.now());
      expect(result.eventId).toBe('2');
      expect(result.didStart).toBe(true);

      // Cross midnight
      vi.setSystemTime('jan 2 00:30');
      update(timeCore.now());
      expect(getState().rundown.currentDay).toBe(1);

      // Day 2: 01:05 - rundown finishes, loops back to first event (pending for 09:00)
      vi.setSystemTime('jan 2 01:05');
      result = roll(rundown, metadata, timeCore.now());
      // First event is pending (09:00 is in the future)
      expect(result.eventId).toBe('1');
      expect(result.didStart).toBe(false);
      // currentDay is null while pending (rundown hasn't "restarted" yet)
      expect(getState().rundown.currentDay).toBeNull();

      // Day 2: 09:05 - first event starts again (fresh rundown cycle)
      vi.setSystemTime('jan 2 09:05');
      result = roll(rundown, metadata, timeCore.now());
      expect(result.eventId).toBe('1');
      expect(result.didStart).toBe(true);
      // currentDay resets to 0 for the new cycle
      expect(getState().rundown.currentDay).toBe(0);
    });
  });

  describe('normal roll', () => {
    beforeEach(async () => {
      vi.useFakeTimers();
      const mockRundown = makeRundown({
        entries: {
          1: { ...mockEvent, id: '1', timeStart: 1000, duration: 1000, timeEnd: 2000 },
          2: { ...mockEvent, id: '2', timeStart: 2000, duration: 1000, timeEnd: 3000 },
          3: { ...mockEvent, id: '3', timeStart: 3000, duration: 1000, timeEnd: 4000 },
        },
        order: ['1', '2', '3'],
      });
      await initTestRundown(mockRundown);
    });

    test('pending event', () => {
      const { rundown, metadata } = rundownCache.get();
      const { eventId, didStart } = roll(rundown, metadata, timeCore.now());
      const state = getState();

      expect(eventId).toBe('1');
      expect(didStart).toBe(false);
      expect(state.timer.phase).toBe(TimerPhase.Pending);
      expect(state.timer.secondaryTimer).toBe(1000);
    });

    test('roll events', () => {
      vi.setSystemTime('jan 1 00:00:01');
      const { rundown, metadata } = rundownCache.get();
      let result = roll(rundown, metadata, timeCore.now());
      expect(result).toStrictEqual({ eventId: '1', didLoad: true, didStart: true });

      vi.setSystemTime('jan 1 00:00:02');
      result = roll(rundown, metadata, timeCore.now());
      expect(result).toStrictEqual({ eventId: '2', didLoad: true, didStart: true });

      vi.setSystemTime('jan 1 00:00:03:500');
      result = roll(rundown, metadata, timeCore.now());
      expect(result).toStrictEqual({ eventId: '3', didLoad: true, didStart: true });
    });
  });

  describe('roll takeover', () => {
    beforeEach(async () => {
      const rundown = makeRundown({
        entries: {
          1: { ...mockEvent, id: '1', timeStart: 1000, duration: 1000, timeEnd: 2000 },
          2: { ...mockEvent, id: '2', timeStart: 2000, duration: 1000, timeEnd: 3000 },
          3: { ...mockEvent, id: '3', timeStart: 3000, duration: 1000, timeEnd: 4000 },
        },
        order: ['1', '2', '3'],
      });

      // force update
      vi.useFakeTimers();
      await initTestRundown(rundown);
    });

    test('from load', () => {
      const { rundown, metadata } = rundownCache.get();
      load(rundown.entries[3] as PlayableEvent, rundown, metadata, timeCore.now());
      const result = roll(rundown, metadata, timeCore.now());
      expect(result).toStrictEqual({ eventId: '3', didLoad: false, didStart: false });
      const state = getState();
      expect(state.timer.phase).toBe(TimerPhase.Pending);
      expect(state.timer.secondaryTimer).toBe(3000);
    });

    test('from play', () => {
      const { rundown, metadata } = rundownCache.get();
      load(rundown.entries[1] as PlayableEvent, rundown, metadata, timeCore.now());
      start(timeCore.now());
      const result = roll(rundown, metadata, timeCore.now());
      expect(result).toStrictEqual({ eventId: '1', didLoad: false, didStart: false });
      expect(getState().offset.absolute).toBe(-1000);
    });
  });

  describe('roll continue with offset', () => {
    test('no gaps', async () => {
      const mockRundown = makeRundown({
        entries: {
          1: { ...mockEvent, id: '1', timeStart: 1000, duration: 1000, timeEnd: 2000 },
          2: { ...mockEvent, id: '2', timeStart: 2000, duration: 1000, timeEnd: 3000 },
          3: { ...mockEvent, id: '3', timeStart: 3000, duration: 1000, timeEnd: 4000 },
        },
        order: ['1', '2', '3'],
      });

      // force update
      vi.useFakeTimers();
      await initTestRundown(mockRundown);
      const { rundown, metadata } = rundownCache.get();

      load(rundown.entries[1] as PlayableEvent, rundown, metadata, timeCore.now());
      start(timeCore.now());
      // the current offset after manual play
      const currentOffset = getState().offset.absolute;
      let result = roll(rundown, metadata, timeCore.now(), getState().offset);
      expect(result).toStrictEqual({ eventId: '1', didLoad: false, didStart: false });
      // the current offset should be maintain by roll mode when taking over from play
      expect(getState().offset.absolute).toBe(currentOffset);

      vi.setSystemTime('jan 1 00:00:01');
      result = roll(rundown, metadata, timeCore.now(), getState().offset);
      expect(result).toStrictEqual({ eventId: '2', didLoad: true, didStart: true });
      expect(getState().offset.absolute).toBe(-1000);

      vi.setSystemTime('jan 1 00:00:02');
      result = roll(rundown, metadata, timeCore.now(), getState().offset);
      expect(result).toStrictEqual({ eventId: '3', didLoad: true, didStart: true });
      expect(getState().offset.absolute).toBe(-1000);

      vi.useRealTimers();
    });
  });
});

describe('loadGroupFlagAndEnd()', () => {
  test('from no-group to a group will clear groupNow', () => {
    const rundown = makeRundown({
      entries: {
        0: makeOntimeEvent({ id: '0', parent: null }),
        1: makeOntimeGroup({ id: '1', entries: ['11'] }),
        11: makeOntimeEvent({ id: '11', parent: '1' }),
        2: makeOntimeGroup({ id: '2', entries: [] }),
        3: makeOntimeEvent({ id: '3', parent: null }),
      },
      order: ['0', '1', '2', '3'],
    });

    const state = {
      groupNow: null,
      eventNow: rundown.entries[11],
      rundown: { actualGroupStart: null },
    } as RuntimeState;

    const metadata = {
      playableEventOrder: ['0', '11', '3'],
      timedEventOrder: ['0', '11', '3'],
      flags: ['1'],
    } as RundownMetadata;

    loadGroupFlagAndEnd(rundown, metadata, state);

    expect(state).toMatchObject({
      groupNow: rundown.entries[1],
      eventNow: rundown.entries[11],
    });
  });

  test('from a group to a different group will clear groupNow', () => {
    const rundown = makeRundown({
      entries: {
        0: makeOntimeEvent({ id: '0', parent: null }),
        1: makeOntimeGroup({ id: '1', entries: ['11'] }),
        11: makeOntimeEvent({ id: '11', parent: '1' }),
        2: makeOntimeGroup({ id: '2', entries: ['22'] }),
        22: makeOntimeEvent({ id: '22', parent: '2' }),
      },
      order: ['0', '1', '2'],
    });

    const state = {
      groupNow: rundown.entries[1],
      eventNow: rundown.entries[22],
      rundown: { actualGroupStart: null },
    } as RuntimeState;

    const metadata = {
      playableEventOrder: ['0', '11', '22'],
      timedEventOrder: ['0', '11', '22'],
      flags: ['1'],
    } as RundownMetadata;

    loadGroupFlagAndEnd(rundown, metadata, state);

    expect(state).toMatchObject({
      groupNow: rundown.entries[2],
      eventNow: rundown.entries[22],
    });
  });

  test('from group to a no-group will clear groupNow', () => {
    const rundown = makeRundown({
      entries: {
        0: makeOntimeEvent({ id: '0', parent: null }),
        1: makeOntimeGroup({ id: '1', entries: ['11'] }),
        11: makeOntimeEvent({ id: '11', parent: '1' }),
        2: makeOntimeGroup({ id: '2', entries: ['22'] }),
        22: makeOntimeEvent({ id: '22', parent: '2' }),
      },
      order: ['0', '1', '2'],
    });

    const state = {
      groupNow: rundown.entries[1],
      eventNow: rundown.entries[0],
      rundown: { actualGroupStart: null },
    } as RuntimeState;

    const metadata = {
      playableEventOrder: ['0', '11', '22'],
      timedEventOrder: ['0', '11', '22'],
      flags: ['1'],
    } as RundownMetadata;

    loadGroupFlagAndEnd(rundown, metadata, state);

    expect(state).toMatchObject({
      groupNow: null,
      eventNow: rundown.entries[0],
    });
  });

  test('from no-group to no-group will keep startedAt', () => {
    const rundown = makeRundown({
      entries: {
        0: makeOntimeEvent({ id: '0', parent: null }),
        1: makeOntimeEvent({ id: '1', parent: null }),
      },
      order: ['0', '1'],
    });

    const state = {
      groupNow: null,
      eventNow: rundown.entries[0],
      rundown: { actualGroupStart: null },
    } as RuntimeState;

    const metadata = { playableEventOrder: ['0', '1'], timedEventOrder: ['0', '1'], flags: ['1'] } as RundownMetadata;

    loadGroupFlagAndEnd(rundown, metadata, state);

    expect(state).toMatchObject({
      groupNow: null,
      eventNow: rundown.entries[0],
    });
  });

  test('countToEnd entries decouple the link chain for subsequent events', () => {
    // Event 0 (loaded): no countToEnd, linkStart=true
    // Event 1: countToEnd=true           → breaks the link chain
    // Event 2: linkStart=true           → unlinked (chain broken by event 1)
    // Event 3: flag event               → also unlinked
    const rundown = makeRundown({
      entries: {
        group: makeOntimeGroup({ id: 'group', entries: ['0', '1', '2'] }),
        0: makeOntimeEvent({
          id: '0',
          parent: 'group',
          timeStart: 0,
          duration: 3600000,
          countToEnd: false,
          linkStart: true,
          gap: 0,
        } as any),
        1: makeOntimeEvent({
          id: '1',
          parent: 'group',
          timeStart: 3600000,
          duration: 3600000,
          countToEnd: true,
          linkStart: true,
          gap: 0,
        } as any),
        2: makeOntimeEvent({
          id: '2',
          parent: 'group',
          timeStart: 7200000,
          duration: 3600000,
          linkStart: true,
          gap: 0,
        } as any),
        3: makeOntimeEvent({
          id: '3',
          parent: null,
          timeStart: 10800000,
          duration: 3600000,
          linkStart: true,
          gap: 0,
        } as any),
      },
      order: ['group', '0', '1', '2', '3'],
    });

    const state = {
      groupNow: null,
      eventNow: rundown.entries[0],
      rundown: { actualGroupStart: null },
    } as RuntimeState;

    const metadata = {
      playableEventOrder: ['0', '1', '2', '3'],
      timedEventOrder: ['0', '1', '2', '3'],
      flags: ['3'],
    } as RundownMetadata;

    loadGroupFlagAndEnd(rundown, metadata, state);

    // _group is the last event in the group (event 2)
    // isLinkedToLoaded is false because event 1 (between loaded and group end) has countToEnd=true
    // accumulatedGap includes event 1's duration carried forward to event 2
    // (the countToEnd duration is applied to the next event, not the countToEnd event itself)
    expect(state._group).toMatchObject({
      event: rundown.entries[2],
      isLinkedToLoaded: false,
      accumulatedGap: 3600000,
    });

    // _flag (event 3): isLinkedToLoaded is false because chain was broken by event 1
    // accumulatedGap is still 3600000 because event 2 is not countToEnd,
    // so previousWasCountToEnd is null and no further duration is carried forward
    expect(state._flag).toMatchObject({
      event: rundown.entries[3],
      isLinkedToLoaded: false,
      accumulatedGap: 3600000,
    });

    // _end (event 3): also unlinked because the chain was broken at event 1
    expect(state._end).toMatchObject({
      event: rundown.entries[3],
      isLinkedToLoaded: false,
    });
  });

  test('countToEnd in the middle of the chain breaks links for downstream events', () => {
    // Event 0 (loaded): no countToEnd, linkStart=true
    // Event 1: linkStart=true           → linked to loaded
    // Event 2: countToEnd=true          → breaks the chain (also last in group)
    // Event 3: linkStart=true           → unlinked (chain broken by event 2)
    const rundown = makeRundown({
      entries: {
        group: makeOntimeGroup({ id: 'group', entries: ['0', '1', '2'] }),
        0: makeOntimeEvent({
          id: '0',
          parent: 'group',
          timeStart: 0,
          duration: 3600000,
          countToEnd: false,
          linkStart: true,
          gap: 0,
        } as any),
        1: makeOntimeEvent({
          id: '1',
          parent: 'group',
          timeStart: 3600000,
          duration: 3600000,
          linkStart: true,
          gap: 0,
        } as any),
        2: makeOntimeEvent({
          id: '2',
          parent: 'group',
          timeStart: 7200000,
          duration: 3600000,
          countToEnd: true,
          linkStart: true,
          gap: 0,
        } as any),
        3: makeOntimeEvent({
          id: '3',
          parent: null,
          timeStart: 10800000,
          duration: 3600000,
          linkStart: true,
          gap: 0,
        } as any),
      },
      order: ['group', '0', '1', '2', '3'],
    });

    const state = {
      groupNow: null,
      eventNow: rundown.entries[0],
      rundown: { actualGroupStart: null },
    } as RuntimeState;

    const metadata = {
      playableEventOrder: ['0', '1', '2', '3'],
      timedEventOrder: ['0', '1', '2', '3'],
      flags: ['3'],
    } as RundownMetadata;

    loadGroupFlagAndEnd(rundown, metadata, state);

    // _group is the last event in the group (event 2)
    // isLinkedToLoaded is true because no preceding event had countToEnd
    // accumulatedGap is 0 because no preceding event was countToEnd
    // (the countToEnd duration is carried forward to the next event, not added to the countToEnd event itself)
    expect(state._group).toMatchObject({
      event: rundown.entries[2],
      isLinkedToLoaded: true,
      accumulatedGap: 0,
    });

    // _flag (event 3): isLinkedToLoaded is false because chain was broken by count-to-end event 2
    // accumulatedGap includes event 2's duration carried forward
    expect(state._flag).toMatchObject({
      event: rundown.entries[3],
      isLinkedToLoaded: false,
      accumulatedGap: 3600000,
    });

    // _end (event 3): unlinked because event 2 has countToEnd=true
    expect(state._end).toMatchObject({
      event: rundown.entries[3],
      isLinkedToLoaded: false,
    });
  });

  test('finds the next flag when skipped events precede the loaded event', () => {
    // skipped events are part of the timed order but not the playable order
    rundownCache.init(
      makeRundown({
        entries: {
          skipped: makeOntimeEvent({ id: 'skipped', skip: true, timeStart: 0, timeEnd: 10, duration: 10 }),
          group: makeOntimeGroup({ id: 'group', entries: ['loaded', 'flagged'] }),
          loaded: makeOntimeEvent({ id: 'loaded', timeStart: 10, timeEnd: 20, duration: 10 }),
          flagged: makeOntimeEvent({ id: 'flagged', flag: true, timeStart: 30, timeEnd: 40, duration: 10 }),
          last: makeOntimeEvent({ id: 'last', timeStart: 40, timeEnd: 50, duration: 10 }),
        },
        order: ['skipped', 'group', 'last'],
      }),
      [],
    );
    const { metadata, rundown } = rundownCache.get();

    load(rundown.entries.loaded as PlayableEvent, rundown, metadata, timeCore.now());

    const state = getState();
    expect(state.eventNow?.id).toBe('loaded');
    expect(state.groupNow?.id).toBe('group');
    expect(state.eventFlag?.id).toBe('flagged');
    // the gap between loaded and flagged is accumulated downstream of the loaded event
    expect(state._group).toMatchObject({ event: { id: 'flagged' }, accumulatedGap: 10 });
    expect(state._end).toMatchObject({ event: { id: 'last' }, accumulatedGap: 10 });
  });
});

describe('loadGroupFlagAndEnd() gap and link to loaded', () => {
  function event(id: string, patch: Partial<OntimeEvent> = {}): OntimeEvent {
    return makeOntimeEvent({
      id,
      parent: null,
      timeStart: 0,
      duration: 10,
      dayOffset: 0 as Day,
      gap: 0,
      linkStart: false,
      countToEnd: false,
      ...patch,
    });
  }

  /**
   * Reads the gap and link state of each event after the loaded one by flagging it
   */
  function linkState(
    rundown: Rundown,
    loadedId: string | null,
    playableEventOrder: string[],
    timedEventOrder = playableEventOrder,
  ) {
    const run = (flags: string[]) => {
      const state = {
        groupNow: null,
        eventNow: loadedId ? rundown.entries[loadedId] : null,
        rundown: { actualGroupStart: null },
      } as RuntimeState;
      loadGroupFlagAndEnd(rundown, { playableEventOrder, timedEventOrder, flags } as RundownMetadata, state);
      return state;
    };
    const pick = (meta: RuntimeState['_flag']) =>
      meta && { id: meta.event.id, accumulatedGap: meta.accumulatedGap, isLinkedToLoaded: meta.isLinkedToLoaded };

    const { _group, _end } = run([]);
    const flags = Object.fromEntries(playableEventOrder.map((id) => [id, pick(run([id])._flag)]));
    return { group: pick(_group), end: pick(_end), flags };
  }

  test('carries the chain through skipped events, delays, milestones and groups', () => {
    const rundown = makeRundown({
      entries: {
        before: event('before', { timeStart: 0 }),
        loaded: event('loaded', { timeStart: 10 }),
        skipped: event('skipped', { timeStart: 20, skip: true, gap: 50 }),
        group: makeOntimeGroup({ id: 'group', entries: ['a', 'delay', 'b'] }),
        a: event('a', { parent: 'group', timeStart: 20, linkStart: true }),
        delay: makeOntimeDelay({ id: 'delay', parent: 'group' }),
        b: event('b', { parent: 'group', timeStart: 30, linkStart: true }),
        milestone: makeOntimeMilestone({ id: 'milestone', parent: null }),
        c: event('c', { timeStart: 45, gap: 5 }),
        d: event('d', { timeStart: 58, gap: 3, linkStart: true }),
      },
      order: ['before', 'loaded', 'skipped', 'group', 'milestone', 'c', 'd'],
    });

    const playable = ['before', 'loaded', 'a', 'b', 'c', 'd'];
    const timed = ['before', 'loaded', 'skipped', 'a', 'b', 'c', 'd'];
    expect(linkState(rundown, 'loaded', playable, timed)).toStrictEqual({
      group: null,
      end: { id: 'd', accumulatedGap: 8, isLinkedToLoaded: false },
      flags: {
        before: null,
        loaded: null,
        a: { id: 'a', accumulatedGap: 0, isLinkedToLoaded: true },
        b: { id: 'b', accumulatedGap: 0, isLinkedToLoaded: true },
        c: { id: 'c', accumulatedGap: 5, isLinkedToLoaded: false },
        d: { id: 'd', accumulatedGap: 8, isLinkedToLoaded: false },
      },
    });
  });

  test('reports the group end of the loaded group, including the loaded event itself', () => {
    const rundown = makeRundown({
      entries: {
        group: makeOntimeGroup({ id: 'group', entries: ['a', 'loaded'] }),
        a: event('a', { parent: 'group', timeStart: 0 }),
        loaded: event('loaded', { parent: 'group', timeStart: 10 }),
        after: event('after', { timeStart: 25, gap: 5 }),
      },
      order: ['group', 'after'],
    });

    expect(linkState(rundown, 'loaded', ['a', 'loaded', 'after'])).toMatchObject({
      group: { id: 'loaded', accumulatedGap: 0, isLinkedToLoaded: true },
      end: { id: 'after', accumulatedGap: 5, isLinkedToLoaded: false },
    });
  });

  test('clears group, flag and end when no event is loaded', () => {
    const rundown = makeRundown({
      entries: { a: event('a'), b: event('b', { timeStart: 15, gap: 5 }) },
      order: ['a', 'b'],
    });

    expect(linkState(rundown, null, ['a', 'b'])).toStrictEqual({
      group: null,
      end: null,
      flags: { a: null, b: null },
    });
  });

  test('walks downstream of a loaded event which is skipped', () => {
    const rundown = makeRundown({
      entries: {
        loaded: event('loaded', { timeStart: 0, skip: true }),
        next: event('next', { timeStart: 15, gap: 5, linkStart: true }),
      },
      order: ['loaded', 'next'],
    });

    expect(linkState(rundown, 'loaded', ['next'], ['loaded', 'next'])).toStrictEqual({
      group: null,
      end: { id: 'next', accumulatedGap: 5, isLinkedToLoaded: true },
      flags: { next: { id: 'next', accumulatedGap: 5, isLinkedToLoaded: true } },
    });
  });
});
