import { TimerType } from 'ontime-types';
import { expect } from 'vitest';

import { validateTimerType } from './validateEvent.js';

describe('validateTimerType()', () => {
  it('recognizes a string representation of an action', () => {
    const timerType = validateTimerType('count-up');
    expect(timerType).toBe(TimerType.CountUp);
  });
  it('returns fallback otherwise', () => {
    const emptyType = validateTimerType('', TimerType.Clock);
    const invalidType = validateTimerType('this-does-not-exist', TimerType.CountDown);
    expect(emptyType).toBe(TimerType.Clock);
    expect(invalidType).toBe(TimerType.CountDown);
  });
  it('handles a null value from params', () => {
    const nullType = validateTimerType(null, TimerType.Clock);
    expect(nullType).toBe(TimerType.Clock);
  });
});
