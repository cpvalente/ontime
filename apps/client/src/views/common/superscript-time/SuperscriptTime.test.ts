import { getTimerParts } from './SuperscriptTime';

describe('getTimerParts()', () => {
  it('splits the seconds of a clock at any hour', () => {
    expect(getTimerParts('10:55:07')).toStrictEqual(['10:55', ':07']);
    expect(getTimerParts('4:55:07')).toStrictEqual(['4:55', ':07']);
  });

  it.each(['10:55', '-1:05:07'])('leaves %s in one piece', (time) => {
    expect(getTimerParts(time)).toStrictEqual([time, '']);
  });
});
