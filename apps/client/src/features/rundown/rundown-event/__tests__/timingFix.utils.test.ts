import { OntimeEvent, PlayableEvent, SupportedEntry, TimeStrategy } from 'ontime-types';
import { dayInMs, MILLIS_PER_MINUTE as min, placeEvent, startPosition } from 'ontime-utils';

import { getTimingFixes, noFixes } from '../timingFix.utils';

type TestEvent = [id: string, start: number, end: number, patch?: Partial<OntimeEvent>];

/** The fixes before an event of a rundown with the given times, in minutes */
function getFixes(id: string, events: TestEvent[], loadedId: string | null = null) {
  let position = startPosition;
  const entries: Record<string, OntimeEvent> = {};
  for (const [eventId, start, end, patch] of events) {
    const event = {
      id: eventId,
      type: SupportedEntry.Event,
      timeStart: start * min,
      timeEnd: (end * min) % dayInMs,
      duration: (end - start) * min,
      gap: 0,
      dayOffset: position.previousEvent?.dayOffset ?? 0,
      timeStrategy: TimeStrategy.LockDuration,
      ...patch,
    } as OntimeEvent;
    if (!event.skip) position = placeEvent(position, event as PlayableEvent);
    entries[eventId] = event;
  }
  return getTimingFixes(id, entries, Object.keys(entries), loadedId);
}

const linked = { linkStart: true };

describe('getTimingFixes()', () => {
  it('closes a gap by extending the event before, or by starting earlier with or without a link', () => {
    const { start, link, resizePrevious } = getFixes('b', [
      ['a', 0, 20],
      ['b', 30, 40],
    ]);
    expect(resizePrevious).toMatchObject({ id: 'a', timeEnd: 30 * min, duration: 30 * min });
    expect(start).toMatchObject({ id: 'b', timeStart: 20 * min, duration: 10 * min, linkStart: false });
    expect(link).toEqual({ ...start, linkStart: true });
  });

  it('removes an overlap by shortening the event before, or by starting later', () => {
    const { start, link, resizePrevious } = getFixes('b', [
      ['a', 0, 40],
      ['b', 35, 65],
    ]);
    expect(resizePrevious).toMatchObject({ id: 'a', duration: 35 * min });
    expect(start).toMatchObject({ id: 'b', timeStart: 40 * min, duration: 30 * min });
    expect(link).not.toBeNull();
  });

  it('starts at the event which ends last, which a link or the event right before cannot reach', () => {
    const { start, link, resizePrevious } = getFixes('c', [
      ['a', 0, 45],
      ['b', 5, 20],
      ['c', 25, 55],
    ]);
    expect(start).toMatchObject({ timeStart: 45 * min, linkStart: false });
    expect(link).toBeNull();
    expect(resizePrevious).toBeNull();
  });

  it('does not shorten the event before when another one still overlaps', () => {
    const { start, resizePrevious } = getFixes('c', [
      ['a', 0, 60],
      ['b', 30, 90],
      ['c', 45, 100],
    ]);
    expect(resizePrevious).toBeNull();
    expect(start).not.toBeNull();
  });

  it('does not cut an event which goes on after this one has ended', () => {
    expect(
      getFixes('b', [
        ['a', 0, 45],
        ['b', 5, 20],
      ]).resizePrevious,
    ).toBeNull();
  });

  it('extends over a skipped event, and names the one which changes', () => {
    const { resizePrevious, previousName } = getFixes('c', [
      ['z', 0, 0, { skip: true }],
      ['a', 0, 20, { title: 'Welcome' }],
      ['b', 20, 30, { skip: true }],
      ['c', 30, 40],
    ]);
    expect(resizePrevious).toMatchObject({ id: 'a' });
    expect(previousName).toBe('2 · Welcome');
  });

  describe('keeps every event on its day', () => {
    it.each<[string, TestEvent[], boolean]>([
      [
        'the next event would start before this one',
        [
          ['a', 0, 60],
          ['b', 40, 70],
          ['c', 55, 80],
        ],
        false,
      ],
      [
        'a linked event would pass the next one',
        [
          ['a', 0, 60],
          ['b', 40, 50],
          ['c', 50, 55, linked],
          ['d', 65, 90],
        ],
        false,
      ],
      [
        'a locked end stops the move',
        [
          ['a', 0, 60],
          ['b', 40, 50],
          ['c', 50, 90, { ...linked, timeStrategy: TimeStrategy.LockEnd }],
          ['d', 90, 95, linked],
          ['e', 92, 100],
        ],
        true,
      ],
      [
        'a cue without a duration has no day of its own',
        [
          ['a', 0, 20],
          ['b', 15, 30],
          ['c', 18, 18],
        ],
        true,
      ],
      [
        'the next day would join this one',
        [
          ['a', 360, 420],
          ['b', 540, 600],
          ['c', 480, 540],
        ],
        false,
      ],
    ])('when %s', (_, events, isOffered) => {
      expect(getFixes('b', events).start !== null).toBe(isOffered);
    });

    it('and has no fixes for the first event of a day', () => {
      expect(
        getFixes('b', [
          ['a', 540, 600],
          ['b', 480, 500],
        ]),
      ).toEqual(noFixes);
    });
  });

  it('keeps the deadline of a count to end event, unless there is no time left', () => {
    const countToEnd = { countToEnd: true };
    const { start } = getFixes('b', [
      ['a', 0, 20],
      ['b', 30, 50, countToEnd],
    ]);
    expect(start).toMatchObject({ timeStart: 20 * min, timeEnd: 50 * min, duration: 30 * min });
    expect(
      getFixes('b', [
        ['a', 0, 60],
        ['b', 30, 50, countToEnd],
      ]),
    ).toMatchObject({ resizePrevious: null, start: null, link: null });
  });

  it('does not move the deadline of the events around it', () => {
    const countToEnd = { countToEnd: true };
    const { start } = getFixes('b', [
      ['a', 0, 20],
      ['b', 30, 40],
      ['c', 40, 60, { ...linked, ...countToEnd }],
    ]);
    expect(start).toBeNull();
    const { resizePrevious } = getFixes('b', [
      ['a', 0, 20, countToEnd],
      ['b', 30, 40],
    ]);
    expect(resizePrevious).toBeNull();
  });

  it('does not extend the event before to a whole day', () => {
    const { resizePrevious } = getFixes('b', [
      ['a', 1320, 1560],
      ['b', 1320, 1380],
    ]);
    expect(resizePrevious).toBeNull();
  });

  it('does not move past the locked end of a linked event', () => {
    const lockedEnd = { ...linked, timeStrategy: TimeStrategy.LockEnd };
    const { start, link } = getFixes('b', [
      ['a', 0, 60],
      ['b', 40, 50],
      ['c', 50, 65, lockedEnd],
    ]);
    expect(start).toBeNull();
    expect(link).toBeNull();
  });

  it('does not change the running timer', () => {
    const { start, resizePrevious } = getFixes(
      'b',
      [
        ['a', 0, 40],
        ['b', 35, 65],
      ],
      'a',
    );
    expect(resizePrevious).toBeNull();
    expect(start).not.toBeNull();
  });
});
