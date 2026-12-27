import { getTitlePosition } from '../title-list/titleList.utils';

const list = { top: 100, bottom: 500 };
const title = (top: number) => ({ top, bottom: top + 30, height: 30 });

describe('getTitlePosition()', () => {
  it.each([
    [40, 'above'],
    [90, 'above'],
    [98, 'inView'],
    [300, 'inView'],
    [472, 'inView'],
    [480, 'below'],
    [600, 'below'],
  ])('a title at %i is %s', (top, position) => {
    expect(getTitlePosition(title(top), list)).toBe(position);
  });
});
