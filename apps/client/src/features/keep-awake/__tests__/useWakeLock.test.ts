import { getKeepAwake } from '../useWakeLock';

describe('getKeepAwake()', () => {
  it.each(['keep-awake=1', 'keep-awake=true', 'keep-awake'])('is on for %s', (search) => {
    expect(getKeepAwake(new URLSearchParams(search))).toBe(true);
  });

  it.each(['', 'keep-awake=0', 'keep-awake=false'])('is off for "%s"', (search) => {
    expect(getKeepAwake(new URLSearchParams(search))).toBe(false);
  });

  it('prefers the value of a preset', () => {
    expect(getKeepAwake(new URLSearchParams('keep-awake=1'), new URLSearchParams('keep-awake=0'))).toBe(false);
  });
});
