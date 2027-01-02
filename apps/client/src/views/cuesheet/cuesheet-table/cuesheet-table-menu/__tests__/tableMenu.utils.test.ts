import { OntimeEvent, OntimeGroup, OntimeMilestone, RundownEntries, SupportedEntry } from 'ontime-types';

import type { DropdownMenuOption } from '../../../../../common/components/dropdown-menu/DropdownMenu';
import { EntryMenuActions, getEntryMenu } from '../../../../../features/rundown/rundown-context-menu/entryMenu.utils';
import { getTableMenu, hasTableMenu } from '../tableMenu.utils';

const entries = {
  event: { id: 'event', type: SupportedEntry.Event, parent: null, title: 'Welcome', flag: false } as OntimeEvent,
  group: { id: 'group', type: SupportedEntry.Group, entries: ['event'], targetDuration: null } as OntimeGroup,
  milestone: { id: 'milestone', type: SupportedEntry.Milestone, parent: null } as OntimeMilestone,
  delay: { id: 'delay', type: SupportedEntry.Delay, duration: 10, parent: null },
} as RundownEntries;
const flatOrder = Object.keys(entries);

const actions = {
  list: null,
  paste: null,
  move: { up: null, down: vi.fn() },
} as unknown as EntryMenuActions;

const everything = { canEditEntries: true, canFlag: true };
const nothing = { canEditEntries: false, canFlag: false };

const getMenu = (entryId: string, permissions = everything, isEditing = true) =>
  getTableMenu({ entries, flatOrder, entryId, permissions, isEditing, actions });
const labels = (menu: DropdownMenuOption[]) => menu.flatMap((option) => ('label' in option ? [option.label] : []));

describe('getTableMenu()', () => {
  it('offers what arranges the list, and moving, but nothing which runs the show', () => {
    const listMenu = getEntryMenu({
      entries,
      flatOrder,
      entryId: 'event',
      isEditing: true,
      actions: { ...actions, list: { swap: null } as EntryMenuActions['list'], move: null },
    });
    const listLabels = ['Skip', 'Delay from here', 'Add to swap', 'Swap with…'];
    const moveLabels = ['Move up', 'Move down'];
    const tableLabels = labels(getMenu('event'));

    expect(tableLabels.filter((label) => !moveLabels.includes(label))).toStrictEqual(
      labels(listMenu).filter((label) => !listLabels.includes(label)),
    );
    expect(tableLabels.filter((label) => moveLabels.includes(label))).toStrictEqual(moveLabels);
  });

  it('does not insert a delay, which would be hidden until it has a value', () => {
    const insert = getMenu('event').find((option) => option.type === 'submenu');
    expect(labels(insert?.items ?? [])).toStrictEqual(['Event', 'Group', 'Milestone']);
  });

  it('shows no shortcuts, which only work in the list', () => {
    expect(getMenu('event').some((option) => 'shortcut' in option && option.shortcut)).toBe(false);
  });

  it('has no menu in Run, except in the editor', () => {
    const onlyFlag = { ...nothing, canFlag: true };
    expect(Object.keys(entries).flatMap((id) => getMenu(id, everything, false))).toStrictEqual([]);
    expect(getMenu('event', onlyFlag, false)).toStrictEqual([]);

    const inEditor = { ...actions, list: { playback: {}, delayFromHere: null, swap: null } } as EntryMenuActions;
    const menu = getTableMenu({
      entries,
      flatOrder,
      entryId: 'event',
      permissions: everything,
      isEditing: false,
      actions: inEditor,
    });
    expect(labels(menu)).toStrictEqual([
      'Welcome',
      'Edit in modal',
      'Start',
      'Load',
      'Skip',
      'Add flag',
      'Delay from here',
    ]);
  });

  it('only offers what the user may do', () => {
    const onlyFlag = { ...nothing, canFlag: true };
    expect(labels(getMenu('event', onlyFlag))).toStrictEqual(['Welcome', 'Add flag']);
    expect(getMenu('group', onlyFlag)).toStrictEqual([]);
    expect(getMenu('event', nothing)).toStrictEqual([]);
    expect(hasTableMenu(SupportedEntry.Event, onlyFlag)).toBe(true);
    expect(hasTableMenu(SupportedEntry.Delay, onlyFlag)).toBe(false);
  });
});
