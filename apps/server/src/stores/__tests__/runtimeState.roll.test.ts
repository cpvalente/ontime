import { Instant, OntimeEntry, PlayableEvent, Playback, TimerPhase } from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, createEvent, dayInMs } from 'ontime-utils';

import { makeOntimeDelay, makeOntimeGroup, makeRundown } from '../../api-data/rundown/__mocks__/rundown.mocks.js';
import { processRundown } from '../../api-data/rundown/rundown.dao.js';
import * as timeCore from '../../lib/time-core/timeCore.js';
import {
  addTime,
  clearState,
  getState,
  load,
  pause,
  resetOffset,
  resume,
  resumeRoll,
  roll,
  rollNext,
  snapshotPlayback,
  start,
  update,
  updateAll,
  updateLoaded,
  updateRundownData,
} from '../runtimeState.js';

const minute = MILLIS_PER_MINUTE;
const hour = MILLIS_PER_HOUR;
const midnight = new Date(2026, 0, 1).getTime();

function at(clock: number) {
  const instant = (midnight + clock) as Instant;
  vi.setSystemTime(instant);
  return instant;
}

function event(id: string, timeStart: number, timeEnd: number): PlayableEvent {
  return createEvent({ id, timeStart, timeEnd }) as PlayableEvent;
}

function prepare(entries: OntimeEntry[], order = entries.map((entry) => entry.id)) {
  const input = makeRundown({
    entries: Object.fromEntries(entries.map((entry) => [entry.id, entry])),
    order,
  });
  const metadata = processRundown(input, []);
  const rundown = { ...input, entries: metadata.entries };
  updateRundownData(metadata);
  return { rundown, metadata };
}

beforeEach(() => {
  vi.useFakeTimers();
  at(0);
  clearState(timeCore.now());
});

afterEach(() => {
  clearState(timeCore.now());
  vi.useRealTimers();
});

