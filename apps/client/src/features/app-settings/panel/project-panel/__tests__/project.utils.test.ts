import { getSkippedMessage } from '../project.utils';

describe('getSkippedMessage()', () => {
  it('says nothing when every file is listed', () => {
    expect(getSkippedMessage(0)).toBeNull();
  });

  it('says what to do about a single unlisted file', () => {
    expect(getSkippedMessage(1)).toBe('1 project file could not be listed. Use Import project to add it.');
  });

  it('pluralises the count of unlisted files', () => {
    expect(getSkippedMessage(3)).toBe('3 project files could not be listed. Use Import project to add them.');
  });
});
