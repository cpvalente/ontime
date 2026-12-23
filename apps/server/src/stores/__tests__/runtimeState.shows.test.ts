import { Duration, Instant, OntimeEntry, PlayableEvent, Rundown } from 'ontime-types';
import {
  MILLIS_PER_HOUR,
  MILLIS_PER_MINUTE,
  createEvent,
  dayInMs,
  getExpectedEnd,
  getExpectedStart,
  getLinksToLoaded,
  getScheduleShift,
} from 'ontime-utils';

import { makeOntimeDelay, makeRundown } from '../../api-data/rundown/__mocks__/rundown.mocks.js';
import { processRundown } from '../../api-data/rundown/rundown.dao.js';
import type { RundownMetadata } from '../../api-data/rundown/rundown.types.js';
import {
  addTime,
  clearState,
  getState,
  load,
  pause,
  resetOffset,
  roll,
  rollNext,
  start,
  update,
  updateRundownData,
} from '../runtimeState.js';

/**
 * Rules which hold for any show, checked against generated ones
 * The seeds make every run the same, a failure names the seed of the show
 */

const minute = MILLIS_PER_MINUTE;
const midnight = new Date(2026, 0, 10).getTime();
const morning = 8 * MILLIS_PER_HOUR;
const lateEvening = 23.25 * MILLIS_PER_HOUR;

type ShowOptions = {
  delays?: 'positive' | 'any';
  resets?: boolean;
  noCountToEnd?: boolean;
};
type ShowEvent = { id: string; start: number; duration: number; linkStart: boolean; countToEnd: boolean };
type ShowDelay = { id: string; delay: number };
type Command = { after: number; type: 'wait' | 'pause' | 'resume' | 'addTime' | 'next' | 'resetOffset'; time: number };
type Show = { entries: (ShowEvent | ShowDelay)[]; commands: Command[]; startLate: number };

/** seeded random numbers, mulberry32 */
function makeRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** a show of 3 to 6 events, with times counted from its start */
function makeShow(seed: number, options: ShowOptions): Show {
  const random = makeRandom(seed);
  const pick = (count: number) => Math.floor(random() * count);

  const entries: Show['entries'] = [];
  let previousEnd = 0;
  const eventCount = 3 + pick(4);
  for (let i = 0; i < eventCount; i++) {
    if (options.delays && random() < 0.25) {
      const earlier = options.delays === 'any' && random() < 0.3 ? 5 : 0;
      entries.push({ id: `delay-${i}`, delay: (pick(5) - earlier) * 5 * minute });
    }

    const follows = i === 0 ? 'unlinked' : (['linked', 'unlinked', 'gap', 'overlap'] as const)[pick(4)];
    let eventStart = previousEnd;
    if (follows === 'gap') eventStart += (1 + pick(6)) * 5 * minute;
    if (follows === 'overlap') eventStart -= 5 * minute;
    const duration = (2 + pick(8)) * 5 * minute;
    const countToEnd = random() < 0.2 && !options.noCountToEnd;
    entries.push({ id: `event-${i}`, start: eventStart, duration, linkStart: follows === 'linked', countToEnd });
    previousEnd = eventStart + duration;
  }

  const types = [
    'wait',
    'wait',
    'pause',
    'resume',
    'addTime',
    'next',
    options.resets ? 'resetOffset' : 'wait',
  ] as const;
  const commands = Array.from({ length: 6 + pick(8) }, () => ({
    after: (1 + pick(25)) * minute + pick(60) * 1000,
    type: types[pick(types.length)],
    time: (pick(9) - 4) * 5 * minute || minute,
  }));

  return { entries, commands, startLate: (pick(9) - 4) * 5 * minute };
}

function toTimeOfDay(time: number): number {
  return ((time % dayInMs) + dayInMs) % dayInMs;
}

