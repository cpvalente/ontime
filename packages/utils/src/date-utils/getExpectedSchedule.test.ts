import { type Day, type OntimeEntry, Playback, type PlayableEvent } from 'ontime-types';

import { MILLIS_PER_MINUTE, dayInMs } from './conversionUtils.js';
import { getExpectedSchedule, getUpcomingEvents } from './getExpectedSchedule.js';

const at = (hours: number, minutes = 0) => (hours * 60 + minutes) * MILLIS_PER_MINUTE;

const event = (id: string, timeStart: number, duration: number, patch: Partial<PlayableEvent> = {}) =>
  ({
    id,
    type: 'event',
    timeStart,
    duration,
    dayOffset: 0 as Day,
    delay: 0,
    countToEnd: false,
    linkStart: false,
    ...patch,
  }) as PlayableEvent;

const linked = { linkStart: true };
const countToEnd = { countToEnd: true };

/** the expected start and end of the last event, once the loaded one, from 10:00 to 11:00, is this many minutes late */
function getLast(late: number, events: PlayableEvent[], loaded: Partial<PlayableEvent> = {}, resetAt = 0) {
  const upcoming = [event('loaded', at(10), at(1), loaded), ...events];
  const schedule = getExpectedSchedule(upcoming, {
    loadedId: 'loaded',
    currentDay: 0,
    playback: Playback.Play,
    absolute: late * MILLIS_PER_MINUTE,
    relative: (late - resetAt) * MILLIS_PER_MINUTE,
  });
  const { start, end } = schedule.get(upcoming[upcoming.length - 1].id)!;
  return [start, end];
}

describe('getExpectedSchedule()', () => {
  it.each<[string, number, PlayableEvent[], [start: number, end: number]]>([
    ['late, back to back', 10, [event('b', at(11), at(1))], [at(11, 10), at(12, 10)]],
    ['late, a gap absorbs it', 10, [event('b', at(11, 15), at(1))], [at(11, 15), at(12, 15)]],
    [
      'late, a delay uses it up',
      10,
      [event('b', at(11), at(1), { ...linked, delay: at(0, 10) })],
      [at(11, 10), at(12, 10)],
    ],
    ['on time, an overlap waits', 0, [event('b', at(10, 45), at(1))], [at(11), at(12)]],
    [
      'on time, a gap does not make up for an overlap after it',
      0,
      [event('b', at(12), at(1)), event('c', at(12, 30), at(1))],
      [at(13), at(14)],
    ],
    ['on time, after an event inside a longer one', 0, [event('b', at(10, 10), at(0, 10))], [at(11), at(11, 10)]],
    ['early, linked', -10, [event('b', at(11), at(1), linked)], [at(10, 50), at(11, 50)]],
    [
      'early, linked with a delay',
      -10,
      [event('b', at(11), at(1), { ...linked, delay: at(0, 5) })],
      [at(10, 55), at(11, 55)],
    ],
    [
      'on time, linked with a negative delay',
      0,
      [event('b', at(11), at(1), { ...linked, delay: -at(0, 5) })],
      [at(11), at(12)],
    ],
    ['early, not linked', -10, [event('b', at(11), at(1))], [at(11), at(12)]],
    [
      'early, linked to an event which counts to end',
      -10,
      [event('b', at(11), at(1), { ...linked, ...countToEnd }), event('c', at(12), at(1), linked)],
      [at(12), at(13)],
    ],
    ['late, count to end', 10, [event('b', at(11), at(1), countToEnd)], [at(11, 10), at(12)]],
    [
      'late, count to end which starts after its end',
      70,
      [event('b', at(11), at(1), countToEnd)],
      [at(12, 10), at(12, 10)],
    ],
    ['late, on the next day', 10, [event('b', at(9), at(1), { dayOffset: 1 as Day })], [at(33), at(34)]],
    [
      'late, count to end on the next day',
      10,
      [event('b', at(9), at(1), { ...countToEnd, dayOffset: 1 as Day })],
      [at(33), at(34)],
    ],
  ])('%s', (_, late, events, expected) => {
    expect(getLast(late, events)).toEqual(expected);
  });

  it('a delay inside linked events and an overlap after it both count', () => {
    const events = [event('b', at(11), at(1), { ...linked, delay: at(0, 10) }), event('c', at(11, 55), at(1))];
    expect(getLast(0, events)).toEqual([at(12, 10), at(13, 10)]);
  });

  it('a loaded count to end event ends later only by the time given to it', () => {
    expect(getLast(5, [], { ...countToEnd, delay: at(0, 20) })[1]).toBe(at(11, 5));
    const resetAt = 5;
    expect(getLast(5, [], countToEnd, resetAt)[1]).toBe(at(11, 5));
  });

  it('linked events start earlier when time is taken from a loaded count to end event', () => {
    expect(getLast(-10, [event('b', at(11), at(1), linked)], countToEnd)).toEqual([at(10, 50), at(11, 50)]);
  });

  it('an offset reset moves the plan, but not the end of a count to end event', () => {
    const late = 30;
    expect(getLast(late, [event('b', at(12), at(1))], {}, late)).toEqual([at(12, 30), at(13, 30)]);
    expect(getLast(late, [event('b', at(12), at(1), countToEnd)], {}, late)).toEqual([at(12, 30), at(13)]);
  });

  it('an event waits for the count to end event before it, also after an offset reset', () => {
    const events = [event('b', at(11), at(1), countToEnd), event('c', at(12, 5), at(1))];
    expect(getLast(45, events, {}, -10)).toEqual([at(12), at(13)]);
  });

  it('counts from midnight of the current day', () => {
    const upcoming = [event('loaded', at(1), at(1), { dayOffset: 1 as Day })];
    const state = { loadedId: 'loaded', playback: Playback.Play, absolute: 0, relative: 0 };
    expect(getExpectedSchedule(upcoming, { ...state, currentDay: 0 }).get('loaded')?.start).toBe(dayInMs + at(1));
    expect(getExpectedSchedule(upcoming, { ...state, currentDay: 1 }).get('loaded')?.start).toBe(at(1));
  });
});

describe('getUpcomingEvents()', () => {
  const entries = {
    before: event('before', 0, 1),
    loaded: event('loaded', 1, 1),
    delay: { id: 'delay', type: 'delay', duration: 1 } as OntimeEntry,
    skipped: event('skipped', 2, 1, { skip: true } as Partial<PlayableEvent>),
    after: event('after', 3, 1),
  };
  const order = Object.keys(entries);

  it.each([
    ['the loaded event and the playable ones after it', 'loaded', ['loaded', 'after']],
    ['every playable event when none is loaded', null, ['before', 'loaded', 'after']],
    ['nothing when the loaded event was deleted', 'deleted', []],
  ])('gives %s', (_, loadedId, expected) => {
    expect(getUpcomingEvents(entries, order, loadedId).map(({ id }) => id)).toEqual(expected);
  });
});
