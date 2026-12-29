import {
  type OntimeDelay,
  type OntimeEntry,
  type OntimeEvent,
  type Rundown,
  isOntimeDelay,
  isOntimeEvent,
} from 'ontime-types';
import { MILLIS_PER_MINUTE, dayInMs, getDelayedStart } from 'ontime-utils';

import {
  makeOntimeDelay,
  makeOntimeEvent,
  makeOntimeGroup,
  makeOntimeMilestone,
  makeRundown,
} from '../__mocks__/rundown.mocks.js';
import { processRundown, rundownMutation } from '../rundown.dao.js';

const minutes = (value: number) => value * MILLIS_PER_MINUTE;

/** Loads a rundown as Ontime does, every commit processes it */
function process(rundown: Rundown): Rundown {
  const { entries, order, flatEntryOrder } = processRundown(rundown, []);
  return { ...rundown, entries, order, flatOrder: flatEntryOrder };
}

function makePermanent(rundown: Rundown, delayId: string): Rundown {
  const changed = structuredClone(rundown);
  const delay = changed.entries[delayId] as OntimeDelay;
  rundownMutation.applyDelay(changed, delay);
  rundownMutation.remove(changed, delay);
  return process(changed);
}

function getPlayableEvents(rundown: Rundown) {
  return rundown.flatOrder
    .map((id) => rundown.entries[id])
    .filter(isOntimeEvent)
    .filter(({ skip }) => !skip);
}

function getPlanned(rundown: Rundown, id: string) {
  return (rundown.entries[id] as OntimeEvent).timeStart;
}

/** What the crew was told: when each event starts, and how long it runs, and its deadline */
function getAnnounced(rundown: Rundown): { id: string; start: number; runs: number; deadline?: number }[] {
  return getPlayableEvents(rundown).map((event) => {
    const start = (getDelayedStart(event) + dayInMs) % dayInMs;
    if (!event.countToEnd) return { id: event.id, start, runs: event.duration };
    return { id: event.id, start, runs: event.duration - event.delay, deadline: event.timeEnd };
  });
}

describe('a gap absorbs a delay up to its length', () => {
  const previous = { id: 'previous', timeStart: 0, timeEnd: minutes(10), duration: minutes(10) };
  const delay = (id: string, value: number) => makeOntimeDelay({ id, duration: minutes(value) });

  it.each<{ name: string; between: OntimeEntry[]; expected: number }>([
    { name: 'a delay', between: [delay('a', 8)], expected: 3 },
    { name: 'a milestone after the delay', between: [delay('a', 8), makeOntimeMilestone({})], expected: 3 },
    { name: 'two delays, added up first', between: [delay('a', 3), delay('b', 8)], expected: 6 },
    {
      name: 'a skipped event after the delay',
      between: [
        delay('a', 8),
        makeOntimeEvent({ id: 'skipped', skip: true, timeStart: minutes(10), duration: minutes(5) }),
      ],
      expected: 3,
    },
    { name: 'a delay as long as the gap', between: [delay('a', 5)], expected: 0 },
    { name: 'a delay shorter than the gap', between: [delay('a', 3)], expected: 0 },
    { name: 'a delay which starts earlier', between: [delay('a', -3)], expected: -3 },
    { name: 'delays which add up to on plan', between: [delay('a', 3), delay('b', -3)], expected: 0 },
  ])('$name', ({ between, expected }) => {
    // the event has a 5 minute gap, the last one has none
    const event = { id: 'event', timeStart: minutes(15), timeEnd: minutes(25), duration: minutes(10) };
    const last = { id: 'last', timeStart: minutes(25), timeEnd: minutes(35), duration: minutes(10), linkStart: true };
    const list = [makeOntimeEvent(previous), ...between, makeOntimeEvent(event), makeOntimeEvent(last)];
    const entries = Object.fromEntries(list.map((entry) => [entry.id, entry]));

    const flat = process(makeRundown({ entries, order: list.map(({ id }) => id) }));
    expect(flat.entries.event).toMatchObject({ gap: minutes(5), delay: minutes(expected) });
    expect(flat.entries.last).toMatchObject({ delay: minutes(expected) });

    // in a group which starts after the gap
    const group = makeOntimeGroup({ id: 'group', entries: ['event', 'last'] });
    const order = ['previous', ...between.map(({ id }) => id), 'group'];
    const grouped = process(makeRundown({ entries: { ...entries, group }, order }));
    expect(grouped.entries.event).toMatchObject({ gap: minutes(5), delay: minutes(expected) });
  });
});

