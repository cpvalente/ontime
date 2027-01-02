import { getSkippedMessage } from '../project.utils';

describe('getSkippedMessage()', () => {
  it.each([
    [0, null],
    [1, '1 project could not be read, so it is not in this list.'],
    [3, '3 projects could not be read, so they are not in this list.'],
  ])('with %i projects which could not be read, says %j', (count, message) => {
    expect(getSkippedMessage(count)).toBe(message);
  });
});