function buildRundown(show: Show, origin: number) {
  const entries: OntimeEntry[] = show.entries.map((entry) => {
    if ('delay' in entry) return makeOntimeDelay({ id: entry.id, duration: entry.delay });
    return createEvent({
      id: entry.id,
      timeStart: toTimeOfDay(origin + entry.start),
      timeEnd: toTimeOfDay(origin + entry.start + entry.duration),
      duration: entry.duration,
      linkStart: entry.linkStart,
      countToEnd: entry.countToEnd,
    }) as OntimeEntry;
  });
  const input = makeRundown({
    entries: Object.fromEntries(entries.map((entry) => [entry.id, entry])),
    order: entries.map(({ id }) => id),
  });
  const metadata = processRundown(input, []);
  updateRundownData(metadata);
  return { rundown: { ...input, entries: metadata.entries } as Rundown, metadata };
}

/** Ontime reads the day of an event from its start, so not every generated show keeps its days across midnight */
function hasPlannedDays(show: Show, rundown: Rundown, origin: number): boolean {
  return show.entries.every((entry) => {
    if ('delay' in entry) return true;
    const { dayOffset, timeStart } = rundown.entries[entry.id] as PlayableEvent;
    return dayOffset * dayInMs + timeStart === origin + entry.start;
  });
}

/** time until every event from the loaded one starts and ends, as clients calculate it */
function getTimesUntil(rundown: Rundown, metadata: RundownMetadata) {
  const { clock, eventNow, offset, rundown: runtimeRundown } = getState();
  const currentDay = runtimeRundown.currentDay ?? 0;
  const links = getLinksToLoaded(rundown.entries, metadata.playableEventOrder, eventNow?.id ?? null);
  const order = metadata.playableEventOrder;
  return order.slice(order.indexOf(eventNow?.id ?? '')).flatMap((id) => {
    const event = rundown.entries[id] as PlayableEvent;
    const link = links.get(id);
    if (!link) return [];
    const expectedStart = getExpectedStart(event, {
      ...link,
      currentDay,
      offset: offset.relative,
      scheduleShift: getScheduleShift(offset) as Duration,
    });
    const expectedEnd = getExpectedEnd(event, expectedStart, currentDay, id === eventNow?.id);
    return [{ id, start: expectedStart - clock, end: expectedEnd - clock }];
  });
}

type Step = { timesUntil: ReturnType<typeof getTimesUntil>; timer: unknown };

/** plays a show and collects what we would see after every command */
function playShow(show: Show, origin: number): { steps: Step[]; isPlanned: boolean } {
  clearState(midnight as Instant);
  const { rundown, metadata } = buildRundown(show, origin);
  const order = metadata.playableEventOrder;
  let now = midnight + origin + show.startLate;
  let playing = 0;
  const steps: Step[] = [];

  const startEvent = () => {
    load(rundown.entries[order[playing]] as PlayableEvent, rundown, metadata, now as Instant);
    start(now as Instant);
  };
  const collect = () => {
    update(now as Instant);
    const { eventNow, offset, timer } = getState();
    const { current, elapsed, phase, playback } = timer;
    steps.push({
      timesUntil: getTimesUntil(rundown, metadata),
      timer: {
        id: eventNow?.id,
        current,
        elapsed,
        phase,
        playback,
        absolute: offset.absolute,
        relative: offset.relative,
      },
    });
  };

  startEvent();
  collect();
  for (const { after, type, time } of show.commands) {
    now += after;
    const at = now as Instant;
    update(at);
    if (type === 'pause') pause(at);
    if (type === 'resume') start(at);
    if (type === 'addTime') addTime(time, at);
    if (type === 'resetOffset') resetOffset();
    if (type === 'next' && playing < order.length - 1) {
      playing++;
      startEvent();
    }
    collect();
  }
  return { steps, isPlanned: hasPlannedDays(show, rundown, origin) };
}

/** the seeds of the shows which break a rule */
function findShows(options: ShowOptions, breaksRule: (show: Show) => boolean): number[] {
  const seeds = Array.from({ length: 600 }, (_, index) => index + 1);
  return seeds.filter((seed) => breaksRule(makeShow(seed, options)));
}

