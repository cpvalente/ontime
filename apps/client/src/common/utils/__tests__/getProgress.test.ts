import { getProgressStepMs } from '../getProgress';

describe('getProgressStepMs', () => {
  it('spreads a countdown over the steps a 4K wide bar can show', () => {
    expect(getProgressStepMs(60 * 60 * 1000)).toBe(900);
    expect(getProgressStepMs(10_000)).toBe(2.5);
  });

  it('has no step without a duration', () => {
    expect(getProgressStepMs(null)).toBe(0);
    expect(getProgressStepMs(0)).toBe(0);
  });
});