/** Repeatable random numbers, so that a failing rundown can be found again by its seed */
function makeRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** @param isPlain only late delays, in a rundown without overlaps, deadlines, empty events or midnight */
function makeRandomRundown(seed: number, isPlain = false): Rundown {
  const random = makeRandom(seed);
  const pick = <T>(options: T[]): T => options[Math.floor(random() * options.length)];

  const entries: Rundown['entries'] = {};
  const order: string[] = [];
  let group: string[] | null = null;
  let nextStart = minutes(isPlain ? 600 : pick([0, 5, 600, 23 * 60 + 30]));

  for (let i = 0; i < 14; i++) {
    const id = String(i);
    const kind = pick(['event', 'event', 'event', 'delay', 'delay', 'milestone', 'group', 'end-group']);
    if (kind === 'end-group') {
      group = null;
      continue;
    }
    if (kind === 'group') {
      group = [];
      entries[id] = makeOntimeGroup({ id, entries: group });
      order.push(id);
      continue;
    }

    (group ?? order).push(id);
    if (kind === 'delay')
      entries[id] = makeOntimeDelay({ id, duration: minutes(pick(isPlain ? [3, 8, 20] : [-12, -5, -2, 3, 5, 8, 20])) });
    if (kind === 'milestone') entries[id] = makeOntimeMilestone({ id });
    if (kind === 'event') {
      const linkStart = random() < 0.4;
      const timeStart =
        (nextStart + (linkStart ? 0 : minutes(pick(isPlain ? [0, 5, 15, 40] : [0, 0, 5, 15, 40, -3]))) + dayInMs) %
        dayInMs;
      const duration = minutes(pick(isPlain ? [5, 10, 30] : [0, 5, 10, 30]));
      const timeEnd = (timeStart + duration) % dayInMs;
      const skip = random() < 0.2;
      entries[id] = makeOntimeEvent({
        id,
        timeStart,
        timeEnd,
        duration,
        linkStart,
        skip,
        countToEnd: !isPlain && random() < 0.2,
      });
      if (!skip) nextStart = timeEnd;
    }
  }

  return process(makeRundown({ entries, order }));
}

describe('delays in any rundown', () => {
  const seeds = Array.from({ length: 400 }, (_, seed) => seed);

  it('a skipped event changes nothing for the others', () => {
    for (const seed of seeds) {
      const rundown = makeRandomRundown(seed);
      const withoutSkipped = structuredClone(rundown);
      for (const entry of Object.values(rundown.entries)) {
        if (isOntimeEvent(entry) && entry.skip) rundownMutation.remove(withoutSkipped, entry);
      }
      expect(getPlayableEvents(process(withoutSkipped)), `seed ${seed}`).toEqual(getPlayableEvents(rundown));
    }
  });

  it.each([
    { name: 'or leaves the event on its plan', isPlain: false },
    { name: 'always with only late delays in a plain rundown', isPlain: true },
  ])('making the delays permanent, in any order, keeps every announced start, $name', ({ isPlain }) => {
    for (const seed of seeds) {
      const random = makeRandom(seed);
      let rundown = makeRandomRundown(seed, isPlain);
      const delayIds = rundown.flatOrder.filter((id) => isOntimeDelay(rundown.entries[id]));

      while (delayIds.length > 0) {
        const [delayId] = delayIds.splice(Math.floor(random() * delayIds.length), 1);
        const before = rundown;
        rundown = makePermanent(rundown, delayId);

        const announced = getAnnounced(before);
        for (const [index, event] of getAnnounced(rundown).entries()) {
          const isOnPlan = getPlanned(rundown, event.id) === getPlanned(before, event.id);
          if (!isPlain && isOnPlan) expect(event.deadline).toBe(announced[index].deadline);
          else expect(event, `seed ${seed}, delay ${delayId}`).toEqual(announced[index]);
        }
      }
    }
  });
});

