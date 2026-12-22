import { getSkippedMessage } from '../project.utils';

describe('getSkippedMessage()', () => {
  it('says nothing when every project is listed', () => {
    expect(getSkippedMessage(0)).toBeNull();
  });

  it('explains a single missing project', () => {
    expect(getSkippedMessage(1)).toBe('1 project could not be read, so it is not in this list.');
  });

  it('pluralises the count of missing projects', () => {
    expect(getSkippedMessage(3)).toBe('3 projects could not be read, so they are not in this list.');
  });
});