describe('roll schedule', () => {
  test('joining mid-event shows the scheduled time remaining without adding a runtime delay', () => {
    const { rundown, metadata } = prepare([event('now', hour, 2 * hour)]);
    at(hour + 15 * minute);

    expect(roll(rundown, metadata, timeCore.now())).toMatchObject({ type: 'start', eventId: 'now' });
    update(timeCore.now());

    expect(getState()).toMatchObject({
      timer: { playback: Playback.Roll, startedAt: hour, current: 45 * minute, elapsed: 15 * minute },
      rundown: { actualStart: hour, currentDay: 0 },
      offset: { absolute: 0 },
    });
  });

  test('waits for an event a delay moved, and starts it on its delayed time with no offset', () => {
    const { rundown, metadata } = prepare([
      event('first', hour, 2 * hour),
      makeOntimeDelay({ duration: 10 * minute }),
      event('next', 2 * hour, 3 * hour),
    ]);
    at(2 * hour + 5 * minute);

    expect(roll(rundown, metadata, timeCore.now())).toMatchObject({ type: 'wait', eventId: 'next' });
    expect(getState()).toMatchObject({ timer: { secondaryTimer: 5 * minute }, offset: { absolute: 0 } });

    expect(update(at(2 * hour + 10 * minute))).toMatchObject({ hasSecondaryTimerFinished: true });
    expect(roll(rundown, metadata, timeCore.now())).toMatchObject({ type: 'start', eventId: 'next' });
    update(timeCore.now());
    expect(getState()).toMatchObject({
      timer: { playback: Playback.Roll, startedAt: 2 * hour + 10 * minute, current: hour },
      offset: { absolute: 0 },
    });
  });

  test('joining a delayed event mid-way counts from its delayed start, with no offset', () => {
    const { rundown, metadata } = prepare([
      makeOntimeDelay({ duration: 10 * minute }),
      event('next', 2 * hour, 3 * hour),
    ]);
    at(2 * hour + 30 * minute);

    expect(roll(rundown, metadata, timeCore.now())).toMatchObject({ type: 'start', eventId: 'next' });
    update(timeCore.now());
    expect(getState()).toMatchObject({ timer: { current: 40 * minute }, offset: { absolute: 0 } });
  });

  test('a delay which moves an event past midnight: roll waits across midnight and starts it on its delayed time', () => {
    const { rundown, metadata } = prepare([
      event('show', 22 * hour, 23 * hour),
      // the gap absorbs 50 minutes
      makeOntimeDelay({ duration: 80 * minute }),
      event('late show', 23 * hour + 50 * minute, 30 * minute),
    ]);
    at(23 * hour + 10 * minute);

    expect(roll(rundown, metadata, timeCore.now())).toMatchObject({ type: 'wait', eventId: 'late show' });
    expect(getState().timer.secondaryTimer).toBe(70 * minute);
    update(at(23 * hour + 40 * minute));
    expect(getState().timer.secondaryTimer).toBe(40 * minute);

    expect(update(at(dayInMs + 20 * minute))).toMatchObject({ hasSecondaryTimerFinished: true });
    expect(roll(rundown, metadata, timeCore.now())).toMatchObject({ type: 'start', eventId: 'late show' });
    update(at(dayInMs + 30 * minute));
    expect(getState()).toMatchObject({ timer: { current: 30 * minute }, offset: { absolute: 0 } });
  });

  test('roll passes over a count to end event whose delay uses up its duration, rather than waiting for it', () => {
    const { rundown, metadata } = prepare([
      event('before', 9 * hour, 10 * hour),
      makeOntimeDelay({ duration: 10 * minute }),
      { ...event('deadline', 10 * hour, 10 * hour + 5 * minute), countToEnd: true },
      event('next', 12 * hour, 13 * hour),
    ]);
    at(9 * hour);
    roll(rundown, metadata, timeCore.now());
    const finished = at(10 * hour);
    update(finished);

    expect(rollNext(rundown, metadata, finished, finished)).toMatchObject({ type: 'wait', eventId: 'next' });
  });

  test('playing a delayed event in Roll and in Play shows the same offset', () => {
    const { rundown, metadata } = prepare([
      makeOntimeDelay({ duration: 10 * minute }),
      event('next', 2 * hour, 3 * hour),
    ]);
    load(rundown.entries.next as PlayableEvent, rundown, metadata, at(2 * hour + 15 * minute));
    start(timeCore.now());
    update(timeCore.now());
    expect(getState().offset.absolute).toBe(5 * minute);

    roll(rundown, metadata, timeCore.now());
    update(at(2 * hour + 16 * minute));
    expect(getState()).toMatchObject({ timer: { playback: Playback.Roll }, offset: { absolute: 5 * minute } });
  });
});

describe('roll after the clock jumps', () => {
  test.each([
    { case: 'forward in the event is none', clock: hour + 50 * minute, hasClockJumped: false },
    { case: 'back before its start is one', clock: 50 * minute, hasClockJumped: true },
  ])('a clock jump out of the rolling event: $case', ({ clock, hasClockJumped }) => {
    const { rundown, metadata } = prepare([event('now', hour, 2 * hour)]);
    roll(rundown, metadata, at(hour + 5 * minute));

    expect(update(at(clock))).toMatchObject({ hasTimerFinished: false, hasClockJumped });
  });
});

// a day show, then an evening show which starts at midnight
const dailyShow = () =>
  prepare([
    event('day 1', 14 * hour, 15 * hour),
    event('day 2', 15 * hour, 17 * hour),
    event('evening 1', 0, 2 * hour),
    event('evening 2', 2 * hour, 4 * hour),
  ]);

describe('starting roll', () => {
  test('roll from a pause resumes the paused event as play would, keeping its progress and offset', () => {
    const { rundown, metadata } = dailyShow();
    at(14 * hour + 30 * minute);
    load(rundown.entries['day 1'] as PlayableEvent, rundown, metadata, timeCore.now());
    start(timeCore.now());
    pause(at(14 * hour + 40 * minute));

    at(15 * hour + 30 * minute);
    expect(roll(rundown, metadata, timeCore.now())).toEqual({ type: 'takeover' });
    update(timeCore.now());
    expect(getState()).toMatchObject({
      timer: { playback: Playback.Roll, current: 50 * minute, addedTime: 50 * minute },
      offset: { absolute: 80 * minute },
    });
  });
});

