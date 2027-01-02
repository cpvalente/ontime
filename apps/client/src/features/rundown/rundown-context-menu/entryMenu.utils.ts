import {
  EntryId,
  OntimeEntry,
  OntimeEvent,
  Rundown,
  SupportedEntry,
  isOntimeDelay,
  isOntimeEvent,
  isOntimeGroup,
} from 'ontime-types';

import type { DropdownMenuOption } from '../../../common/components/dropdown-menu/DropdownMenu';
import { deviceAlt, deviceMod } from '../../../common/utils/deviceUtils';
import { addableEntries, entriesWithoutDelay } from '../addableEntries';
import { getGroupDurationFit } from '../rundown-event/rundownEvent.utils';

const groupDurationFitDescription = {
  increase: 'Increase event duration to fit the group target',
  decrease: 'Decrease event duration to fit the group target',
  impossible: 'Changing this event alone cannot meet the target',
};

export interface EventListActions {
  /** null where this rundown takes no playback */
  playback: { start: () => void; load: () => void; isRolling: boolean; isConnected: boolean } | null;
  /** null without the list on screen, which has the field to type it in */
  delayFromHere: (() => void) | null;
  markForSwap: () => void;
  /** null without another event marked for swap */
  swap: { cue: string; run: () => void } | null;
}

export interface EntryMenuActions {
  edit: () => void;
  /** what only the editor offers for an event, null in the cuesheet */
  list: EventListActions | null;
  update: (patch: { flag?: boolean; skip?: boolean; targetDuration?: number }) => void;
  matchGroupDuration: () => void;
  insert: (type: SupportedEntry, position: 'above' | 'below') => void;
  clone: () => void;
  copy: () => void;
  cut: () => void;
  /** null with an empty clipboard */
  paste: (() => void) | null;
  /** null where rows are dragged, a direction is null at the end of the rundown */
  move: { up: (() => void) | null; down: (() => void) | null } | null;
  ungroup: () => void;
  makePermanent: () => void;
  remove: () => void;
}

interface EntryMenuContext {
  entries: Rundown['entries'];
  flatOrder: EntryId[];
  entryId: EntryId;
  /** arranging the rundown happens in Edit only */
  isEditing: boolean;
  actions: EntryMenuActions;
}

export interface SelectionMenuActions extends Pick<EntryMenuActions, 'copy' | 'paste' | 'remove'> {
  edit: () => void;
  link: (linkStart: boolean) => void;
  group: () => void;
  renumber: () => void;
}

interface SelectionMenuContext {
  entries: Rundown['entries'];
  selectedEvents: Set<EntryId>;
  isEditing: boolean;
  actions: SelectionMenuActions;
}

const divider: DropdownMenuOption = { type: 'divider' };

const item = (label: string, onClick: () => void, rest: { disabled?: boolean; shortcut?: string } = {}) => ({
  type: 'item' as const,
  label,
  onClick,
  ...rest,
});

const makeDeleteItem = (onClick: () => void) => ({
  type: 'destructive' as const,
  label: 'Delete',
  shortcut: `${deviceAlt}+Backspace`,
  onClick,
});

const makeClipboardItems = ({ copy, paste }: Pick<EntryMenuActions, 'copy' | 'paste'>) => ({
  copyItem: item('Copy', copy, { shortcut: `${deviceMod}+C` }),
  pasteItem: item('Paste', () => paste?.(), { shortcut: `${deviceMod}+V`, disabled: paste === null }),
});

export function getEntryHeader(entry: OntimeEntry): DropdownMenuOption {
  if (isOntimeDelay(entry)) return { type: 'header', label: 'Delay' };
  return { type: 'header', label: entry.title || ('cue' in entry && entry.cue) || entry.type };
}

export function getFlagItem(entry: OntimeEvent, update: EntryMenuActions['update']): DropdownMenuOption {
  return item(entry.flag ? 'Remove flag' : 'Add flag', () => update({ flag: !entry.flag }));
}

export function getSelectionMenu({
  entries,
  selectedEvents,
  isEditing,
  actions,
}: SelectionMenuContext): DropdownMenuOption[] {
  const header: DropdownMenuOption = { type: 'header', label: `${selectedEvents.size} events` };
  if (!isEditing) return [header, item('Edit events', actions.edit)];

  const isAnyGrouped = Array.from(selectedEvents).some((id) => {
    const selected = entries[id];
    return isOntimeEvent(selected) && selected.parent !== null;
  });
  const { copyItem, pasteItem } = makeClipboardItems(actions);

  return [
    header,
    item('Link to previous', () => actions.link(true)),
    item('Unlink from previous', () => actions.link(false)),
    divider,
    item('Group', actions.group, { disabled: isAnyGrouped }),
    item('Renumber cues', actions.renumber),
    divider,
    copyItem,
    pasteItem,
    divider,
    makeDeleteItem(actions.remove),
  ];
}

