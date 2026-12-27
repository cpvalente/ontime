import { OntimeEntry, SupportedEntry } from 'ontime-types';

import { findNextField, findSameField } from '../useFieldNavigation';

const makeEntry = (id: string, type: SupportedEntry) => ({ id, type }) as OntimeEntry;

const entries = {
  first: makeEntry('first', SupportedEntry.Event),
  group: makeEntry('group', SupportedEntry.Group),
  delay: makeEntry('delay', SupportedEntry.Delay),
  milestone: makeEntry('milestone', SupportedEntry.Milestone),
  last: makeEntry('last', SupportedEntry.Event),
};
const order = Object.keys(entries);

describe('findSameField()', () => {
  it('goes to the closest entry which has the field', () => {
    expect(findSameField('first', 'title', 1, entries, order)).toEqual({ id: 'group', field: 'title' });
    expect(findSameField('first', 'duration', 1, entries, order)).toEqual({ id: 'delay', field: 'duration' });
    expect(findSameField('first', 'timeStart', 1, entries, order)).toEqual({ id: 'last', field: 'timeStart' });
    expect(findSameField('last', 'title', -1, entries, order)).toEqual({ id: 'milestone', field: 'title' });
  });

  it('stays when there is none', () => {
    expect(findSameField('group', 'timeStart', -1, { group: entries.group }, ['group'])).toBeNull();
    expect(findSameField('first', 'title', -1, entries, order)).toBeNull();
  });
});

describe('findNextField()', () => {
  it('goes through the fields of an entry and on to the one beside it', () => {
    expect(findNextField('first', 'title', 1, entries, order)).toEqual({ id: 'first', field: 'timeStart' });
    expect(findNextField('first', 'duration', 1, entries, order)).toEqual({ id: 'group', field: 'title' });
    expect(findNextField('group', 'title', -1, entries, order)).toEqual({ id: 'first', field: 'duration' });
  });

  it('leaves the rundown at its ends', () => {
    expect(findNextField('first', 'title', -1, entries, order)).toBeNull();
    expect(findNextField('last', 'duration', 1, entries, order)).toBeNull();
  });
});
