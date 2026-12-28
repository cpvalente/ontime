import { OntimeEvent, OntimeGroup, PlayableEvent, SupportedEntry, TimeStrategy } from 'ontime-types';

import { dayInMs, MILLIS_PER_MINUTE as min } from '../date-utils/conversionUtils.js';
import { getGroupFitDuration } from './getGroupFitDuration.js';
import { getGroupSpan } from './getGroupSpan.js';
import { placeEvent, startPosition } from './placeEvent.js';

type TestEvent = [id: string, start: number, end: number, patch?: Partial<OntimeEvent>];

/** Fits an event of a group with the given times, all in minutes */
function fit(eventId: string, target: number | null, events: TestEvent[], after: TestEvent[] = []) {
  let position = startPosition;
  const entries: Record<string, OntimeEvent> = {};
  for (const [id, start, end, patch] of [...events, ...after]) {
    const event = {
      id,
      type: SupportedEntry.Event,
      timeStart: start * min,
      timeEnd: (end * min) % dayInMs,
      duration: (end - start) * min,
      dayOffset: 0,
      timeStrategy: TimeStrategy.LockDuration,
      ...patch,
    } as OntimeEvent;
    if (!event.skip) position = placeEvent(position, event as PlayableEvent);
    entries[id] = event;
  }
  const groupEntries = events.map(([id]) => id);
  const playable = groupEntries.map((id) => entries[id]).filter((event): event is PlayableEvent => !event.skip);
  const group = {
    entries: groupEntries,
    duration: getGroupSpan(playable).duration,
    targetDuration: target === null ? null : target * min,
  } as OntimeGroup;
  const result = getGroupFitDuration(eventId, group, entries, Object.keys(entries));
  return result === null ? null : result / min;
}

const linked = { linkStart: true };

describe('getGroupFitDuration()', () => {
  it('has nothing to do without a target, or when it is met', () => {
    expect(fit('a', null, [['a', 0, 30]])).toBeNull();
    expect(fit('a', 30, [['a', 0, 30]])).toBeNull();
  });

  it('changes the last event by what the group is missing or has too much', () => {
    expect(
      fit('b', 90, [
        ['a', 0, 30],
        ['b', 30, 60],
      ]),
    ).toBe(60);
    expect(
      fit('b', 50, [
        ['a', 0, 30],
        ['b', 30, 60],
      ]),
    ).toBe(20);
  });

  it('changes an earlier event when the ones after it follow', () => {
    expect(
      fit('a', 90, [
        ['a', 0, 30],
        ['b', 30, 60, linked],
        ['c', 60, 70, linked],
      ]),
    ).toBe(50);
  });

  it.each([
    ['is not linked', {}],
    ['has a locked end', { linkStart: true, timeStrategy: TimeStrategy.LockEnd }],
  ])('leaves an earlier event alone when the one after it %s', (_, patch) => {
    expect(
      fit('a', 90, [
        ['a', 0, 30],
        ['b', 30, 60, patch],
      ]),
    ).toBeNull();
  });

  it('only changes the event which ends last when one is inside another', () => {
    expect(
      fit('b', 180, [
        ['a', 0, 120],
        ['b', 30, 60],
      ]),
    ).toBeNull();
    expect(
      fit('a', 180, [
        ['a', 0, 120],
        ['b', 30, 60],
      ]),
    ).toBe(180);
  });

  it('does nothing when another event ends after the target', () => {
    expect(
      fit('b', 60, [
        ['a', 0, 90],
        ['b', 80, 120],
      ]),
    ).toBeNull();
  });

  it('does not reach the target with a duration below 0 or over a day', () => {
    expect(
      fit('b', 20, [
        ['a', 0, 30],
        ['b', 30, 40, linked],
      ]),
    ).toBeNull();
    expect(fit('a', 1500, [['a', 0, 30]])).toBeNull();
  });

  it('ignores skipped events', () => {
    expect(
      fit('a', 60, [
        ['a', 0, 30],
        ['b', 30, 90, { skip: true }],
      ]),
    ).toBe(60);
    expect(
      fit('b', 60, [
        ['a', 0, 30],
        ['b', 30, 90, { skip: true }],
      ]),
    ).toBeNull();
  });

  it('does not move another event to the next day', () => {
    const start: TestEvent[] = [
      ['a', 600, 630],
      ['b', 630, 660, linked],
    ];
    const inside: TestEvent = ['c', 640, 650];
    expect(fit('a', 90, [...start, inside])).toBeNull();
    expect(fit('a', 90, start, [inside])).toBeNull();
    expect(fit('a', 90, start)).toBe(60);
  });

  it('keeps the deadline of a count to end event', () => {
    expect(fit('a', 60, [['a', 0, 30, { countToEnd: true }]])).toBeNull();
  });
});