// `.fails` keeps known bugs executable; remove it with the corresponding fix.
describe('roll across midnight (edge cases for overnight shows)', () => {
  test('rolling into an event after midnight adds no runtime delay and rolls on into the next', () => {
    const { rundown, metadata } = prepare([
      { ...event('overnight', 23 * hour, 30 * minute), duration: 90 * minute },
      event('after', 30 * minute, hour),
      event('later', hour, 2 * hour),
    ]);
    at(23 * hour + 50 * minute);
    roll(rundown, metadata, timeCore.now());

    const overnightEnd = at(dayInMs + 30 * minute);
    update(overnightEnd);
    expect(rollNext(rundown, metadata, overnightEnd, overnightEnd)).toMatchObject({ type: 'start', eventId: 'after' });
    update(at(dayInMs + 31 * minute));
    expect(getState()).toMatchObject({ timer: { current: 29 * minute }, offset: { absolute: 0 } });

    const afterEnd = at(dayInMs + hour);
    expect(update(afterEnd)).toMatchObject({ hasTimerFinished: true });
    expect(rollNext(rundown, metadata, afterEnd, afterEnd)).toMatchObject({ type: 'start', eventId: 'later' });
    update(at(dayInMs + hour + minute));
    expect(getState()).toMatchObject({
      eventNow: { id: 'later' },
      timer: { phase: TimerPhase.Default, current: 59 * minute, secondaryTimer: null },
      offset: { absolute: 0 },
    });
  });

  test('a late update just after midnight still marks the midnight cue as due', () => {
    const next = event('midnight', 0, hour);
    const { rundown, metadata } = prepare([next]);
    at(dayInMs - 100);
    load(next, rundown, metadata, timeCore.now());
    roll(rundown, metadata, timeCore.now());

    expect(update(at(dayInMs + 32))).toMatchObject({ hasSecondaryTimerFinished: true });
  });

  test('an event which ends as the clock springs forward carries no lateness into the next', () => {
    // Europe/Copenhagen, as Berlin, springs forward from 02:00 to 03:00 on 2026-03-29
    const { rundown, metadata } = prepare([event('A', hour, 2 * hour), event('B', 3 * hour, 4 * hour)]);
    vi.setSystemTime(new Date(2026, 2, 29, 1, 30));
    roll(rundown, metadata, timeCore.now());

    const end = new Date(2026, 2, 29, 3, 0).getTime() as Instant;
    vi.setSystemTime(end);
    expect(update(end)).toMatchObject({ hasTimerFinished: true });
    expect(rollNext(rundown, metadata, end, end)).toMatchObject({ type: 'start', eventId: 'B' });
    update(end);

    expect(getState()).toMatchObject({ timer: { current: hour }, offset: { absolute: 0 } });
  });

  test.fails('an event starting inside a DST gap ends on its planned end', () => {
    // Europe/Copenhagen springs forward from 02:00 to 03:00 on 2026-03-29, 02:30 does not exist
    const { rundown, metadata } = prepare([event('gap', 2 * hour + 30 * minute, 4 * hour)]);
    vi.setSystemTime(new Date(2026, 2, 29, 3, 40));
    roll(rundown, metadata, timeCore.now());
    update(timeCore.now());

    expect(getState().timer.current).toBe(20 * minute);
  });

  test('joining a count-to-end event after midnight counts down to its end today', () => {
    const overnight = { ...event('overnight', 23 * hour, hour), countToEnd: true };
    const { rundown, metadata } = prepare([overnight]);
    at(30 * minute);

    roll(rundown, metadata, timeCore.now());
    update(timeCore.now());

    expect(getState().timer.current).toBe(30 * minute);
  });
});

