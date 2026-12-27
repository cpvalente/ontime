import { absorbDelay } from './absorbDelay';

describe('absorbDelay()', () => {
  it.each([
    { name: 'a gap absorbs up to its length', totalDelay: 8, gap: 5, delay: 3, remaining: 3 },
    { name: 'a longer gap absorbs it all', totalDelay: 3, gap: 5, delay: 0, remaining: 0 },
    { name: 'a gap never absorbs an early start', totalDelay: -3, gap: 5, delay: -3, remaining: -3 },
    { name: 'an overlap changes nothing', totalDelay: 8, gap: -5, delay: 8, remaining: 8 },
    { name: 'a deadline absorbs up to the duration', totalDelay: 8, gap: 0, countToEnd: true, delay: 8, remaining: 0 },
    { name: 'the start stops at the deadline', totalDelay: 30, gap: 5, countToEnd: true, delay: 10, remaining: 15 },
    { name: 'a deadline absorbs an early start', totalDelay: -3, gap: 0, countToEnd: true, delay: -3, remaining: 0 },
  ])('$name', ({ totalDelay, gap, countToEnd = false, delay, remaining }) => {
    expect(absorbDelay(totalDelay, { gap, countToEnd, duration: 10 })).toEqual({ delay, remaining });
  });
});
