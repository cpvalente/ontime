import type { OntimeDelay, OntimeEntry, OntimeEvent, OntimeGroup } from 'ontime-types';
import { SupportedEntry } from 'ontime-types';

import { getLinksToLoaded } from './getLinksToLoaded.js';

function event(id: string, patch: Partial<OntimeEvent> = {}): OntimeEvent {
  return {
    id,
    type: SupportedEntry.Event,
    parent: null,
    timeStart: 0,
    duration: 10,
    dayOffset: 0,
    gap: 0,
    skip: false,
    linkStart: false,
    countToEnd: false,
    ...patch,
  } as OntimeEvent;
}

function walk(list: OntimeEntry[], loadedId: string | null) {
  const entries = Object.fromEntries(list.map((entry) => [entry.id, entry]));
  return Object.fromEntries(getLinksToLoaded(entries, Object.keys(entries), loadedId));
}

describe('getLinksToLoaded()', () => {
  it('follows the link chain and accumulates gaps after the loaded event', () => {
    const result = walk(
      [
        event('before', { gap: 100 }),
        event('loaded', { gap: 100 }),
        event('linked', { linkStart: true }),
        event('unlinked', { gap: 5 }),
        event('relinked', { gap: 3, linkStart: true }),
      ],
      'loaded',
    );

    expect(result).toStrictEqual({
      loaded: { totalGap: 0, overlapPush: 0, isLinkedToLoaded: true },
      linked: { totalGap: 0, overlapPush: 0, isLinkedToLoaded: true },
      unlinked: { totalGap: 5, overlapPush: 0, isLinkedToLoaded: false },
      relinked: { totalGap: 8, overlapPush: 0, isLinkedToLoaded: false },
    });
  });

  it('passes over skipped events, delays and groups', () => {
    const result = walk(
      [
        event('loaded'),
        event('skipped', { skip: true, gap: 50 }),
        { id: 'group', type: SupportedEntry.Group, entries: ['nested'] } as unknown as OntimeGroup,
        { id: 'delay', type: SupportedEntry.Delay, parent: null, duration: 0 } as OntimeDelay,
        event('nested', { parent: 'group', linkStart: true, gap: 0 }),
      ],
      'loaded',
    );

    expect(result).toStrictEqual({
      loaded: { totalGap: 0, overlapPush: 0, isLinkedToLoaded: true },
      nested: { totalGap: 0, overlapPush: 0, isLinkedToLoaded: true },
    });
  });

  it('breaks the chain after a countToEnd event and gives its duration back as gap', () => {
    const result = walk(
      [
        event('loaded'),
        event('countToEnd', { linkStart: true, countToEnd: true, duration: 10 }),
        event('next', { linkStart: true }),
        event('later', { linkStart: true, gap: 5 }),
      ],
      'loaded',
    );

    expect(result).toMatchObject({
      countToEnd: { totalGap: 0, isLinkedToLoaded: true },
      next: { totalGap: 10, isLinkedToLoaded: false },
      later: { totalGap: 15, isLinkedToLoaded: false },
    });
  });

  it('measures gaps between delayed times, a delay uses up the gap after it', () => {
    // the delay of 10 is used up by the gap, so the next event keeps its planned time
    const result = walk(
      [event('loaded', { delay: 10 }), event('next', { gap: 10, delay: 0 }), event('later', { gap: 5, delay: 0 })],
      'loaded',
    );

    expect(result).toMatchObject({
      next: { totalGap: 0 },
      later: { totalGap: 5 },
    });
  });

  it('gives back only the part of a countToEnd duration which a delay did not use', () => {
    const result = walk(
      [
        event('loaded', { delay: 10 }),
        event('countToEnd', { linkStart: true, countToEnd: true, duration: 30, delay: 10 }),
        event('next', { linkStart: true, delay: 0 }),
      ],
      'loaded',
    );

    expect(result).toMatchObject({
      countToEnd: { totalGap: 0 },
      next: { totalGap: 20, isLinkedToLoaded: false },
    });
  });

  it('keeps the chain after a loaded countToEnd event', () => {
    const result = walk([event('loaded', { countToEnd: true }), event('next', { linkStart: true })], 'loaded');

    expect(result.next).toStrictEqual({ totalGap: 0, overlapPush: 0, isLinkedToLoaded: true });
  });

  it('walks downstream of a loaded event which is skipped', () => {
    const result = walk([event('loaded', { skip: true }), event('next', { linkStart: true, gap: 5 })], 'loaded');

    expect(result).toStrictEqual({
      loaded: { totalGap: 0, overlapPush: 0, isLinkedToLoaded: true },
      next: { totalGap: 5, overlapPush: 0, isLinkedToLoaded: true },
    });
  });

  it('walks every event without links when nothing is loaded', () => {
    const result = walk([event('a', { gap: 2 }), event('b', { linkStart: true, gap: 3 })], null);

    expect(result).toStrictEqual({
      a: { totalGap: 2, overlapPush: 0, isLinkedToLoaded: false },
      b: { totalGap: 5, overlapPush: 0, isLinkedToLoaded: false },
    });
  });

  it('returns nothing when the loaded event is not in the order', () => {
    expect(walk([event('a')], 'missing')).toStrictEqual({});
  });

  it('a gap does not make up for an overlap after it', () => {
    const result = walk(
      [
        event('loaded', { timeStart: 0 }),
        event('afterGap', { timeStart: 20, duration: 15, gap: 10 }),
        event('overlaps', { timeStart: 30, gap: -5 }),
        event('recovers', { timeStart: 43, gap: 3 }),
        event('onTime', { timeStart: 60, gap: 7 }),
      ],
      'loaded',
    );

    expect(result).toMatchObject({
      afterGap: { totalGap: 10, overlapPush: 0 },
      overlaps: { totalGap: 5, overlapPush: 5 },
      recovers: { totalGap: 8, overlapPush: 2 },
      onTime: { totalGap: 15, overlapPush: 0 },
    });
  });

  it('leaves an overlap with the chain to the offset', () => {
    const result = walk([event('loaded'), event('overlaps', { timeStart: 5, gap: -5 })], 'loaded');

    expect(result.overlaps).toStrictEqual({ totalGap: -5, overlapPush: 0, isLinkedToLoaded: false });
  });

  it('pushes an event which overlaps the deadline of a countToEnd event', () => {
    const result = walk(
      [
        event('loaded'),
        event('countToEnd', { timeStart: 10, duration: 30, linkStart: true, countToEnd: true }),
        event('next', { timeStart: 35, gap: -5 }),
      ],
      'loaded',
    );

    expect(result.next).toStrictEqual({ totalGap: 25, overlapPush: 5, isLinkedToLoaded: false });
  });

  it('measures the gap after a contained event from its own end', () => {
    // gaps are stored from the latest end, here that of the long event
    const result = walk(
      [
        event('loaded', { timeStart: 0 }),
        event('long', { timeStart: 20, duration: 20, gap: 10 }),
        event('contained', { timeStart: 30, duration: 5, gap: -10 }),
        event('next', { timeStart: 45, gap: 5 }),
      ],
      'loaded',
    );

    expect(result).toMatchObject({
      contained: { totalGap: 0, overlapPush: 10 },
      next: { totalGap: 10, overlapPush: 0 },
    });
  });
});