describe('roll over several days', () => {
  test("a conference rolls each day's schedule, waiting overnight, on the rundown day it shows, and loops after its last day", () => {
    // the same schedule each day, so each day is a rundown day of its own
    const { rundown, metadata } = prepare(
      [0, 1, 2].flatMap((day) => [
        event(`day ${day} am`, 9 * hour, 12 * hour),
        event(`day ${day} pm`, 13 * hour, 17 * hour),
      ]),
    );
    at(8 * hour);
    expect(roll(rundown, metadata, timeCore.now())).toMatchObject({ type: 'wait', eventId: 'day 0 am' });

    // ticks as the runtime service makes them, at each start and end
    const tickAt = (clock: number) => {
      const result = update(at(clock));
      if (result.hasSecondaryTimerFinished) return roll(rundown, metadata, timeCore.now());
      if (result.hasTimerFinished) return rollNext(rundown, metadata, timeCore.now(), timeCore.now());
      return null;
    };
    const steps = [0, 1, 2, 3].flatMap((day) =>
      [9, 12, 13, 17].map((clock) => {
        const step = tickAt(day * dayInMs + clock * hour);
        const eventId = step && 'eventId' in step ? step.eventId : null;
        return [step?.type, eventId, getState().rundown.currentDay];
      }),
    );

    expect(steps).toEqual([
      ['start', 'day 0 am', 0],
      ['wait', 'day 0 pm', 0],
      ['start', 'day 0 pm', 0],
      ['wait', 'day 1 am', 0],
      ['start', 'day 1 am', 1],
      ['wait', 'day 1 pm', 1],
      ['start', 'day 1 pm', 1],
      ['wait', 'day 2 am', 1],
      ['start', 'day 2 am', 2],
      ['wait', 'day 2 pm', 2],
      ['start', 'day 2 pm', 2],
      // the next run starts the next day, its rundown day counts from it
      ['wait', 'day 0 am', -1],
      ['start', 'day 0 am', 0],
      ['wait', 'day 0 pm', 0],
      ['start', 'day 0 pm', 0],
      ['wait', 'day 1 am', 0],
    ]);
  });
});

describe('roll from earlier playback', () => {
  test('a roll from a loaded event goes by the clock, not by the run of earlier playback', () => {
    // B starts earlier than A, so it is on the second day
    const { rundown, metadata } = prepare([event('A', 9 * hour, 10 * hour), event('B', 8 * hour, 12 * hour)]);
    load(rundown.entries.A as PlayableEvent, rundown, metadata, at(9 * hour));
    start(timeCore.now());

    load(rundown.entries.B as PlayableEvent, rundown, metadata, at(4 * dayInMs + 9 * hour));
    expect(roll(rundown, metadata, timeCore.now())).toMatchObject({ type: 'start', eventId: 'B' });
    update(timeCore.now());
    expect(getState()).toMatchObject({ timer: { current: 3 * hour }, rundown: { actualStart: 8 * hour } });
  });
});

describe('roll looping daily', () => {
  test("a new run starts its group again, rather than showing yesterday's group start", () => {
    const group = makeOntimeGroup({ id: 'group', entries: ['A', 'B'] });
    const { rundown, metadata } = prepare(
      [
        group,
        { ...event('A', 9 * hour, 10 * hour), parent: group.id },
        { ...event('B', 10 * hour, 11 * hour), parent: group.id },
      ],
      [group.id],
    );
    at(9 * hour);
    roll(rundown, metadata, timeCore.now());
    expect(getState().rundown.actualGroupStart).toBe(9 * hour);

    const end = at(11 * hour);
    update(end);
    rollNext(rundown, metadata, end, end);
    update(end);
    expect(rollNext(rundown, metadata, end, end)).toMatchObject({ type: 'wait', eventId: 'A' });
    expect(getState().rundown.actualGroupStart).toBeNull();

    at(dayInMs + 9 * hour);
    roll(rundown, metadata, timeCore.now());
    expect(getState()._groupStartedAt).toBe(midnight + dayInMs + 9 * hour);
  });
});

