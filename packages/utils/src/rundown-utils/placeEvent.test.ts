import type { PlayableEvent } from 'ontime-types';

import { MILLIS_PER_HOUR } from '../date-utils/conversionUtils.js';
import { placeEvent, startPosition } from './placeEvent.js';

/** the rundown day of each event, given as [start, duration] in hours */
function getDays(...events: [start: number, duration: number][]) {
  let position = startPosition;
  return events.map(([start, duration]) => {
    const event = { timeStart: start * MILLIS_PER_HOUR, duration: duration * MILLIS_PER_HOUR } as PlayableEvent;
    position = placeEvent(position, event);
    return event.dayOffset;
  });
}

describe('placeEvent()', () => {
  it.each([
    ['23:00 to 00:00, then 23:55', 23, 1, 23 + 55 / 60, 0],
    ['20:00 to 02:00, then 21:00', 20, 6, 21, 0],
    ['20:00 to 02:00, then 20:00', 20, 6, 20, 1],
    ['20:00 to 02:00, then 01:00', 20, 6, 1, 1],
    ['20:00 to 02:00, then 09:00', 20, 6, 9, 1],
  ])('an event is on the day it starts, wherever the one before it ends: %s', (_, start, duration, next, day) => {
    expect(getDays([start, duration], [next, 1])).toEqual([0, day]);
  });

  it('an event without a duration can start together with others', () => {
    expect(getDays([10, 0], [10, 0], [10, 2], [10, 0])).toEqual([0, 0, 0, 0]);
  });

  it('an event without a duration which starts earlier than the one above is on the next day', () => {
    expect(getDays([10, 2], [0, 0], [10, 2])).toEqual([0, 1, 1]);
  });

  it('a show repeated every night is on its own day, also with an event for its automations at the start', () => {
    const days = getDays([22, 0], [22, 4], [22, 0], [22, 4], [22, 0], [22, 4]);
    expect([days[1], days[3], days[5]]).toEqual([0, 1, 2]);
  });
});
