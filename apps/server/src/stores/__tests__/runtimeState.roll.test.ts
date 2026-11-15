import { Instant, OntimeEntry, PlayableEvent, Playback, TimerPhase } from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, createEvent, dayInMs } from 'ontime-utils';

import { makeOntimeDelay, makeRundown } from '../../api-data/rundown/__mocks__/rundown.mocks.js';
import { processRundown } from '../../api-data/rundown/rundown.dao.js';
import {
  clearState,
  getState,
  load,
  pause,
  roll,
  rollNext,
  start,
  update,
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

function prepare(entries: OntimeEntry[]) {
  const input = makeRundown({
    entries: Object.fromEntries(entries.map((entry) => [entry.id, entry])),
    order: entries.map((entry) => entry.id),
  });
  const metadata = processRundown(input, []);
  const rundown = { ...input, entries: metadata.entries };
  updateRundownData(metadata);
  return { rundown, metadata };
}

beforeEach(() => {
  vi.useFakeTimers();
  at(0);
  clearState();
});

afterEach(() => {
  clearState();
  vi.useRealTimers();
});

describe('roll schedule', () => {
  test('joining mid-event shows the scheduled time remaining without adding a runtime delay', () => {
    const { rundown, metadata } = prepare([event('now', hour, 2 * hour)]);
    at(hour + 15 * minute);

    expect(roll(rundown, metadata)).toEqual({ eventId: 'now', didLoad: true, didStart: true });
    update();

    expect(getState()).toMatchObject({
      timer: { playback: Playback.Roll, startedAt: hour, current: 45 * minute, elapsed: 15 * minute },
      rundown: { actualStart: hour, currentDay: 0 },
      offset: { absolute: 0 },
    });
  });

  // Update this characterization when roll starts applying delay entries.
  test('an unapplied delay entry currently leaves playback on the original schedule', () => {
    const { rundown, metadata } = prepare([
      event('first', hour, 2 * hour),
      makeOntimeDelay({ duration: 10 * minute }),
      event('next', 2 * hour, 3 * hour),
    ]);
    at(2 * hour + 5 * minute);

    expect(roll(rundown, metadata)).toEqual({ eventId: 'next', didLoad: true, didStart: true });
    update();
    expect(getState().timer).toMatchObject({ startedAt: 2 * hour, current: 55 * minute });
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
  test.each([
    { case: 'before the rundown', clock: 13 * hour, secondaryTimer: hour },
    { case: 'after the first day', clock: 18 * hour, secondaryTimer: 20 * hour },
    { case: 'during the second day', clock: dayInMs + hour, secondaryTimer: 13 * hour },
  ])('starting roll $case waits for the start of the rundown', ({ clock, secondaryTimer }) => {
    const { rundown, metadata } = dailyShow();
    at(clock);

    expect(roll(rundown, metadata)).toMatchObject({ eventId: 'day 1', didStart: false });
    expect(getState()).toMatchObject({ timer: { phase: TimerPhase.Pending, secondaryTimer } });
  });

  test('starting roll during the first day joins the event which is on now', () => {
    const { rundown, metadata } = dailyShow();
    at(15 * hour + 30 * minute);

    expect(roll(rundown, metadata)).toMatchObject({ eventId: 'day 2', didStart: true });
    update();
    expect(getState()).toMatchObject({ timer: { current: 90 * minute }, offset: { absolute: 0 } });
  });

  test('roll takes over a playing event without loading it again', () => {
    const { rundown, metadata } = dailyShow();
    at(15 * hour + 30 * minute);
    load(rundown.entries['day 2'] as PlayableEvent, rundown, metadata);
    start();

    expect(roll(rundown, metadata)).toMatchObject({ eventId: 'day 2', didLoad: false });
    expect(getState().timer.playback).toBe(Playback.Roll);
  });

  test('roll from a pause finds its place by the clock', () => {
    const { rundown, metadata } = dailyShow();
    at(14 * hour + 30 * minute);
    load(rundown.entries['day 1'] as PlayableEvent, rundown, metadata);
    start();
    pause();

    at(15 * hour + 30 * minute);
    expect(roll(rundown, metadata)).toMatchObject({ eventId: 'day 2', didStart: true });
  });

  test('after the first day, roll waits for the first event when a skipped event comes before it', () => {
    const skipped = { ...event('skipped', 7 * hour, 8 * hour), skip: true };
    const { rundown, metadata } = prepare([skipped, event('A', 9 * hour, 10 * hour), event('B', 8 * hour, 12 * hour)]);
    at(11 * hour);

    expect(roll(rundown, metadata)).toMatchObject({ eventId: 'A', didStart: false });
    expect(getState()).toMatchObject({
      eventNow: { id: 'A' },
      timer: { phase: TimerPhase.Pending, secondaryTimer: 22 * hour },
    });
  });

  test('after the first day, roll waits for the first event with a duration', () => {
    const { rundown, metadata } = prepare([
      event('P', 9 * hour, 9 * hour),
      event('A', 9 * hour, 10 * hour),
      event('B', 8 * hour, 12 * hour),
    ]);
    at(11 * hour);

    expect(roll(rundown, metadata)).toMatchObject({ eventId: 'A', didStart: false });
    expect(getState()).toMatchObject({
      eventNow: { id: 'A' },
      timer: { phase: TimerPhase.Pending, secondaryTimer: 22 * hour },
    });
  });

  test('a rolling rundown loops, day after day', () => {
    const { rundown, metadata } = dailyShow();
    const starts: string[] = [];
    // drives roll as the runtime service does, every minute on time, except the tick at midnight which lands late
    const run = (from: number, to: number) => {
      for (let clock = from; clock <= to; clock += minute) {
        const epoch = at(clock % dayInMs === 0 ? clock + 30 : clock);
        const { hasTimerFinished, hasSecondaryTimerFinished } = update(epoch);
        const result = hasSecondaryTimerFinished
          ? roll(rundown, metadata, undefined, epoch)
          : hasTimerFinished
            ? rollNext(rundown, metadata, epoch)
            : null;
        if (result?.didStart) {
          update(epoch);
          const { eventNow, offset } = getState();
          starts.push(`${eventNow?.id} at ${new Date(epoch).getHours()}h, offset ${offset.absolute}`);
        }
      }
    };

    at(13 * hour);
    roll(rundown, metadata);
    run(13 * hour, 2 * dayInMs + 5 * hour);

    const day = ['day 1 at 14h', 'day 2 at 15h', 'evening 1 at 0h', 'evening 2 at 2h'];
    expect(starts).toEqual([...day, ...day].map((start) => `${start}, offset 0`));
  });
});

// `.fails` keeps known bugs executable; remove it with the corresponding fix.
describe('roll across midnight (edge cases for overnight shows)', () => {
  test('a midnight cue becomes due when the clock reaches its scheduled start', () => {
    const next = event('midnight', 0, hour);
    const { rundown, metadata } = prepare([next]);
    at(dayInMs - 100);
    load(next, rundown, metadata);
    roll(rundown, metadata);
    expect(getState().timer.secondaryTimer).toBe(100);

    expect(update(at(dayInMs))).toMatchObject({ hasSecondaryTimerFinished: true });
    expect(getState().timer.secondaryTimer).toBe(0);
  });

  test("joining at an overnight cue's end waits for its next scheduled start", () => {
    const { rundown, metadata } = prepare([event('overnight', 23 * hour, hour)]);
    at(hour);

    roll(rundown, metadata);

    expect(getState()).toMatchObject({
      eventNow: { id: 'overnight' },
      timer: { phase: TimerPhase.Pending, secondaryTimer: 22 * hour },
    });
  });

  test('rolling into an event after midnight adds no runtime delay and rolls on into the next', () => {
    const { rundown, metadata } = prepare([
      { ...event('overnight', 23 * hour, 30 * minute), duration: 90 * minute },
      event('after', 30 * minute, hour),
      event('later', hour, 2 * hour),
    ]);
    at(23 * hour + 50 * minute);
    roll(rundown, metadata);

    update(at(dayInMs + 30 * minute));
    expect(rollNext(rundown, metadata, at(dayInMs + 30 * minute))).toMatchObject({ eventId: 'after', didStart: true });
    update(at(dayInMs + 31 * minute));
    expect(getState()).toMatchObject({ timer: { current: 29 * minute }, offset: { absolute: 0 } });

    expect(update(at(dayInMs + hour))).toMatchObject({ hasTimerFinished: true });
    expect(rollNext(rundown, metadata, at(dayInMs + hour))).toMatchObject({ eventId: 'later', didStart: true });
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
    load(next, rundown, metadata);
    roll(rundown, metadata);

    expect(update(at(dayInMs + 32))).toMatchObject({ hasSecondaryTimerFinished: true });
  });

  test('a delay which carries a cue past midnight keeps its countdown as the day turns', () => {
    const next = event('next', 23 * hour + 55 * minute, 30 * minute);
    const { rundown, metadata } = prepare([next]);
    at(23 * hour + 50 * minute);
    load(next, rundown, metadata);
    roll(rundown, metadata, { ...getState().offset, absolute: 20 * minute, relative: 20 * minute });
    expect(getState().timer.secondaryTimer).toBe(25 * minute);

    update(at(dayInMs - 20));
    expect(update(at(dayInMs + minute))).toMatchObject({ hasSecondaryTimerFinished: false });
    expect(getState().timer.secondaryTimer).toBe(14 * minute);
  });

  test.fails('waking from a long pause, roll joins the event which is on now', () => {
    const evening = event('evening', 0, 2 * hour);
    const { rundown, metadata } = prepare([evening, event('late', 2 * hour, 4 * hour)]);
    at(22 * hour);
    load(evening, rundown, metadata);
    roll(rundown, metadata);
    update(at(22 * hour + minute));

    // the server sleeps through midnight and wakes during the next event
    const epoch = at(dayInMs + 3 * hour);
    expect(update(epoch)).toMatchObject({ hasSecondaryTimerFinished: true });
    roll(rundown, metadata, undefined, epoch);

    expect(getState()).toMatchObject({
      eventNow: { id: 'late' },
      timer: { playback: Playback.Roll, phase: TimerPhase.Default },
    });
  });

  test.fails('a hot reload after midnight keeps the countdown of a delayed cue', () => {
    const next = event('next', 23 * hour + 55 * minute, 30 * minute);
    const { rundown, metadata } = prepare([next]);
    at(23 * hour + 50 * minute);
    load(next, rundown, metadata);
    roll(rundown, metadata, { ...getState().offset, absolute: 20 * minute, relative: 20 * minute });
    update(at(dayInMs - 20));
    update(at(dayInMs + minute));

    updateLoaded({ ...next, title: 'edited' });
    update(at(dayInMs + minute));

    expect(getState().timer.secondaryTimer).toBe(14 * minute);
  });

  test.fails('joining a count-to-end event after midnight counts down to its end today', () => {
    const overnight = { ...event('overnight', 23 * hour, hour), countToEnd: true };
    const { rundown, metadata } = prepare([overnight]);
    at(30 * minute);

    roll(rundown, metadata);
    update();

    expect(getState().timer.current).toBe(30 * minute);
  });
});

describe('roll carrying a runtime delay', () => {
  test('a five-minute delay stays in the pre-roll countdown as time passes', () => {
    const next = event('next', hour, 2 * hour);
    const { rundown, metadata } = prepare([next]);
    at(50 * minute);
    load(next, rundown, metadata);
    const offset = { ...getState().offset, absolute: 5 * minute, relative: 5 * minute };
    roll(rundown, metadata, offset);
    expect(getState().timer.secondaryTimer).toBe(15 * minute);

    update(at(51 * minute));
    expect(getState().timer.secondaryTimer).toBe(14 * minute);
  });

  test('running ahead still starts the next cue at its scheduled time', () => {
    const next = event('next', 11 * hour, 12 * hour);
    const { rundown, metadata } = prepare([next]);
    at(10 * hour + 40 * minute);
    load(next, rundown, metadata);
    roll(rundown, metadata, { ...getState().offset, absolute: -10 * minute, relative: -10 * minute });

    expect(update(at(10 * hour + 55 * minute))).toMatchObject({ hasSecondaryTimerFinished: false });
    expect(getState().timer.secondaryTimer).toBe(5 * minute);
    expect(update(at(11 * hour))).toMatchObject({ hasSecondaryTimerFinished: true });
    expect(roll(rundown, metadata, undefined, at(11 * hour))).toMatchObject({ eventId: 'next', didStart: true });

    update(at(11 * hour + minute));
    expect(getState()).toMatchObject({
      eventNow: { id: 'next' },
      timer: { phase: TimerPhase.Default, current: 59 * minute },
    });
  });

  test('running ahead still starts a cue after midnight at its scheduled time', () => {
    const next = event('next', 2 * minute, hour);
    const { rundown, metadata } = prepare([next]);
    at(23 * hour + 50 * minute);
    load(next, rundown, metadata);
    roll(rundown, metadata, { ...getState().offset, absolute: -5 * minute, relative: -5 * minute });

    expect(update(at(23 * hour + 57 * minute))).toMatchObject({ hasSecondaryTimerFinished: false });
    expect(update(at(dayInMs + 2 * minute))).toMatchObject({ hasSecondaryTimerFinished: true });
    expect(roll(rundown, metadata, undefined, at(dayInMs + 2 * minute))).toMatchObject({
      eventId: 'next',
      didStart: true,
    });

    update(at(dayInMs + 3 * minute));
    expect(getState()).toMatchObject({
      eventNow: { id: 'next' },
      timer: { phase: TimerPhase.Default, current: 57 * minute },
    });
  });

  test.fails('running ahead by more than the gap still waits for the next cue', () => {
    const next = event('next', 11 * hour, 12 * hour);
    const { rundown, metadata } = prepare([next]);
    at(10 * hour + 40 * minute);
    load(next, rundown, metadata);
    roll(rundown, metadata, { ...getState().offset, absolute: -30 * minute, relative: -30 * minute });

    expect(getState().timer).toMatchObject({ phase: TimerPhase.Pending, secondaryTimer: 20 * minute });
  });

  test.fails('a hot reload while running ahead keeps waiting for the cue', () => {
    const next = event('next', 11 * hour, 12 * hour);
    const { rundown, metadata } = prepare([next]);
    at(10 * hour + 40 * minute);
    load(next, rundown, metadata);
    roll(rundown, metadata, { ...getState().offset, absolute: -10 * minute, relative: -10 * minute });
    update(at(10 * hour + 55 * minute));

    updateLoaded({ ...next, title: 'edited' });

    expect(getState().timer).toMatchObject({ phase: TimerPhase.Pending, secondaryTimer: 5 * minute });
  });

  test.fails('starting a delayed cue preserves its shifted finish time', () => {
    const next = event('next', hour, 2 * hour);
    const { rundown, metadata } = prepare([next]);
    at(hour + 10 * minute);
    load(next, rundown, metadata);
    const offset = { ...getState().offset, absolute: 5 * minute, relative: 5 * minute };

    roll(rundown, metadata, offset);
    update();

    expect(getState().timer.current).toBe(55 * minute);
    expect(getState().offset.absolute).toBe(5 * minute);
  });
});

describe('starting roll after the show has finished (edge cases for repeated rundowns)', () => {
  test('a leading zero-duration placeholder is skipped when preparing the next show', () => {
    const { rundown, metadata } = prepare([event('zero', hour, hour), event('next', hour, 2 * hour)]);
    at(3 * hour);

    roll(rundown, metadata);

    expect(getState()).toMatchObject({
      eventNow: { id: 'next' },
      timer: { phase: TimerPhase.Pending, secondaryTimer: 22 * hour },
    });
  });

  test('an opening cue marked as skipped stays unloaded when preparing the next show', () => {
    const skipped = { ...event('skipped', 0, hour), skip: true };
    const { rundown, metadata } = prepare([skipped, event('next', hour, 2 * hour)]);
    at(3 * hour);

    roll(rundown, metadata);

    expect(getState()).toMatchObject({
      eventNow: { id: 'next' },
      timer: { phase: TimerPhase.Pending, secondaryTimer: 22 * hour },
    });
  });
});