describe('roll and rundown edits', () => {
  test('an edit to the event roll waits for moves the wait to its new time and rundown day', () => {
    // B starts earlier than A, so it is on the second day
    const { rundown, metadata } = prepare([event('A', 9 * hour, 10 * hour), event('B', 8 * hour, 12 * hour)]);
    at(9 * hour);
    roll(rundown, metadata, timeCore.now());
    const finishedAt = at(10 * hour + 30 * minute);
    update(finishedAt);
    expect(rollNext(rundown, metadata, finishedAt, finishedAt)).toMatchObject({
      type: 'wait',
      eventId: 'B',
      dayZero: midnight,
    });

    // B now starts after A, on the first day
    const edited = prepare([event('A', 9 * hour, 10 * hour), event('B', 11 * hour, 12 * hour)]);
    updateAll(edited.rundown, edited.metadata);

    expect(getState().timer).toMatchObject({ phase: TimerPhase.Pending, secondaryTimer: 30 * minute });
  });

  test('a delay added before the event roll waits for moves the wait by it', () => {
    const { rundown, metadata } = prepare([event('A', 9 * hour, 10 * hour), event('B', 11 * hour, 12 * hour)]);
    at(9 * hour + 30 * minute);
    roll(rundown, metadata, timeCore.now());
    const finished = at(10 * hour + 30 * minute);
    update(finished);
    expect(rollNext(rundown, metadata, finished, finished)).toMatchObject({ type: 'wait', eventId: 'B' });
    expect(getState().timer.secondaryTimer).toBe(30 * minute);

    const edited = prepare([
      event('A', 9 * hour, 10 * hour),
      // the gap absorbs an hour
      makeOntimeDelay({ duration: 70 * minute }),
      event('B', 11 * hour, 12 * hour),
    ]);
    updateAll(edited.rundown, edited.metadata);

    expect(getState()).toMatchObject({ timer: { secondaryTimer: 40 * minute }, offset: { absolute: 0 } });
  });
});

describe('an edit which changes the rundown day of the event on air', () => {
  const doors = event('doors', 9 * hour, 10 * hour);
  const speech = event('speech', 10 * hour, 12 * hour);
  const breakout = event('breakout', 8 * hour, 9 * hour);
  const breakoutEarly = event('breakout-early', 7 * hour, 8 * hour);

  function edit(entries: OntimeEntry[]) {
    const { rundown, metadata } = prepare(entries);
    updateAll(rundown, metadata);
  }

  /** the speech runs five minutes late, with the offset reset */
  function runSpeech(mode: 'play' | 'pause' | 'roll') {
    const { rundown, metadata } = prepare([doors, speech]);
    load(rundown.entries.speech as PlayableEvent, rundown, metadata, at(10 * hour + 5 * minute));
    if (mode === 'roll') {
      roll(rundown, metadata, timeCore.now());
      addTime(5 * minute, timeCore.now());
    } else {
      start(timeCore.now());
    }
    resetOffset();
    if (mode === 'pause') pause(timeCore.now());
  }

  test.each(['play', 'pause', 'roll'] as const)('events pasted above it and removed keep it today in %s', (mode) => {
    runSpeech(mode);
    const { offset, _dayZero, rundown } = getState();
    expect(offset).toMatchObject({ absolute: 5 * minute, relative: 0 });

    // each paste starts another rundown day before the speech
    for (const [entries, day] of [
      [[doors, breakout, speech], 1],
      [[doors, breakout, breakoutEarly, speech], 2],
    ] as const) {
      edit([...entries]);
      update(timeCore.now());
      expect(getState()).toMatchObject({ offset, rundown: { currentDay: day, actualStart: rundown.actualStart } });
    }

    edit([doors, speech]);
    update(timeCore.now());
    expect(getState()).toMatchObject({ offset, _dayZero, rundown: { currentDay: 0 } });
  });

  test('a restart after the edit brings back the same offset', () => {
    runSpeech('play');
    const { offset } = getState();
    const { rundown, metadata } = prepare([doors, breakout, speech]);
    updateAll(rundown, metadata);
    const saved = snapshotPlayback(getState(), rundown.id);

    clearState(timeCore.now());
    resume(saved, rundown.entries.speech as PlayableEvent, rundown, metadata, timeCore.now());
    expect(getState()).toMatchObject({ offset, rundown: { currentDay: 1 } });
  });

  test.each([
    { name: 'before the event above it', above: 9, from: 10, to: 8, offset: 2 },
    { name: 'past midnight', above: 22, from: 23, to: 1, offset: -2 },
  ])('its own start moved $name moves the offset by that much', ({ above, from, to, offset }) => {
    const before = event('before', above * hour, (above + 1) * hour);
    const original = event('on-air', from * hour, (from + 1) * hour);
    const { rundown, metadata } = prepare([before, original]);
    load(rundown.entries['on-air'] as PlayableEvent, rundown, metadata, at(from * hour));
    start(timeCore.now());

    edit([before, event('on-air', to * hour, (to + 1) * hour)]);
    update(timeCore.now());
    expect(getState().offset.absolute).toBe(offset * hour);

    edit([before, original]);
    update(timeCore.now());
    expect(getState().offset.absolute).toBe(0);
  });
});