export function getEntryMenu({
  entries,
  flatOrder,
  entryId,
  isEditing,
  actions,
}: EntryMenuContext): DropdownMenuOption[] {
  const entry = entries[entryId];
  if (!entry) return [];

  const header = getEntryHeader(entry);
  const deleteItem = makeDeleteItem(actions.remove);
  const { copyItem, pasteItem } = makeClipboardItems(actions);

  const insertable = actions.list?.delayFromHere ? addableEntries : entriesWithoutDelay;
  const insertItems = (['above', 'below'] as const).map((position): DropdownMenuOption => ({
    type: 'submenu',
    label: `Insert ${position}`,
    items: insertable.map(({ type, label }) => item(label, () => actions.insert(type, position))),
  }));

  const { move } = actions;
  const moveItems: DropdownMenuOption[] = move
    ? [
        item('Move up', () => move.up?.(), { disabled: move.up === null }),
        item('Move down', () => move.down?.(), { disabled: move.down === null }),
        divider,
      ]
    : [];

  if (isOntimeDelay(entry)) {
    const removeItem = { ...deleteItem, label: 'Remove delay' };
    // it rewrites the schedule, which happens in Edit only
    if (!isEditing) return [header, { ...removeItem, shortcut: undefined }];
    return [
      header,
      item('Make permanent', actions.makePermanent),
      divider,
      ...insertItems,
      divider,
      ...moveItems,
      removeItem,
    ];
  }

  const editItem = item('Edit in modal', actions.edit, { shortcut: isEditing ? undefined : 'Enter' });
  const arrangeItems: DropdownMenuOption[] = [
    ...insertItems,
    divider,
    item('Clone', actions.clone, { shortcut: `${deviceMod}+D` }),
    copyItem,
    item('Cut', actions.cut, { shortcut: `${deviceMod}+X` }),
    pasteItem,
    divider,
    ...moveItems,
  ];

  if (isOntimeGroup(entry)) {
    if (!isEditing) return [header, editItem];
    const isMatching = entry.targetDuration !== null && entry.targetDuration === entry.duration;
    return [
      header,
      editItem,
      divider,
      {
        ...item('Match content duration', () => actions.update({ targetDuration: entry.duration }), {
          disabled: isMatching,
        }),
        description:
          entry.targetDuration !== null && entry.duration > entry.targetDuration
            ? 'Increase group target duration to match its contents'
            : 'Decrease group target duration to match its contents',
      },
      divider,
      ...arrangeItems,
      item('Ungroup', actions.ungroup, { disabled: entry.entries.length === 0 }),
      deleteItem,
    ];
  }

  if (!isOntimeEvent(entry)) {
    if (!isEditing) return [header, editItem];
    return [header, editItem, divider, ...arrangeItems, deleteItem];
  }

  const { list } = actions;
  // Ontime refuses to start or load a skipped event, and while rolling
  const playbackDisabled = entry.skip || list?.playback?.isRolling || !list?.playback?.isConnected;
  const flagItem = getFlagItem(entry, actions.update);
  const showItems: DropdownMenuOption[] = list
    ? [
        ...(list.playback
          ? [
              item('Start', list.playback.start, { disabled: playbackDisabled }),
              item('Load', list.playback.load, { disabled: playbackDisabled }),
            ]
          : []),
        item(entry.skip ? 'Unskip' : 'Skip', () => actions.update({ skip: !entry.skip })),
        divider,
        flagItem,
        {
          // a skipped event has no time to move
          ...item('Delay from here', () => list.delayFromHere?.(), {
            disabled: entry.skip || list.delayFromHere === null,
            // in Edit the shortcut only adds the row
            shortcut: isEditing ? undefined : `${deviceAlt}+Shift+D`,
          }),
          description: list.delayFromHere === null ? 'Show the rundown list to type a delay' : undefined,
        },
      ]
    : [flagItem];

  if (!isEditing) return [header, editItem, divider, ...showItems];

  const fit = getGroupDurationFit(entry, entries, flatOrder);
  const swapItems: DropdownMenuOption[] = list
    ? [
        item('Add to swap', list.markForSwap),
        item(list.swap ? `Swap with ${list.swap.cue}` : 'Swap with…', () => list.swap?.run(), {
          disabled: list.swap === null,
        }),
      ]
    : [];

  return [
    header,
    editItem,
    divider,
    ...showItems,
    {
      ...item('Match group target', actions.matchGroupDuration, { disabled: fit === null || fit === 'impossible' }),
      description: fit ? groupDurationFitDescription[fit] : undefined,
    },
    ...swapItems,
    divider,
    ...arrangeItems,
    deleteItem,
  ];
}