describe('making a delay permanent', () => {
  /** 10 minute events from 10:00, back to back, and the last one after a 5 minute gap */
  function makeShow(delays: Record<string, number>, patch: Record<string, Partial<OntimeEvent>> = {}) {
    const starts: Record<string, number> = { first: 600, second: 610, third: 620, last: 635 };
    const order = ['first', 'early', 'second', 'middle', 'third', 'late', 'last'];
    const list = order.flatMap((id): OntimeEntry[] => {
      if (!(id in starts)) return id in delays ? [makeOntimeDelay({ id, duration: minutes(delays[id]) })] : [];
      const times = { timeStart: minutes(starts[id]), timeEnd: minutes(starts[id] + 10), duration: minutes(10) };
      return [makeOntimeEvent({ id, ...times, linkStart: id === 'second' || id === 'third', ...patch[id] })];
    });
    const entries = Object.fromEntries(list.map((entry) => [entry.id, entry]));
    return process(makeRundown({ entries, order: list.map(({ id }) => id) }));
  }

  const getStarts = (rundown: Rundown) =>
    getPlayableEvents(rundown).map((event) => event.timeStart / MILLIS_PER_MINUTE);

  it('moves the event linked over a skipped one', () => {
    const rundown = makePermanent(makeShow({ early: 8 }, { second: { skip: true } }), 'early');
    expect(rundown.entries.third).toMatchObject({ timeStart: minutes(618), delay: 0, linkStart: false });
  });

  it('keeps the start of an event which an earlier delay also moves', () => {
    // the gap takes 5 of the 11 minutes. With the last start planned, its longer gap absorbs the earlier delay
    const rundown = makePermanent(makeShow({ early: 3, late: 8 }), 'late');
    expect(getStarts(rundown)).toEqual([600, 610, 620, 641]);
    expect(rundown.entries.last).toMatchObject({ delay: 0 });
    expect(getStarts(makePermanent(rundown, 'early'))).toEqual([600, 613, 623, 641]);
  });

  it('leaves an event on its plan when it was announced before the one above it', () => {
    // the second event is announced at 10:25, the third is back on plan at 10:20
    const rundown = makeShow({ early: 15, middle: -15 });
    const middleFirst = makePermanent(rundown, 'middle');
    expect(getStarts(middleFirst)).toEqual([600, 610, 620, 635]);
    expect(middleFirst.entries.third).toMatchObject({ delay: minutes(15), dayOffset: 0 });
    expect(getStarts(makePermanent(middleFirst, 'early'))).toEqual([600, 625, 635, 645]);
  });

  it('never plans an event on the next day', () => {
    // announced at 10:05, which is free on the next day only
    const rundown = makePermanent(makeShow({ early: 15, middle: -30 }), 'middle');
    expect(getStarts(rundown)).toEqual([600, 610, 620, 635]);
    expect(rundown.entries.third).toMatchObject({ dayOffset: 0 });
  });

  it('keeps the plan of an event which another delay does not move', () => {
    // the gap before the second event absorbs the early delay
    const times = { timeStart: minutes(613), timeEnd: minutes(620), duration: minutes(7), linkStart: false };
    const rundown = makePermanent(makeShow({ early: 3, middle: 8 }, { second: times }), 'middle');
    expect(getStarts(rundown)).toEqual([600, 613, 628, 638]);
  });

  it('leaves a count to end event on its plan when it would start past its deadline', () => {
    // announced 2 minutes earlier. Planned 8 minutes later, it would have to pass its deadline
    const patch = { countToEnd: true, timeStart: minutes(620), timeEnd: minutes(625), duration: minutes(5) };
    const rundown = makePermanent(makeShow({ early: -10, middle: 8 }, { third: patch }), 'middle');
    expect(rundown.entries.third).toMatchObject(patch);
  });

  it('keeps the start of the event after one which moves to before midnight', () => {
    const cue = { timeStart: 0, timeEnd: 0, duration: 0 };
    const entries = {
      delay: makeOntimeDelay({ id: 'delay', duration: minutes(-5) }),
      cue: makeOntimeEvent({ id: 'cue', ...cue }),
      show: makeOntimeEvent({ id: 'show', timeStart: minutes(600), timeEnd: minutes(610), duration: minutes(10) }),
    };
    const rundown = makePermanent(process(makeRundown({ entries, order: ['delay', 'cue', 'show'] })), 'delay');
    expect(getStarts(rundown)).toEqual([1435, 595]);
  });
});
