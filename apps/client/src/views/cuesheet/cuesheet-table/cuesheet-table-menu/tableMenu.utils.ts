import { EntryId, OntimeEntry, Rundown, SupportedEntry, isOntimeEvent } from 'ontime-types';

import type { DropdownMenuOption } from '../../../../common/components/dropdown-menu/DropdownMenu';
import {
  EntryMenuActions,
  getEntryHeader,
  getEntryMenu,
  getFlagItem,
} from '../../../../features/rundown/rundown-context-menu/entryMenu.utils';
import type { CuesheetPermissions } from '../../useTablePermissions';

type MenuPermissions = Pick<CuesheetPermissions, 'canEditEntries' | 'canFlag'>;

export function hasTableMenu(type: OntimeEntry['type'], permissions: MenuPermissions): boolean {
  return permissions.canEditEntries || (permissions.canFlag && type === SupportedEntry.Event);
}

interface TableMenuContext {
  entries: Rundown['entries'];
  flatOrder: EntryId[];
  entryId: EntryId;
  permissions: MenuPermissions;
  actions: EntryMenuActions;
}

/** The menu of the rundown list, with what the user of the table may do */
export function getTableMenu({
  entries,
  flatOrder,
  entryId,
  permissions,
  actions,
}: TableMenuContext): DropdownMenuOption[] {
  const entry = entries[entryId];
  if (!entry || !hasTableMenu(entry.type, permissions)) return [];

  if (!permissions.canEditEntries) {
    return isOntimeEvent(entry) ? [getEntryHeader(entry), getFlagItem(entry, actions.update)] : [];
  }

  return getEntryMenu({ entries, flatOrder, entryId, isEditing: true, actions }).map((option) =>
    // the shortcuts belong to the list, the table has none
    'shortcut' in option ? { ...option, shortcut: undefined } : option,
  );
}
