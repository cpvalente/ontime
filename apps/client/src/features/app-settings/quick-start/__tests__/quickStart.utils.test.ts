import { getQuickStartDefaults } from '../quickStart.utils';

describe('getQuickStartDefaults()', () => {
  it('starts from the time format and language of the loaded project', () => {
    expect(getQuickStartDefaults({ timeFormat: '12', language: 'pt' }).settings).toStrictEqual({
      timeFormat: '12',
      language: 'pt',
    });
  });

  it('leaves a custom language in its own project', () => {
    expect(getQuickStartDefaults({ timeFormat: '12', language: 'custom' }).settings.language).toBe('en');
  });
});
