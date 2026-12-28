import { EntryId, Rundown, SupportedEntry, isOntimeDelay, isOntimeEvent, isOntimeGroup } from 'ontime-types';

import type { DropdownMenuOption } from '../../../common/components/dropdown-menu/DropdownMenu';
import { deviceAlt, deviceMod } from '../../../common/utils/deviceUtils';
import { addableEntries } from '../addableEntries';
import { getGroupDurationFit } from '../rundown-event/rundownEvent.utils';

const groupDurationFitDescription = {
  increase: 'Increase event duration to fit the group target',
  decrease: 'Decrease event duration to fit the group target',
  impossible: 'Changing this event alone cannot meet the target',
};

export interface EntryMenuActions {
  edit: () => void;
  editSelection: () => void;
  /** null where this rundown takes no playback */
  playback: { start: () => void; load: () => void; isRolling: boolean } | null;
  update: (patch: { flag?: boolean; skip?: boolean; targetDuration?: number }) => void;
  linkSelection: (linkStart: boolean) => void;
  groupSelection: () => void;
  renumberSelection: () => void;
  matchGroupDuration: () => void;
  markForSwap: () => void;
  /** null without another event marked for swap */
  swap: { cue: string; run: () => void } | null;
  insert: (type: SupportedEntry, position: 'above' | 'below') => void;
  clone: () => void;
  copy: () => void;
  cut: () => void;
  /** null with an empty clipboard */
  paste: (() => void) | null;
  ungroup: () => void;
  makePermanent: () => void;
  /** null without the list on screen, which has the field to type it in */
  delayFromHere: (() => void) | null;
  remove: () => void;
}

interface EntryMenuContext {
  entries: Rundown['entries'];
  flatOrder: EntryId[];
  entryId: EntryId;
  selectedEvents: Set<EntryId>;
  /** arranging the rundown happens in Edit only */
  isEditing: boolean;
  actions: EntryMenuActions;
}

const divider: DropdownMenuOption = { type: 'divider' };

export function getEntryMenu({
  entries,
  flatOrder,
  entryId,
  selectedEvents,
  isEditing,
  actions,
}: EntryMenuContext): DropdownMenuOption[] {
  const entry = entries[entryId];
  if (!entry) return [];

  const item = (label: string, onClick: () => void, rest: { disabled?: boolean; shortcut?: string } = {}) => ({
    type: 'item' as const,
    label,
    onClick,
    ...rest,
  });

  const deleteItem: DropdownMenuOption = {
    type: 'destructive',
    label: 'Delete',
    shortcut: `${deviceAlt}+Backspace`,
    onClick: actions.remove,
  };
  const copyItem = item('Copy', actions.copy, { shortcut: `${deviceMod}+C` });
  const pasteItem = item('Paste', () => actions.paste?.(), {
    shortcut: `${deviceMod}+V`,
    disabled: actions.paste === null,
  });

  if (isOntimeEvent(entry) && selectedEvents.size > 1 && selectedEvents.has(entryId)) {
    const header: DropdownMenuOption = { type: 'header', label: `${selectedEvents.size} events` };
    if (!isEditing) return [header, item('Edit events', actions.editSelection)];

    const isAnyGrouped = Array.from(selectedEvents).some((id) => {
      const selected = entries[id];
      return isOntimeEvent(selected) && selected.parent !== null;
    });

    return [
      header,
      item('Link to previous', () => actions.linkSelection(true)),
      item('Unlink from previous', () => actions.linkSelection(false)),
      divider,
      item('Group', actions.groupSelection, { disabled: isAnyGrouped }),
      item('Renumber cues', actions.renumberSelection),
      divider,
      copyItem,
      pasteItem,
      divider,
      deleteItem,
    ];
  }

  const insertItems = (['above', 'below'] as const).map((position): DropdownMenuOption => ({
    type: 'submenu',
    label: `Insert ${position}`,
    items: addableEntries.map(({ type, label }) => item(label, () => actions.insert(type, position))),
  }));

  if (isOntimeDelay(entry)) {
    const delayHeader: DropdownMenuOption = { type: 'header', label: 'Delay' };
    const removeItem: DropdownMenuOption = { type: 'destructive', label: 'Remove delay', onClick: actions.remove };
    // it rewrites the schedule, which happens in Edit only
    if (!isEditing) return [delayHeader, removeItem];
    return [
      delayHeader,
      item('Make permanent', actions.makePermanent),
      divider,
      ...insertItems,
      divider,
      { ...removeItem, shortcut: deleteItem.shortcut },
    ];
  }

  const header: DropdownMenuOption = {
    type: 'header',
    label: entry.title || ('cue' in entry && entry.cue) || entry.type,
  };
  const editItem = item('Edit in modal', actions.edit, { shortcut: isEditing ? undefined : 'Enter' });
  const arrangeItems: DropdownMenuOption[] = [
    ...insertItems,
    divider,
    item('Clone', actions.clone, { shortcut: `${deviceMod}+D` }),
    copyItem,
    item('Cut', actions.cut, { shortcut: `${deviceMod}+X` }),
    pasteItem,
    divider,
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

  const { playback } = actions;
  // Ontime refuses to start or load a skipped event, and while rolling
  const playbackDisabled = entry.skip || playback?.isRolling;
  const showItems: DropdownMenuOption[] = [
    ...(playback
      ? [
          item('Start', playback.start, { disabled: playbackDisabled }),
          item('Load', playback.load, { disabled: playbackDisabled }),
        ]
      : []),
    item(entry.skip ? 'Unskip' : 'Skip', () => actions.update({ skip: !entry.skip })),
    divider,
    item(entry.flag ? 'Remove flag' : 'Add flag', () => actions.update({ flag: !entry.flag })),
    {
      // a skipped event has no time to move
      ...item('Delay from here', () => actions.delayFromHere?.(), {
        disabled: entry.skip || actions.delayFromHere === null,
        // in Edit the shortcut only adds the row
        shortcut: isEditing ? undefined : `${deviceAlt}+Shift+D`,
      }),
      description: actions.delayFromHere === null ? 'Show the rundown list to type a delay' : undefined,
    },
  ];

  if (!isEditing) return [header, editItem, divider, ...showItems];

  const fit = getGroupDurationFit(entry, entries, flatOrder);

  return [
    header,
    editItem,
    divider,
    ...showItems,
    {
      ...item('Match group target', actions.matchGroupDuration, { disabled: fit === null || fit === 'impossible' }),
      description: fit ? groupDurationFitDescription[fit] : undefined,
    },
    item('Add to swap', actions.markForSwap),
    item(actions.swap ? `Swap with ${actions.swap.cue}` : 'Swap with…', () => actions.swap?.run(), {
      disabled: actions.swap === null,
    }),
    divider,
    ...arrangeItems,
    deleteItem,
  ];
}
