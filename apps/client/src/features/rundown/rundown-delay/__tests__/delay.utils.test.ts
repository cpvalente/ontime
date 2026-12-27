import { OntimeEntry, SupportedEntry } from 'ontime-types';
import { MILLIS_PER_MINUTE, createEvent } from 'ontime-utils';

import { formatDelay, getDelayBefore, getDelayTarget, parseDelay } from '../delay.utils';

describe('parseDelay()', () => {
  it.each([
    ['10', 10 * MILLIS_PER_MINUTE],
    ['+5m', 5 * MILLIS_PER_MINUTE],
    ['-1h5m30s', -65.5 * MILLIS_PER_MINUTE],
    ['- 00:03:00', -3 * MILLIS_PER_MINUTE],
    ['-0', 0],
    ['', null],
    ['later', null],
  ])('reads %s', (value, expected) => {
    expect(parseDelay(value)).toBe(expected);
  });

  it.each([-65.5 * MILLIS_PER_MINUTE, 0, 90_000])('reads back what it shows for %s', (delay) => {
    expect(parseDelay(formatDelay(delay))).toBe(delay);
  });
});

describe('delays and their events', () => {
  const list: OntimeEntry[] = [
    createEvent({ id: 'first' })!,
    { id: 'delay', type: SupportedEntry.Delay, duration: 1, parent: null },
    { id: 'milestone', type: SupportedEntry.Milestone } as OntimeEntry,
    createEvent({ id: 'skipped', skip: true })!,
    createEvent({ id: 'second' })!,
    { id: 'last-delay', type: SupportedEntry.Delay, duration: 1, parent: null },
  ];
  const entries = Object.fromEntries(list.map((entry) => [entry.id, entry]));
  const order = list.map(({ id }) => id);

  it('finds the first event which a delay moves', () => {
    expect(getDelayTarget('delay', entries, order)).toBe(entries.second);
    expect(getDelayTarget('last-delay', entries, order)).toBeNull();
  });

  it('finds the delay before an event, not the one before another event', () => {
    expect(getDelayBefore('skipped', entries, order)).toBe(entries.delay);
    expect(getDelayBefore('second', entries, order)).toBeNull();
    expect(getDelayBefore('first', entries, order)).toBeNull();
  });
});
