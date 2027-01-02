import { getKeepAwake } from '../useWakeLock';

describe('getKeepAwake()', () => {
  it('is on when the URL only has its name', () => {
    expect(getKeepAwake(new URLSearchParams('keep-awake'))).toBe(true);
    expect(getKeepAwake(new URLSearchParams(''))).toBe(false);
  });

  it('prefers the value of a preset', () => {
    expect(getKeepAwake(new URLSearchParams('keep-awake=1'), new URLSearchParams('keep-awake=0'))).toBe(false);
  });
});
