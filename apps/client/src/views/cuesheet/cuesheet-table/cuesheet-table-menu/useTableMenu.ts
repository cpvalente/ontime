import { useQueryClient } from '@tanstack/react-query';
import { EntryId, Rundown } from 'ontime-types';
import { MouseEvent, useMemo } from 'react';

import { getRundownCacheKey } from '../../../../common/api/constants';
import type { DropdownMenuOption } from '../../../../common/components/dropdown-menu/DropdownMenu';
import { useEntryActionsContext } from '../../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../../common/context/RundownScopeContext';
import { getMenuPosition } from '../../../../common/hooks/useContextMenu';
import { useContextMenuStore } from '../../../../features/rundown/rundown-context-menu/RundownContextMenu';
import { useAddEntry } from '../../../../features/rundown/rundown-context-menu/useAddEntry';
import { useEntryMenuActions } from '../../../../features/rundown/rundown-context-menu/useEntryMenuActions';
import { useEventListActions } from '../../../../features/rundown/rundown-context-menu/useEventListActions';
import { moveDown, moveUp } from '../../../../features/rundown/rundown.utils';
import { useCuesheetPermissions } from '../../useTablePermissions';
import { getTableMenu } from './tableMenu.utils';

export interface TableMenu {
  /** what the user may do with an entry, empty where it has no menu */
  getOptions: (entryId: EntryId) => DropdownMenuOption[];
  /** the opener takes the focus back once the menu closes */
  open: (event: MouseEvent<HTMLElement>, entryId: EntryId, opener?: HTMLElement) => void;
}

/**
 * The menu of the entries in the table.
 * The options are built when it opens, so rows hold no subscriptions for it.
 */
export function useTableMenu(isEditing: boolean, isInEditor: boolean): TableMenu {
  const queryClient = useQueryClient();
  const { rundownId, scopeId } = useRundownScope();
  const { move } = useEntryActionsContext();
  const addEntry = useAddEntry();
  const getActions = useEntryMenuActions();
  const getListActions = useEventListActions();
  const setContextMenu = useContextMenuStore((state) => state.setContextMenu);

  return useMemo(() => {
    const getOptions = (entryId: EntryId) => {
      const rundown = queryClient.getQueryData<Rundown>(getRundownCacheKey(rundownId));
      if (!rundown?.entries[entryId]) return [];
      const { entries, flatOrder } = rundown;

      const canMoveUp = moveUp(entryId, flatOrder, entries).destinationId !== null;
      const canMoveDown = moveDown(entryId, flatOrder, entries).destinationId !== null;

      return getTableMenu({
        entries,
        flatOrder,
        entryId,
        permissions: useCuesheetPermissions.getState(),
        isEditing,
        actions: {
          ...getActions(entryId),
          // the show is run from the editor
          list: isInEditor ? getListActions(entryId, entries) : null,
          insert: (type, position) =>
            // the cells of the table do not wait to be typed in
            void addEntry(type, position === 'above' ? { before: entryId } : { after: entryId }, null, false),
          move: {
            up: canMoveUp ? () => void move(entryId, 'up') : null,
            down: canMoveDown ? () => void move(entryId, 'down') : null,
          },
        },
      });
    };

    return {
      getOptions,
      open: (event, entryId, opener) => {
        const options = getOptions(entryId);
        // the menu of the browser stays where there is none of ours
        if (options.length === 0) return;
        event.preventDefault();
        setContextMenu(getMenuPosition(event, opener), options, scopeId, opener);
      },
    };
  }, [
    addEntry,
    getActions,
    getListActions,
    isEditing,
    isInEditor,
    move,
    queryClient,
    rundownId,
    scopeId,
    setContextMenu,
  ]);
}
