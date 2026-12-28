import { OntimeDelay, OntimeEntry, OntimeEvent, SupportedEntry } from 'ontime-types';
import { MILLIS_PER_MINUTE, createEvent } from 'ontime-utils';

import { formatDelay, getDelayBefore, getDelayPreview, getDelayReach, getDelays, parseDelay } from '../delay.utils';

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
  const minute = MILLIS_PER_MINUTE;
  const makeDelay = (id: string, minutes: number): OntimeDelay => ({
    id,
    type: SupportedEntry.Delay,
    duration: minutes * minute,
    parent: null,
  });
  const makeEvent = (id: string, patch: Partial<OntimeEvent> = {}) =>
    createEvent({ id, title: id, duration: 10 * minute, ...patch })!;

  function makeList(...list: OntimeEntry[]) {
    const entries = Object.fromEntries(list.map((entry) => [entry.id, entry]));
    return [entries, list.map(({ id }) => id)] as const;
  }

  it('finds the delay before an event, not the one before another event which plays', () => {
    const delay = makeDelay('delay', 1);
    const [entries, order] = makeList(
      makeEvent('first'),
      delay,
      { id: 'milestone', type: SupportedEntry.Milestone } as OntimeEntry,
      makeEvent('skipped', { skip: true }),
      makeEvent('second'),
      makeEvent('third'),
    );
    expect(getDelayBefore('skipped', entries, order)).toBe(delay);
    expect(getDelayBefore('second', entries, order)).toBe(delay);
    expect(getDelayBefore('third', entries, order)).toBeNull();
    expect(getDelayBefore('first', entries, order)).toBeNull();
  });

  it('previews a changed delay from all of it, not from what is left of it', () => {
    const delay = makeDelay('delay', 30);
    const [entries, order] = makeList(delay, makeEvent('deadline', { countToEnd: true }));
    expect(getDelays(entries, order).get('deadline')).toBe(10 * minute);
    expect(getDelayPreview(delay, 15 * minute, entries, order)?.eventDelay).toBe(10 * minute);
  });

  it('previews the next event which plays, and what a gap leaves of the delay', () => {
    const delay = makeDelay('delay', 0);
    const second = { ...makeEvent('second'), gap: 5 * minute };
    const [entries, order] = makeList(makeEvent('first'), delay, makeEvent('skipped', { skip: true }), second);
    expect(getDelayPreview(delay, 3 * minute, entries, order)).toStrictEqual({ event: second, eventDelay: 0 });
    expect(getDelayPreview(delay, 8 * minute, entries, order)?.eventDelay).toBe(3 * minute);
    expect(getDelayPreview(delay, minute, ...makeList(delay))).toBeNull();
  });

  it.each([
    { name: 'all of it', delays: [8], gap: 0, reach: 'show onwards' },
    { name: 'what a gap leaves', delays: [8], gap: 5, reach: '3m late, show onwards' },
    { name: 'nothing, in a longer gap', delays: [3], gap: 5, reach: 'Absorbed, moves no event' },
    { name: 'nothing, without a value', delays: [0], gap: 0, reach: 'Moves no event' },
    { name: 'back to plan', delays: [-8, 8], gap: 0, reach: 'On plan, show onwards' },
    { name: 'the sum of several', delays: [-2, -8], gap: 5, reach: '10m early, show onwards' },
  ])('says what a delay moves: $name', ({ delays, gap, reach }) => {
    const [delay, ...others] = delays.map((value, index) => makeDelay(String(index), value));
    const [entries, order] = makeList(delay, ...others, makeEvent('skipped', { skip: true }), {
      ...makeEvent('show'),
      gap: gap * minute,
    });
    expect(getDelayReach(delay, entries, order)).toBe(reach);
  });

  it('names the event a delay reaches, past one which cannot start later', () => {
    // the first delay already brings the deadline event to its deadline
    const second = makeDelay('second', 5);
    const deadline = makeEvent('deadline', { countToEnd: true });
    const [entries, order] = makeList(makeDelay('first', 10), second, deadline, makeEvent('show'));
    expect(getDelayReach(second, entries, order)).toBe('show onwards');
    expect(getDelayReach(second, ...makeList(second))).toBe('No event after it');
  });
});