describe('roll carrying a runtime delay', () => {
  /** rolls the event before, given or taken time, until roll moves on from its end */
  function rollOnFrom(before: PlayableEvent, timeGiven: number, entries: PlayableEvent[]) {
    const { rundown, metadata } = prepare([before, ...entries]);
    at(before.timeStart);
    roll(rundown, metadata, timeCore.now());
    addTime(timeGiven, timeCore.now());
    const finished = at(before.timeStart + before.duration + timeGiven);
    expect(update(finished)).toMatchObject({ hasTimerFinished: true });
    return { rundown, metadata, result: rollNext(rundown, metadata, finished, finished) };
  }

  test('a gap before the next event absorbs a late end: roll waits for it on plan', () => {
    const { result } = rollOnFrom(event('before', 30 * minute, 45 * minute), 5 * minute, [
      event('next', hour, 2 * hour),
    ]);
    expect(result).toMatchObject({ type: 'wait', eventId: 'next' });
    expect(getState()).toMatchObject({ timer: { secondaryTimer: 10 * minute }, offset: { absolute: 0 } });
  });

  test('lateness carries through back to back events, each plays its full duration', () => {
    const { rundown, metadata } = rollOnFrom(event('before', 30 * minute, hour), 5 * minute, [
      event('next', hour, 2 * hour),
      event('last', 2 * hour, 3 * hour),
    ]);
    const nextEnd = at(2 * hour + 5 * minute);
    expect(update(nextEnd)).toMatchObject({ hasTimerFinished: true });
    expect(rollNext(rundown, metadata, nextEnd, nextEnd)).toMatchObject({ type: 'start', eventId: 'last' });
    update(at(2 * hour + 10 * minute));

    expect(getState()).toMatchObject({ timer: { current: 55 * minute }, offset: { absolute: 5 * minute } });
  });

  test('a late end after the delayed start of the next event starts it then, offset from its delayed start', () => {
    const { rundown, metadata } = prepare([
      event('before', 9 * hour, 10 * hour),
      makeOntimeDelay({ duration: 10 * minute }),
      event('next', 10 * hour, 11 * hour),
    ]);
    at(9 * hour);
    roll(rundown, metadata, timeCore.now());
    addTime(15 * minute, timeCore.now());
    const finished = at(10 * hour + 15 * minute);
    expect(update(finished)).toMatchObject({ hasTimerFinished: true });

    expect(rollNext(rundown, metadata, finished, finished)).toMatchObject({ type: 'start', eventId: 'next' });
    update(at(10 * hour + 20 * minute));
    expect(getState()).toMatchObject({ timer: { current: 55 * minute }, offset: { absolute: 5 * minute } });
  });

  test('a late end starts a count to end event then, which still ends on its planned end', () => {
    const { result } = rollOnFrom(event('before', 9 * hour, 10 * hour), 10 * minute, [
      { ...event('deadline', 10 * hour, 11 * hour), countToEnd: true },
    ]);
    expect(result).toMatchObject({ type: 'start', eventId: 'deadline' });
    update(at(10 * hour + 20 * minute));

    expect(getState().timer.current).toBe(40 * minute);
  });

  test('an evening event, then one at 10:00: a late end waits for the next day on plan', () => {
    const { rundown, metadata, result } = rollOnFrom(event('evening', 20 * hour, 21 * hour), 10 * minute, [
      event('morning', 10 * hour, 11 * hour),
    ]);
    expect(result).toMatchObject({ type: 'wait', eventId: 'morning' });
    expect(getState()).toMatchObject({
      timer: { secondaryTimer: 12 * hour + 50 * minute },
      offset: { absolute: 0 },
    });

    expect(update(at(dayInMs + 10 * hour))).toMatchObject({ hasSecondaryTimerFinished: true });
    expect(roll(rundown, metadata, timeCore.now())).toMatchObject({ type: 'start', eventId: 'morning' });
    update(timeCore.now());
    expect(getState()).toMatchObject({ timer: { current: hour }, offset: { absolute: 0 }, rundown: { currentDay: 1 } });
  });

  test('a wait drops an offset reset, as roll starts the event it waits for on plan', () => {
    const { rundown, metadata } = prepare([
      event('before', 9 * hour, 10 * hour),
      event('next', 10 * hour + 30 * minute, 11 * hour),
      event('last', 11 * hour + 30 * minute, 12 * hour),
    ]);
    at(9 * hour);
    roll(rundown, metadata, timeCore.now());
    addTime(10 * minute, timeCore.now());
    expect(resetOffset()).toBe(true);
    const finished = at(10 * hour + 10 * minute);
    update(finished);
    expect(rollNext(rundown, metadata, finished, finished)).toMatchObject({ type: 'wait', eventId: 'next' });
    updateAll(rundown, metadata);

    expect(getState().offset).toMatchObject({ absolute: 0, relative: 0, expectedRundownEnd: 12 * hour });
  });

  test('an end more than half a day late, into the next run, keeps the rundown day and its offset', () => {
    const { rundown, metadata } = prepare([
      event('first', 0, hour),
      event('second', hour, 2 * hour),
      event('late', 22 * hour, 23 * hour),
    ]);
    at(22 * hour);
    roll(rundown, metadata, timeCore.now());
    addTime(14 * hour, timeCore.now());
    const finished = at(dayInMs + 13 * hour);
    update(finished);
    expect(rollNext(rundown, metadata, finished, finished)).toMatchObject({ type: 'start', eventId: 'first' });
    expect(getState()).toMatchObject({ offset: { absolute: 13 * hour }, rundown: { currentDay: 0 } });
  });

  test('a late end past midnight starts the event after midnight then, for its full duration', () => {
    const { result } = rollOnFrom({ ...event('before midnight', 23 * hour, 0), duration: hour }, 10 * minute, [
      event('after midnight', 0, hour),
    ]);
    expect(result).toMatchObject({ type: 'start', eventId: 'after midnight' });
    update(at(dayInMs + 20 * minute));

    expect(getState()).toMatchObject({
      timer: { current: 50 * minute },
      offset: { absolute: 10 * minute },
      rundown: { currentDay: 1 },
    });
  });

  test('a hot reload while running ahead keeps waiting for the cue', () => {
    const next = event('next', 11 * hour, 12 * hour);
    rollOnFrom(event('before', 10 * hour, 10 * hour + 50 * minute), -10 * minute, [next]);
    update(at(10 * hour + 55 * minute));

    updateLoaded({ ...getState().eventNow!, title: 'edited' } as PlayableEvent);

    expect(getState().timer).toMatchObject({ phase: TimerPhase.Pending, secondaryTimer: 5 * minute });
  });

  test('a late end after the next event is due starts it then, so it keeps its full duration', () => {
    rollOnFrom(event('before', 30 * minute, hour), 5 * minute, [event('next', hour, 2 * hour)]);
    update(at(hour + 10 * minute));

    expect(getState().timer.current).toBe(55 * minute);
    expect(getState().offset.absolute).toBe(5 * minute);
  });
});

describe('roll restarting inside a group', () => {
  test('keeps the group start from before the restart', () => {
    const { rundown, metadata } = prepare(
      [
        makeOntimeGroup({ id: 'group', entries: ['first', 'second'] }),
        { ...event('first', 9 * hour, 10 * hour), parent: 'group' },
        { ...event('second', 11 * hour, 12 * hour), parent: 'group' },
      ],
      ['group'],
    );
    at(9 * hour);
    roll(rundown, metadata, timeCore.now());
    const finished = at(10 * hour);
    update(finished);
    rollNext(rundown, metadata, finished, finished);
    const snapshot = snapshotPlayback(getState(), rundown.id);
    expect(snapshot.groupStartedAt).not.toBeNull();

    // the event roll waited for is under way by the time the server is back
    clearState(timeCore.now());
    resumeRoll(snapshot, rundown, metadata, at(11 * hour + 30 * minute));

    expect(getState()).toMatchObject({ eventNow: { id: 'second' }, rundown: { actualGroupStart: 9 * hour } });
  });
});
