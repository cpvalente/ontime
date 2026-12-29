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
} from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, countTimer, defaultPhaseThresholds } from 'ontime-utils';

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
  getOffsetWithEvent,
  getState,
  load,
  loadGroupFlagAndEnd,
  pause,
  resetOffset,
  resume,
  roll,
  rollNext,
  setPhaseThresholds,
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

describe('getOffsetWithEvent()', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime('jan 1 10:00');
  });
  afterEach(() => {
    clearState(timeCore.now());
    vi.useRealTimers();
  });

  test.each([
    { edit: 'gives an event in overtime more time', minutes: 25, isPaused: false },
    { edit: 'cuts the event short of the time it has played', minutes: 5, isPaused: false },
    { edit: 'cuts a paused event short', minutes: 5, isPaused: true },
  ])('foresees the offset once an edit $edit', async ({ minutes, isPaused }) => {
    clearState(timeCore.now());
    const event = makeOntimeEvent({
      id: 'live',
      timeStart: 10 * MILLIS_PER_HOUR,
      timeEnd: 10 * MILLIS_PER_HOUR + 10 * MILLIS_PER_MINUTE,
      duration: 10 * MILLIS_PER_MINUTE,
    });
    await initTestRundown(makeRundown({ entries: { live: event }, order: ['live'] }));
    const { rundown, metadata } = rundownCache.get();
    load(rundown.entries.live as PlayableEvent, rundown, metadata, timeCore.now());
    start(timeCore.now());
    vi.setSystemTime('jan 1 10:12');
    if (isPaused) pause(timeCore.now());
    vi.setSystemTime('jan 1 10:15');
    update(timeCore.now());
    const { offset: before, timer } = getState();

    const duration = minutes * MILLIS_PER_MINUTE;
    const live = { ...rundown.entries.live, duration, timeEnd: 10 * MILLIS_PER_HOUR + duration } as PlayableEvent;
    const foreseen = getOffsetWithEvent(live);
    expect(getState()).toMatchObject({ offset: before, timer });

    updateAll({ ...rundown, entries: { live } }, metadata);
    update(timeCore.now());
    expect(foreseen.absolute).not.toBe(before.absolute);
    expect(getState().offset).toMatchObject({ absolute: foreseen.absolute, relative: foreseen.relative });
    expect(foreseen.startedLate).toBe(0);
  });

  test.each([
    ['early', '09:50', false, 0, 0],
    ['late', '10:08', false, 8, 8],
    ['late, with a deadline it can still make', '10:08', true, 0, 8],
    ['late, with its deadline missed', '10:15', true, 5, 15],
  ])('an armed event which is %s counts as starting now', async (_case, clock, countToEnd, late, startedLate) => {
    vi.setSystemTime(`jan 1 ${clock}`);
    const armed = makeOntimeEvent({
      id: 'armed',
      countToEnd,
      timeStart: 10 * MILLIS_PER_HOUR,
      timeEnd: 10 * MILLIS_PER_HOUR + 10 * MILLIS_PER_MINUTE,
      duration: 10 * MILLIS_PER_MINUTE,
    });
    await initTestRundown(makeRundown({ entries: { armed }, order: ['armed'] }));
    const { rundown, metadata } = rundownCache.get();
    load(rundown.entries.armed as PlayableEvent, rundown, metadata, timeCore.now());

    const lateness = late * MILLIS_PER_MINUTE;
    const armedOffset = getOffsetWithEvent(rundown.entries.armed as PlayableEvent);
    expect(armedOffset).toEqual({
      absolute: lateness,
      relative: lateness,
      startedLate: startedLate * MILLIS_PER_MINUTE,
    });

    // the same as once it is started
    start(timeCore.now());
    if (late > 0) expect(getState().offset.absolute).toBe(lateness);
  });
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
          dayZero: timeCore.instantOnDay(startedAt, 0 as Day, 0 as TimeOfDay),
          offsetBaseline: null,
          groupStartedAt: null,
          rollStartsAt: null,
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
          dayZero: timeCore.instantOnDay(groupStartedAt, -1 as Day, 0 as TimeOfDay),
          offsetBaseline: null,
          groupStartedAt,
          rollStartsAt: null,
        },
        event,
        rundown,
        metadata,
        timeCore.now(),
      );

      const state = getState();
      expect(state.rundown.actualGroupStart).toBe(9 * MILLIS_PER_HOUR + 55 * MILLIS_PER_MINUTE);
      expect(state._groupStartedAt).toBe(groupStartedAt);
      // the saved run is kept, not rebuilt from the start event
      expect(state._dayZero).toBe(timeCore.instantOnDay(groupStartedAt, -1 as Day, 0 as TimeOfDay));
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

  describe('the count of the clients', () => {
    test.each([
      { name: 'play', act: () => undefined },
      { name: 'play with added time', act: () => addTime(5 * MILLIS_PER_MINUTE, timeCore.now()) },
      { name: 'pause', act: () => pause(timeCore.now()) },
      { name: 'count to end', countToEnd: true, act: () => undefined },
    ])('agrees with $name, also in overtime', async ({ act, countToEnd = false }) => {
      vi.setSystemTime('jan 1 10:00');
      const event = makeOntimeEvent({
        id: 'counted',
        timeStart: 10 * MILLIS_PER_HOUR,
        timeEnd: 11 * MILLIS_PER_HOUR,
        duration: MILLIS_PER_HOUR,
        countToEnd,
      });
      await initTestRundown(makeRundown({ entries: { counted: event }, order: ['counted'] }));
      const { rundown, metadata } = rundownCache.get();
      load(rundown.entries.counted as PlayableEvent, rundown, metadata, timeCore.now());
      start(timeCore.now());
      vi.setSystemTime('jan 1 10:05:00.300');
      act();
      update(timeCore.now());
      const { timer: sent, clock } = structuredClone(getState());

      for (const time of ['jan 1 10:05:01', 'jan 1 10:51', 'jan 1 10:59', 'jan 1 11:20']) {
        vi.setSystemTime(time);
        update(timeCore.now());
        const { timer, clock: now } = getState();
        // expected finish moves while paused, which clients do not count
        expect({ ...countTimer(sent, now - clock, false), expectedFinish: timer.expectedFinish }).toEqual(timer);
      }
    });
  });

  describe('delays', () => {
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
        dayZero: timeCore.instantOnDay(startEpoch, 0 as Day, 0 as TimeOfDay),
        offsetBaseline: null,
        groupStartedAt: null,
        rollStartsAt: null,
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
          dayZero: timeCore.instantOnDay(startedAt, 0 as Day, 0 as TimeOfDay),
          offsetBaseline: null,
          groupStartedAt: null,
          rollStartsAt: null,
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

    test('an event which finished and is made longer finishes again at its new end', async () => {
      await resumeAt('jan 1 10:59', Playback.Play);
      vi.setSystemTime('jan 1 11:00');
      expect(update(timeCore.now()).hasTimerFinished).toBe(true);

      const { rundown, metadata } = rundownCache.get();
      const longer = {
        ...(rundown.entries[event.id] as PlayableEvent),
        timeEnd: 11.5 * MILLIS_PER_HOUR,
        duration: 1.5 * MILLIS_PER_HOUR,
      };
      updateAll({ ...rundown, entries: { [event.id]: longer } }, metadata);
      expect(update(timeCore.now()).hasTimerFinished).toBe(false);

      vi.setSystemTime('jan 1 11:30');
      expect(update(timeCore.now()).hasTimerFinished).toBe(true);
    });

    test('a clock set back does not finish an event again', async () => {
      await resumeAt('jan 1 10:59', Playback.Play);
      vi.setSystemTime('jan 1 11:10');
      expect(update(timeCore.now()).hasTimerFinished).toBe(true);

      vi.setSystemTime('jan 1 10:50');
      update(timeCore.now());
      vi.setSystemTime('jan 1 11:00');
      expect(update(timeCore.now()).hasTimerFinished).toBe(false);
    });

    test('taking away more time than is left finishes the event then, not in the past', async () => {
      await resumeAt('jan 1 10:59', Playback.Play);
      const takenAt = timeCore.now();
      addTime(-10 * MILLIS_PER_MINUTE, takenAt);

      vi.setSystemTime('jan 1 10:59:01');
      expect(update(timeCore.now())).toMatchObject({ hasTimerFinished: true, finishedAt: takenAt });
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

    test('playing an event planned for another day says which day today is, without a jump in the offset', async () => {
      const { rundown, metadata } = await initThreeDays();
      const play = (id: string, date: string) => {
        const now = at(date);
        load(rundown.entries[id] as PlayableEvent, rundown, metadata, now);
        start(now);
        const { offset, rundown: runtime } = getState();
        return { offset: offset.absolute, currentDay: runtime.currentDay };
      };

      expect(play('day0', 'jan 1 09:00')).toEqual({ offset: 0, currentDay: 0 });
      // rehearses the second day on the first
      expect(play('day1', 'jan 1 09:10')).toEqual({ offset: 10 * MILLIS_PER_MINUTE, currentDay: 1 });
      // and starts over the day after
      expect(play('day0', 'jan 2 09:05')).toEqual({ offset: 5 * MILLIS_PER_MINUTE, currentDay: 0 });
    });

    test('an event played on its day keeps its lateness, however late it is', async () => {
      const { rundown, metadata } = await initThreeDays();
      const play = (id: string, now: Instant) => {
        load(rundown.entries[id] as PlayableEvent, rundown, metadata, now);
        start(now);
      };

      play('day0', at('jan 1 09:00'));
      play('day1', at('jan 2 22:00'));

      expect(getState()).toMatchObject({ offset: { absolute: 13 * MILLIS_PER_HOUR }, rundown: { currentDay: 1 } });
    });

    test('a cue played after midnight is on time, and so is the event after it', async () => {
      clearState(timeCore.now());
      const show = makeOntimeEvent({
        id: 'show',
        timeStart: 23 * MILLIS_PER_HOUR,
        timeEnd: 30 * MILLIS_PER_MINUTE,
        duration: 1.5 * MILLIS_PER_HOUR,
      });
      const cue = makeOntimeEvent({
        id: 'cue',
        timeStart: 30 * MILLIS_PER_MINUTE,
        timeEnd: 30 * MILLIS_PER_MINUTE,
        duration: 0,
      });
      const after = makeOntimeEvent({
        id: 'after',
        timeStart: 30 * MILLIS_PER_MINUTE,
        timeEnd: MILLIS_PER_HOUR,
        duration: 30 * MILLIS_PER_MINUTE,
      });
      await initTestRundown(makeRundown({ entries: { show, cue, after }, order: ['show', 'cue', 'after'] }));
      const { metadata, rundown } = rundownCache.get();
      const play = (id: string) => {
        load(rundown.entries[id] as PlayableEvent, rundown, metadata, timeCore.now());
        start(timeCore.now());
        const { offset, rundown: runtime } = getState();
        return { offset: offset.absolute, currentDay: runtime.currentDay };
      };

      vi.setSystemTime('jan 1 23:00');
      expect(play('show')).toEqual({ offset: 0, currentDay: 0 });
      vi.setSystemTime('jan 2 00:30');
      update(timeCore.now());
      expect(play('cue')).toEqual({ offset: 0, currentDay: 1 });
      expect(play('after')).toEqual({ offset: 0, currentDay: 1 });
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
          dayZero: timeCore.instantOnDay(startEpoch, -2 as Day, 0 as TimeOfDay),
          offsetBaseline: (5 * MILLIS_PER_MINUTE) as Duration,
          groupStartedAt: null,
          rollStartsAt: null,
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

    test('a new rundown day is still measured from the reset', async () => {
      const { rundown, metadata } = await initThreeDays();
      load(rundown.entries.day0 as PlayableEvent, rundown, metadata, timeCore.now());
      start(at('jan 1 09:05'));
      expect(resetOffset()).toBe(true);

      load(rundown.entries.day1 as PlayableEvent, rundown, metadata, timeCore.now());
      start(at('jan 2 09:05'));
      const state = getState();
      // both days started five minutes late
      expect(state.offset.absolute).toBe(5 * MILLIS_PER_MINUTE);
      expect(state.offset.relative).toBe(0);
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

    test('a reset while roll runs late holds until roll starts an event on plan again', async () => {
      clearState(timeCore.now());
      const entries = {
        first: { ...mockEvent, id: 'first', timeStart: 0, timeEnd: 60_000, duration: 60_000 },
        second: { ...mockEvent, id: 'second', timeStart: 60_000, timeEnd: 120_000, duration: 60_000 },
        later: { ...mockEvent, id: 'later', timeStart: 180_000, timeEnd: 240_000, duration: 60_000 },
      };
      await initTestRundown(makeRundown({ entries, order: ['first', 'second', 'later'] }));
      const { rundown, metadata } = rundownCache.get();
      load(rundown.entries.first as PlayableEvent, rundown, metadata, timeCore.now());
      vi.setSystemTime('jan 1 00:00:10');
      start(timeCore.now());
      roll(rundown, metadata, timeCore.now());
      // the first event ends ten seconds late, so the second one starts then
      vi.setSystemTime('jan 1 00:01:10');
      update(timeCore.now());
      rollNext(rundown, metadata, timeCore.now(), timeCore.now());
      expect(getState().offset.absolute).toBe(10_000);

      expect(resetOffset()).toBe(true);
      expect(getState().offset).toMatchObject({ absolute: 10_000, relative: 0 });

      // the gap absorbs the lateness, roll starts the last event on plan, which drops the reset
      vi.setSystemTime('jan 1 00:02:10');
      update(timeCore.now());
      expect(rollNext(rundown, metadata, timeCore.now(), timeCore.now())).toMatchObject({ type: 'wait' });
      vi.setSystemTime('jan 1 00:03:00');
      update(timeCore.now());
      roll(rundown, metadata, timeCore.now());
      update(timeCore.now());
      expect(getState()).toMatchObject({ eventNow: { id: 'later' }, offset: { absolute: 0, relative: 0 } });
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
    test('a wait crossing midnight counts down, on the rundown day of the run it waits for', async () => {
      const mockRundown = makeRundown({
        entries: {
          1: {
            ...mockEvent,
            id: '1',
            timeStart: 1 * MILLIS_PER_HOUR, // 01:00
            timeEnd: 2 * MILLIS_PER_HOUR, // 02:00
            duration: 1 * MILLIS_PER_HOUR,
            dayOffset: 0 as Day,
          },
        },
        order: ['1'],
      });
      await initTestRundown(mockRundown);
      const { rundown, metadata } = rundownCache.get();

      vi.setSystemTime('jan 1 23:50');
      expect(roll(rundown, metadata, timeCore.now())).toMatchObject({ type: 'wait', eventId: '1' });
      expect(getState().timer.secondaryTimer).toBe(70 * MILLIS_PER_MINUTE);
      // the run starts tomorrow, so its first day is still to come
      expect(getState().rundown.currentDay).toBe(-1);

      vi.setSystemTime('jan 2 00:10');
      update(timeCore.now());
      expect(getState().timer.secondaryTimer).toBe(50 * MILLIS_PER_MINUTE);
      expect(getState().rundown.currentDay).toBe(0);

      vi.setSystemTime('jan 2 01:05');
      expect(roll(rundown, metadata, timeCore.now())).toMatchObject({ type: 'start', eventId: '1' });
      expect(getState().rundown.currentDay).toBe(0);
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
      expect(result).toMatchObject({ type: 'start', eventId: '1' });
      expect(getState().rundown.currentDay).toBe(0);

      // event 1 finishes and roll moves on to wait for event 2
      vi.setSystemTime('jan 1 23:30');
      update(timeCore.now());
      result = rollNext(rundown, metadata, timeCore.now(), timeCore.now());
      expect(result).toMatchObject({ type: 'wait', eventId: '2' });
      expect(getState().timer.secondaryTimer).not.toBeNull();
      expect(getState().rundown.currentDay).toBe(0);

      // Cross midnight while waiting for event 2
      vi.setSystemTime('jan 2 00:10');
      update(timeCore.now());

      // currentDay should increment even while waiting between events
      expect(getState().rundown.currentDay).toBe(1);
      expect(getState().timer.secondaryTimer).not.toBeNull(); // still waiting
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

      expect(result).toMatchObject({ type: 'start', eventId: eventId });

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
  });
});

describe('loadGroupFlagAndEnd()', () => {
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
