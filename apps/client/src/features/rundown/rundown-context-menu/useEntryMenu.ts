import { useQueryClient } from '@tanstack/react-query';
import { EntryId, Rundown, isOntimeEvent } from 'ontime-types';
import { MouseEvent, useCallback } from 'react';

import { getRundownCacheKey } from '../../../common/api/constants';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { getMenuPosition } from '../../../common/hooks/useContextMenu';
import { useEntryCopy } from '../../../common/stores/entryCopyStore';
import { AppMode } from '../../../ontimeConfig';
import { useSidePanel } from '../../../views/editor/useSidePanel';
import { useRenumberCuesDialogStore } from '../renumber-cues-dialog/RenumberCuesDialog';
import { useEditorFollowMode } from '../useEditorFollowMode';
import { getEntryMenu, getSelectionMenu } from './entryMenu.utils';
import { useContextMenuStore } from './RundownContextMenu';
import { useAddEntry } from './useAddEntry';
import { useEntryMenuActions } from './useEntryMenuActions';
import { useEventListActions } from './useEventListActions';

/**
 * Opens the context menu of an entry, the same menu from its row and from its title.
 * The options are built when it opens, so rows hold no subscriptions for it.
 */
export function useEntryMenu() {
  const queryClient = useQueryClient();
  const scope = useRundownScope();
  const entryActions = useEntryActionsContext();
  const getActions = useEntryMenuActions();
  const getListActions = useEventListActions();
  const { editorMode, setEditorMode } = useEditorFollowMode();
  const { open: openSide } = useSidePanel(AppMode.Edit);
  const addEntry = useAddEntry();
  const setContextMenu = useContextMenuStore((state) => state.setContextMenu);

  return useCallback(
    (event: MouseEvent<HTMLElement>, entryId: EntryId) => {
      event.preventDefault();

      const { rundownId, scopeId, selectionStore } = scope;
      const rundown = queryClient.getQueryData<Rundown>(getRundownCacheKey(rundownId));
      if (!rundown) return;

      const { entries, flatOrder } = rundown;
      const { selectedEvents, getCopyIds, clearSelectedEvents } = selectionStore.getState();
      const isEditing = editorMode === AppMode.Edit;
      const actions = getActions(entryId);

      const getOptions = () => {
        if (isOntimeEvent(entries[entryId]) && selectedEvents.size > 1 && selectedEvents.has(entryId)) {
          const selectedIds = () => Array.from(selectedEvents);
          return getSelectionMenu({
            entries,
            selectedEvents,
            isEditing,
            actions: {
              edit: () => {
                // only the side edits several, a split would take its place
                setEditorMode(AppMode.Edit, { closeSplit: true });
                openSide();
              },
              link: (linkStart) => entryActions.batchUpdateEvents({ linkStart }, selectedIds()),
              group: () => {
                entryActions.groupEntries(selectedIds());
                clearSelectedEvents();
              },
              renumber: () => useRenumberCuesDialogStore.getState().onOpen(scopeId),
              copy: () => useEntryCopy.getState().setEntryCopyIds(getCopyIds(), rundownId),
              paste: actions.paste,
              remove: () => {
                const ids = selectedIds();
                clearSelectedEvents();
                entryActions.deleteEntry(ids);
              },
            },
          });
        }

        return getEntryMenu({
          entries,
          flatOrder,
          entryId,
          isEditing,
          actions: {
            ...actions,
            list: getListActions(entryId, entries),
            insert: (type, position) => addEntry(type, position === 'above' ? { before: entryId } : { after: entryId }),
            move: null,
          },
        });
      };

      const options = getOptions();
      if (options.length === 0) return;
      setContextMenu(getMenuPosition(event), options, scopeId);
    },
    [
      addEntry,
      editorMode,
      entryActions,
      getActions,
      getListActions,
      openSide,
      queryClient,
      scope,
      setContextMenu,
      setEditorMode,
    ],
  );
}
