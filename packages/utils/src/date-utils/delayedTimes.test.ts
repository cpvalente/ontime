import { getDelayedEnd, getDelayedStart } from './delayedTimes.js';

describe('delayed times', () => {
  test('a delay moves the start and the end of an event', () => {
    expect(getDelayedStart({ timeStart: 100, delay: 10 })).toBe(110);
    expect(getDelayedEnd({ timeEnd: 200, delay: 10, countToEnd: false })).toBe(210);
  });

  test('a delay never moves the end of a count to end event', () => {
    expect(getDelayedEnd({ timeEnd: 200, delay: 10, countToEnd: true })).toBe(200);
  });

  test('a negative delay can start an event before midnight', () => {
    expect(getDelayedStart({ timeStart: 5, delay: -10 })).toBe(-5);
  });
});
