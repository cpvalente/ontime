import { useQueryClient } from '@tanstack/react-query';
import { EntryId, Rundown } from 'ontime-types';
import { MouseEvent, useCallback } from 'react';

import { getRundownCacheKey } from '../../../../common/api/constants';
import { useEntryActionsContext } from '../../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../../common/context/RundownScopeContext';
import { getMenuPosition } from '../../../../common/hooks/useContextMenu';
import { useContextMenuStore } from '../../../../features/rundown/rundown-context-menu/RundownContextMenu';
import { useAddEntry } from '../../../../features/rundown/rundown-context-menu/useAddEntry';
import { useEntryMenuActions } from '../../../../features/rundown/rundown-context-menu/useEntryMenuActions';
import { moveDown, moveUp } from '../../../../features/rundown/rundown.utils';
import { useCuesheetPermissions } from '../../useTablePermissions';
import { getTableMenu } from './tableMenu.utils';

/**
 * Opens the menu of an entry in the table.
 * The options are built when it opens, so rows hold no subscriptions for it.
 */
export function useTableMenu() {
  const queryClient = useQueryClient();
  const { rundownId, scopeId } = useRundownScope();
  const { move } = useEntryActionsContext();
  const addEntry = useAddEntry();
  const getActions = useEntryMenuActions();
  const setContextMenu = useContextMenuStore((state) => state.setContextMenu);

  return useCallback(
    (event: MouseEvent<HTMLElement>, entryId: EntryId) => {
      const rundown = queryClient.getQueryData<Rundown>(getRundownCacheKey(rundownId));
      if (!rundown?.entries[entryId]) return;
      const { entries, flatOrder } = rundown;

      const canMoveUp = moveUp(entryId, flatOrder, entries).destinationId !== null;
      const canMoveDown = moveDown(entryId, flatOrder, entries).destinationId !== null;

      const options = getTableMenu({
        entries,
        flatOrder,
        entryId,
        permissions: useCuesheetPermissions.getState(),
        actions: {
          ...getActions(entryId),
          // the show is run from the editor
          list: null,
          insert: (type, position) =>
            // the cells of the table do not wait to be typed in
            void addEntry(type, position === 'above' ? { before: entryId } : { after: entryId }, null, false),
          move: {
            up: canMoveUp ? () => void move(entryId, 'up') : null,
            down: canMoveDown ? () => void move(entryId, 'down') : null,
          },
        },
      });

      if (options.length === 0) return;
      setContextMenu(getMenuPosition(event), options, scopeId);
    },
    [addEntry, getActions, move, queryClient, rundownId, scopeId, setContextMenu],
  );
}
