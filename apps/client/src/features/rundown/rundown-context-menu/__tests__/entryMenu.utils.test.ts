import { OntimeEvent, OntimeGroup, RundownEntries, SupportedEntry } from 'ontime-types';

import { EntryMenuActions, SelectionMenuActions, getEntryMenu, getSelectionMenu } from '../entryMenu.utils';

const entries = {
  event: { id: 'event', type: SupportedEntry.Event, parent: 'group', skip: false, flag: false } as OntimeEvent,
  skipped: { id: 'skipped', type: SupportedEntry.Event, parent: null, skip: true } as OntimeEvent,
  group: { id: 'group', type: SupportedEntry.Group, entries: ['event'], targetDuration: null } as OntimeGroup,
  delay: { id: 'delay', type: SupportedEntry.Delay, duration: 0, parent: null },
} as RundownEntries;

const actions = {
  edit: vi.fn(),
  list: { playback: { start: vi.fn(), load: vi.fn(), isRolling: false, isConnected: true }, swap: null },
  paste: null,
  move: null,
} as unknown as EntryMenuActions;

function getMenu(entryId: string, isEditing: boolean, overrides: Partial<EntryMenuActions> = {}) {
  const menu = getEntryMenu({
    entries,
    flatOrder: Object.keys(entries),
    entryId,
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
    expect(labels('event', false, { list: { ...actions.list!, playback: null } })).toStrictEqual([
      'Edit in modal',
      'Skip',
      'Add flag',
      'Delay from here',
    ]);
  });

  it('does not delay from an event which is skipped, or without the list to type it in', () => {
    const getDelayItem = (...args: Parameters<typeof getMenu>) =>
      getMenu(...args).find((option) => option.label === 'Delay from here');
    const list = { ...actions.list!, delayFromHere: vi.fn() };
    expect(getDelayItem('event', false, { list })).toMatchObject({ disabled: false, description: undefined });
    expect(getDelayItem('skipped', false, { list })).toMatchObject({ disabled: true });
    expect(getDelayItem('event', false, { list: { ...list, delayFromHere: null } })).toMatchObject({
      disabled: true,
      description: 'Show the rundown list to type a delay',
    });
  });

  it('does not group a selection with an event of another group', () => {
    const menu = getSelectionMenu({
      entries,
      selectedEvents: new Set(['skipped', 'event']),
      isEditing: true,
      actions: { paste: null } as SelectionMenuActions,
    });
    expect(menu).toContainEqual(expect.objectContaining({ label: 'Group', disabled: true }));
  });

  it('does not start or load a skipped event', () => {
    const start = getMenu('skipped', false).find((option) => option.label === 'Start');
    expect(start).toMatchObject({ disabled: true });
  });
});
