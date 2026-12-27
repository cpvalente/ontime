import { OntimeEntry, SupportedEntry, TimeStrategy } from 'ontime-types';

import { getTypingFields } from '../../common/fieldFocus';
import { findNextField, findSameField } from '../useFieldNavigation';

function makeEntry(id: string, type: SupportedEntry, patch = {}): OntimeEntry {
  return { id, type, linkStart: true, timeStrategy: TimeStrategy.LockDuration, ...patch } as OntimeEntry;
}

const entries = {
  first: makeEntry('first', SupportedEntry.Event, { linkStart: false }),
  group: makeEntry('group', SupportedEntry.Group),
  lockedEnd: makeEntry('lockedEnd', SupportedEntry.Event, { timeStrategy: TimeStrategy.LockEnd }),
  delay: makeEntry('delay', SupportedEntry.Delay),
  milestone: makeEntry('milestone', SupportedEntry.Milestone),
  last: makeEntry('last', SupportedEntry.Event),
};
const order = Object.keys(entries);

describe('getTypingFields()', () => {
  it('leaves out the times which Ontime works out', () => {
    expect(getTypingFields(entries.first)).toEqual(['title', 'timeStart', 'duration']);
    expect(getTypingFields(entries.lockedEnd)).toEqual(['title', 'timeEnd']);
    expect(getTypingFields(entries.last)).toEqual(['title', 'duration']);
  });
});

describe('findSameField()', () => {
  it('goes to the closest entry which can type in the field', () => {
    expect(findSameField('first', 'title', 1, entries, order)).toEqual({ id: 'group', field: 'title' });
    expect(findSameField('first', 'duration', 1, entries, order)).toEqual({ id: 'delay', field: 'duration' });
    expect(findSameField('last', 'title', -1, entries, order)).toEqual({ id: 'milestone', field: 'title' });
  });

  it('stays when there is none', () => {
    expect(findSameField('first', 'timeStart', 1, entries, order)).toBeNull();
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
