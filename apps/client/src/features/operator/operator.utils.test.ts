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

  it('keeps its own times when nothing in it will play', () => {
    const entries = { a: makeEvent('a', 9 * hour, { skip: true }), b: makeEvent('b', 10 * hour, { skip: true }) };
    expect(getGroupTimes(group, entries)).toMatchObject({ timeStart: 9 * hour, timeEnd: 11 * hour });
  });
});
