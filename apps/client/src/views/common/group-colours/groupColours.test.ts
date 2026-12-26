import { getGroupColours, getGroupLineColour } from './groupColours';

describe('getGroupLineColour()', () => {
  it('keeps a colour which can be seen on a dark page', () => {
    expect(getGroupLineColour('#FFAB33')).toBe('#FFAB33');
    expect(getGroupLineColour('#3E75E8')).toBe('#3E75E8');
  });

  it('makes a dark colour lighter', () => {
    expect(getGroupLineColour('#000000')).toBe('#595959ff');
    expect(getGroupLineColour('#101030')).not.toBe('#101030');
  });

  it('has a colour for a group without one', () => {
    expect(getGroupColours('')).toStrictEqual({ '--group-color': '#929292', '--group-line-color': '#929292' });
  });
});
