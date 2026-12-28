import { OntimeEvent, OntimeGroup, SupportedEntry } from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, createEvent } from 'ontime-utils';

import { getGroupTimes } from './operator.utils';

const hour = MILLIS_PER_HOUR;
const makeEvent = (id: string, timeStart: number, patch: Partial<OntimeEvent> = {}): OntimeEvent => ({
  ...createEvent({ id, timeStart, duration: hour, timeEnd: timeStart + hour }, id)!,
  ...patch,
});

describe('getGroupTimes()', () => {
  const group = {
    id: 'g',
    type: SupportedEntry.Group,
    entries: ['a', 'b'],
    timeStart: 9 * hour,
    timeEnd: 11 * hour,
  } as OntimeGroup;

  it('has the times of the plan without a delay', () => {
    const entries = { a: makeEvent('a', 9 * hour), b: makeEvent('b', 10 * hour) };
    expect(getGroupTimes(group, entries)).toStrictEqual({ timeStart: 9 * hour, timeEnd: 11 * hour, isDelayed: false });
  });

  it('moves with the delays of its events', () => {
    const delay = 15 * MILLIS_PER_MINUTE;
    const entries = { a: makeEvent('a', 9 * hour), b: makeEvent('b', 10 * hour, { delay }) };
    expect(getGroupTimes(group, entries)).toStrictEqual({
      timeStart: 9 * hour,
      timeEnd: 11 * hour + delay,
      isDelayed: true,
    });
  });

  it('ends with the event which ends last, not the last in order', () => {
    const long = makeEvent('a', 10 * hour, { duration: 3 * hour, timeEnd: 13 * hour });
    const entries = { a: long, b: makeEvent('b', 11 * hour) };
    expect(getGroupTimes(group, entries)).toMatchObject({ timeStart: 10 * hour, timeEnd: 13 * hour });
  });

  it('counts a delay which makes the contained event end last', () => {
    const long = makeEvent('a', 10 * hour, { duration: 2.5 * hour, timeEnd: 12.5 * hour });
    const entries = { a: long, b: makeEvent('b', 11 * hour, { delay: hour }) };
    expect(getGroupTimes(group, entries)).toMatchObject({ timeEnd: 13 * hour, isDelayed: true });
  });

  it('does not delay the deadline of a count to end event', () => {
    const deadline = makeEvent('a', 9 * hour, {
      duration: 3 * hour,
      timeEnd: 12 * hour,
      countToEnd: true,
      delay: hour,
    });
    const entries = {
      a: deadline,
      b: makeEvent('b', 10 * hour, { duration: 1.5 * hour, timeEnd: 11.5 * hour, delay: hour }),
    };
    expect(getGroupTimes(group, entries)).toMatchObject({ timeEnd: 12.5 * hour });
  });

  it('finds the latest end over midnight', () => {
    const long = makeEvent('a', 22 * hour, { duration: 4 * hour, timeEnd: 2 * hour });
    const entries = { a: long, b: makeEvent('b', 22.5 * hour, { timeEnd: 23.5 * hour }) };
    expect(getGroupTimes(group, entries)).toMatchObject({ timeStart: 22 * hour, timeEnd: 2 * hour });
  });

  it('keeps its own times when nothing in it will play', () => {
    const entries = { a: makeEvent('a', 9 * hour, { skip: true }), b: makeEvent('b', 10 * hour, { skip: true }) };
    expect(getGroupTimes(group, entries)).toMatchObject({ timeStart: 9 * hour, timeEnd: 11 * hour });
  });
});
