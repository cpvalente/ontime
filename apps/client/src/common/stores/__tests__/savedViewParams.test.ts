import {
  getParamsToSave,
  hasCustomParams,
  keepNavigationParams,
  stripReservedParams,
  useSavedViewParams,
} from '../savedViewParams';

describe('savedViewParams store', () => {
  beforeEach(() => {
    useSavedViewParams.getState().clearAll();
  });

  it('saves and restores params per view', () => {
    useSavedViewParams.getState().save('timer', 'hideSeconds=true');
    useSavedViewParams.getState().save('backstage', 'showProgress=false');

    expect(useSavedViewParams.getState().params.timer).toBe('hideSeconds=true');
    expect(useSavedViewParams.getState().params.backstage).toBe('showProgress=false');
  });

  it('overwrites the saved params for a view on subsequent saves', () => {
    useSavedViewParams.getState().save('timer', 'hideSeconds=true');
    useSavedViewParams.getState().save('timer', 'hideSeconds=false');

    expect(useSavedViewParams.getState().params.timer).toBe('hideSeconds=false');
  });

  it('does not store an entry for an empty search string', () => {
    useSavedViewParams.getState().save('timer', '');

    expect(useSavedViewParams.getState().params).toEqual({});
  });

  it('removes a previously saved entry when saved with an empty search string', () => {
    useSavedViewParams.getState().save('timer', 'hideSeconds=true');
    useSavedViewParams.getState().save('timer', '');

    expect(useSavedViewParams.getState().params).toEqual({});
  });

  it('ignores empty view keys', () => {
    useSavedViewParams.getState().save('', 'hideSeconds=true');

    expect(useSavedViewParams.getState().params).toEqual({});
  });

  it('clears the saved params for a single view without touching others', () => {
    useSavedViewParams.getState().save('timer', 'hideSeconds=true');
    useSavedViewParams.getState().save('backstage', 'showProgress=false');
    useSavedViewParams.getState().clear('timer');

    expect(useSavedViewParams.getState().params).toEqual({ backstage: 'showProgress=false' });
  });

  it('is a no-op when clearing a view without saved params', () => {
    useSavedViewParams.getState().save('backstage', 'showProgress=false');
    useSavedViewParams.getState().clear('timer');

    expect(useSavedViewParams.getState().params).toEqual({ backstage: 'showProgress=false' });
  });

  it('clears all saved params', () => {
    useSavedViewParams.getState().save('timer', 'hideSeconds=true');
    useSavedViewParams.getState().clearAll();

    expect(useSavedViewParams.getState().params).toEqual({});
  });
});

describe('stripReservedParams', () => {
  it('removes reserved auth/preset params while keeping view customisation', () => {
    expect(stripReservedParams('hideSeconds=true&token=abc&n=1&alias=my')).toBe('hideSeconds=true');
  });

  it('returns an empty string when only reserved params are present', () => {
    expect(stripReservedParams('token=abc&n=1&alias=my')).toBe('');
  });
});

describe('navigating between views', () => {
  it('keeps the language, and leaves the other params with their view', () => {
    const search = '?lang=de&main=title&token=abc';
    expect(getParamsToSave(search)).toBe('main=title');
    expect(keepNavigationParams('main=note', search)).toBe('main=note&lang=de');
  });

  it('does not bring back a language which was removed', () => {
    const saved = getParamsToSave('?lang=de&main=title');
    expect(keepNavigationParams(saved, '')).toBe('main=title');
  });
});

describe('hasCustomParams', () => {
  it('is true when a non-reserved param is present', () => {
    expect(hasCustomParams(new URLSearchParams('hideSeconds=true&token=abc'))).toBe(true);
  });

  it('is false when only reserved params are present', () => {
    expect(hasCustomParams(new URLSearchParams('token=abc&n=1&alias=my'))).toBe(false);
  });

  it('is false when there are no params', () => {
    expect(hasCustomParams(new URLSearchParams(''))).toBe(false);
  });
});
