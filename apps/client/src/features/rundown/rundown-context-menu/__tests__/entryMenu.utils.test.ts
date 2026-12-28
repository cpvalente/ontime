import { OntimeEvent, OntimeGroup, RundownEntries, SupportedEntry } from 'ontime-types';

import { EntryMenuActions, getEntryMenu } from '../entryMenu.utils';

const entries = {
  event: { id: 'event', type: SupportedEntry.Event, parent: 'group', skip: false, flag: false } as OntimeEvent,
  skipped: { id: 'skipped', type: SupportedEntry.Event, parent: null, skip: true } as OntimeEvent,
  group: { id: 'group', type: SupportedEntry.Group, entries: ['event'], targetDuration: null } as OntimeGroup,
  delay: { id: 'delay', type: SupportedEntry.Delay, duration: 0, parent: null },
} as RundownEntries;

const actions = {
  edit: vi.fn(),
  playback: { start: vi.fn(), load: vi.fn(), isRolling: false },
  swap: null,
  paste: null,
} as unknown as EntryMenuActions;

function getMenu(entryId: string, isEditing: boolean, overrides: Partial<EntryMenuActions> = {}) {
  const menu = getEntryMenu({
    entries,
    flatOrder: Object.keys(entries),
    entryId,
    selectedEvents: new Set([entryId]),
    isEditing,
    actions: { ...actions, ...overrides },
  });
  return menu.flatMap((option) => ('label' in option && option.type !== 'header' ? [option] : []));
}

const labels = (...args: Parameters<typeof getMenu>) => getMenu(...args).map((option) => option.label);

describe('getEntryMenu', () => {
  it('only offers the show actions in Run', () => {
    expect(labels('event', false)).toStrictEqual([
      'Edit in modal',
      'Start',
      'Load',
      'Skip',
      'Add flag',
      'Delay from here',
    ]);
    expect(labels('group', false)).toStrictEqual(['Edit in modal']);
    expect(labels('delay', false)).toStrictEqual(['Remove delay']);
  });

  it('adds the arranging actions in Edit', () => {
    expect(labels('event', true)).toContain('Delete');
    expect(labels('group', true)).toContain('Ungroup');
    expect(labels('delay', true)).toContain('Make permanent');
  });

  it('has no playback for a rundown which takes none', () => {
    expect(labels('event', false, { playback: null })).toStrictEqual([
      'Edit in modal',
      'Skip',
      'Add flag',
      'Delay from here',
    ]);
  });

  it('does not delay from an event which is skipped, or without the list to type it in', () => {
    const getDelayItem = (entryId: string, delayFromHere: EntryMenuActions['delayFromHere']) =>
      getMenu(entryId, false, { delayFromHere }).find((option) => option.label === 'Delay from here');
    expect(getDelayItem('event', vi.fn())).toMatchObject({ disabled: false, description: undefined });
    expect(getDelayItem('skipped', vi.fn())).toMatchObject({ disabled: true });
    expect(getDelayItem('event', null)).toMatchObject({
      disabled: true,
      description: 'Show the rundown list to type a delay',
    });
  });

  it('does not group a selection with an event of another group, whichever was clicked', () => {
    const menu = getEntryMenu({
      entries,
      flatOrder: Object.keys(entries),
      entryId: 'skipped',
      selectedEvents: new Set(['skipped', 'event']),
      isEditing: true,
      actions,
    });
    expect(menu).toContainEqual(expect.objectContaining({ label: 'Group', disabled: true }));
  });

  it('does not start or load a skipped event', () => {
    const start = getMenu('skipped', false).find((option) => option.label === 'Start');
    expect(start).toMatchObject({ disabled: true });
  });
});