function changesAcrossMidnight(show: Show): boolean {
  const day = playShow(show, morning);
  const night = playShow(show, lateEvening);
  if (!night.isPlanned) return false;
  return JSON.stringify(day.steps) !== JSON.stringify(night.steps);
}

function movesDays(show: Show): boolean {
  const { rundown } = buildRundown(show, lateEvening);
  return !hasPlannedDays(show, rundown, lateEvening);
}

function overlapsItsOwnTimes(show: Show): boolean {
  return playShow(show, morning).steps.some(({ timesUntil }) =>
    timesUntil.some(({ start: timeUntil }, index) => index > 0 && timeUntil < timesUntil[index - 1].end),
  );
}

describe('a show plays the same in the morning and across midnight', () => {
  it('with gaps, links, overlaps and count to end', () => {
    expect(findShows({}, changesAcrossMidnight)).toEqual([]);
  });

  it('with delays', () => {
    expect(findShows({ delays: 'positive' }, changesAcrossMidnight)).toEqual([]);
  });

  it.fails('with delays which move events before midnight', () => {
    expect(findShows({ delays: 'any' }, changesAcrossMidnight)).toEqual([]);
  });

  it.fails('with offset resets', () => {
    expect(findShows({ resets: true }, changesAcrossMidnight)).toEqual([]);
  });

  it.fails('and keeps its overlaps on the same day', () => {
    expect(findShows({}, movesDays)).toEqual([]);
  });
});

describe('no event is expected before the one ahead of it ends', () => {
  it('with gaps, links, overlaps and count to end', () => {
    expect(findShows({}, overlapsItsOwnTimes)).toEqual([]);
  });

  // an overlap which only a delay creates is not counted for linked events
  it.fails('with delays', () => {
    expect(findShows({ delays: 'positive' }, overlapsItsOwnTimes)).toEqual([]);
  });

  // count to end events ahead of us do not move with a reset
  it.fails('with offset resets', () => {
    expect(findShows({ resets: true }, overlapsItsOwnTimes)).toEqual([]);
  });
});

/** rolls through a show, true if an event starts at another time than was expected when the first one started */
function rollsOffSchedule(show: Show, timeGiven: number): boolean {
  clearState(midnight as Instant);
  const { rundown, metadata } = buildRundown(show, morning);
  const order = metadata.playableEventOrder;
  const first = rundown.entries[order[0]] as PlayableEvent;
  const rollStart = midnight + morning + first.delay + minute;
  let now = rollStart;
  roll(rundown, metadata, now as Instant);
  update(now as Instant);
  if (getState().eventNow?.id !== first.id) return false;
  if (timeGiven !== 0) addTime(timeGiven, now as Instant);
  update(now as Instant);
  const expected = new Map(getTimesUntil(rundown, metadata).map(({ id, start: timeUntil }) => [id, timeUntil]));

  const started = new Set([first.id]);
  while (started.size < order.length && now < rollStart + dayInMs / 2) {
    now += minute / 2;
    const at = now as Instant;
    const { hasSecondaryTimerFinished, hasTimerFinished, finishedAt } = update(at);
    let result: ReturnType<typeof roll> | null = null;
    if (hasSecondaryTimerFinished) result = roll(rundown, metadata, at);
    else if (hasTimerFinished) result = rollNext(rundown, metadata, at, finishedAt);
    if (result?.type !== 'start') continue;
    if (started.has(result.eventId)) break;
    started.add(result.eventId);
    if (expected.get(result.eventId) !== result.startsAt - rollStart) return true;
  }
  return false;
}

describe('roll starts events when they are expected', () => {
  it.each([
    ['on time', 0],
    ['late', 7 * minute],
  ])('when it runs %s', (_name, timeGiven) => {
    expect(findShows({ noCountToEnd: true }, (show) => rollsOffSchedule(show, timeGiven))).toEqual([]);
  });

  // roll never starts a linked event ahead of its schedule, the expected times say it does
  it.fails('when it runs early', () => {
    expect(findShows({ noCountToEnd: true }, (show) => rollsOffSchedule(show, -4 * minute))).toEqual([]);
  });
});
