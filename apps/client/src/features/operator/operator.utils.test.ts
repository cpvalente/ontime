import { OntimeEvent, OntimeGroup, SupportedEntry } from 'ontime-types';
import { MILLIS_PER_HOUR, createEvent } from 'ontime-utils';

import { getGroupEdges } from './operator.utils';

const hour = MILLIS_PER_HOUR;
const makeEvent = (id: string, timeStart: number, patch: Partial<OntimeEvent> = {}): OntimeEvent => ({
  ...createEvent({ id, timeStart, duration: hour, timeEnd: timeStart + hour }, id)!,
  ...patch,
});

describe('getGroupEdges()', () => {
  const group = {
    id: 'g',
    type: SupportedEntry.Group,
    entries: ['a', 'b'],
    timeStart: 9 * hour,
    timeEnd: 11 * hour,
  } as OntimeGroup;

  const getEdgeIds = (entries: Record<string, OntimeEvent>) => {
    const edges = getGroupEdges(group, entries);
    return edges && [edges.first.id, edges.last.id];
  };

  it('ends with the event which ends last, not the last in order', () => {
    const long = makeEvent('a', 10 * hour, { duration: 3 * hour, timeEnd: 13 * hour });
    expect(getEdgeIds({ a: long, b: makeEvent('b', 11 * hour) })).toStrictEqual(['a', 'a']);
  });

  it('counts a delay which makes the contained event end last', () => {
    const long = makeEvent('a', 10 * hour, { duration: 2.5 * hour, timeEnd: 12.5 * hour });
    expect(getEdgeIds({ a: long, b: makeEvent('b', 11 * hour, { delay: hour }) })).toStrictEqual(['a', 'b']);
  });

  it('does not delay the deadline of a count to end event', () => {
    const deadline = makeEvent('a', 9 * hour, {
      duration: 3 * hour,
      timeEnd: 12 * hour,
      countToEnd: true,
      delay: hour,
    });
    const other = makeEvent('b', 10 * hour, { duration: 1.5 * hour, timeEnd: 11.5 * hour, delay: hour });
    expect(getEdgeIds({ a: deadline, b: other })).toStrictEqual(['a', 'b']);
  });

  it('finds the latest end over midnight', () => {
    const long = makeEvent('a', 22 * hour, { duration: 4 * hour, timeEnd: 2 * hour });
    expect(getEdgeIds({ a: long, b: makeEvent('b', 22.5 * hour, { timeEnd: 23.5 * hour }) })).toStrictEqual(['a', 'a']);
  });

  it('has none when nothing in it will play', () => {
    const entries = { a: makeEvent('a', 9 * hour, { skip: true }), b: makeEvent('b', 10 * hour, { skip: true }) };
    expect(getEdgeIds(entries)).toBeNull();
  });
});
