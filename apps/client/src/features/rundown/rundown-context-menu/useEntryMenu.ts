import { useQueryClient } from '@tanstack/react-query';
import { EntryId, Playback, Rundown, isOntimeEvent } from 'ontime-types';
import { MouseEvent, useCallback, useContext } from 'react';

import { getRundownCacheKey } from '../../../common/api/constants';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { getMenuPosition } from '../../../common/hooks/useContextMenu';
import { setEventPlayback } from '../../../common/hooks/useSocket';
import { useEntryCopy } from '../../../common/stores/entryCopyStore';
import { getSelectionIndex } from '../../../common/stores/eventSelectionStore';
import { runtimeStore } from '../../../common/stores/runtime';
import { AppMode } from '../../../ontimeConfig';
import { useEditModal } from '../../../views/cuesheet/cuesheet-edit-modal/useEditModal';
import { useRenumberCuesDialogStore } from '../renumber-cues-dialog/RenumberCuesDialog';
import { pasteClipboard } from '../rundownClipboard';
import { EditInModalContext } from '../split/EditInModalContext';
import { useEditEntry } from '../useEditEntry';
import { useEditorFollowMode } from '../useEditorFollowMode';
import { selectSwapEventId, useEventIdSwapping } from '../useEventIdSwapping';
import { getEntryMenu } from './entryMenu.utils';
import { useContextMenuStore } from './RundownContextMenu';
import { useAddEntry } from './useAddEntry';

/**
 * Opens the context menu of an entry, the same menu from its row and from its title.
 * The options are built when it opens, so rows hold no subscriptions for it.
 */
export function useEntryMenu() {
  const queryClient = useQueryClient();
  const scope = useRundownScope();
  const entryActions = useEntryActionsContext();
  const editEntry = useEditEntry();
  const { editorMode, setEditorMode } = useEditorFollowMode();
  const isEditInModal = useContext(EditInModalContext);
  const addEntry = useAddEntry();
  const setContextMenu = useContextMenuStore((state) => state.setContextMenu);

  return useCallback(
    (event: MouseEvent<HTMLElement>, entryId: EntryId) => {
      event.preventDefault();

      const { rundownId, scopeId, selectionStore, isLoaded, followsLoaded } = scope;
      const rundown = queryClient.getQueryData<Rundown>(getRundownCacheKey(rundownId));
      if (!rundown) return;

      const { entries, flatOrder } = rundown;
      const { selectedEvents, getCopyIds, clearSelectedEvents, unselect } = selectionStore.getState();
      const isMulti = selectedEvents.size > 1 && selectedEvents.has(entryId);
      const selectedIds = () => Array.from(selectedEvents);
      const isEditing = editorMode === AppMode.Edit;
      // titles stand outside the split context, so the url tells whether the side editor gave way to a split
      const opensInModal = isEditInModal || new URLSearchParams(window.location.search).has('split');

      const edit = (() => {
        if (!isEditing) return () => editEntry(entryId, getSelectionIndex(entries, flatOrder, entryId));
        if (!opensInModal) return null;
        return () => useEditModal.getState().setEditableEntry(entryId, rundownId, scopeId);
      })();

      const { swap, markForSwap } = (() => {
        const store = useEventIdSwapping.getState();
        const markedId = selectSwapEventId(store, rundownId);
        const marked = markedId ? entries[markedId] : undefined;
        return {
          markForSwap: () => store.setSelectedEventId(entryId, rundownId),
          swap:
            marked && isOntimeEvent(marked) && marked.id !== entryId
              ? {
                  cue: marked.cue,
                  run: () => {
                    entryActions.swapEvents(marked.id, entryId);
                    store.clearSelectedEventId();
                  },
                }
              : null,
        };
      })();

      const options = getEntryMenu({
        entries,
        entryId,
        selectedEvents,
        isEditing,
        actions: {
          edit,
          editSelection: () => setEditorMode(AppMode.Edit),
          playback:
            isLoaded && followsLoaded
              ? {
                  start: () => setEventPlayback.startEvent(entryId),
                  load: () => setEventPlayback.loadEvent(entryId),
                  isRolling: runtimeStore.getState().timer.playback === Playback.Roll,
                }
              : null,
          update: (patch) => entryActions.updateEntry({ id: entryId, ...patch }),
          linkSelection: (linkStart) => entryActions.batchUpdateEvents({ linkStart }, selectedIds()),
          groupSelection: () => {
            entryActions.groupEntries(selectedIds());
            clearSelectedEvents();
          },
          renumberSelection: () => useRenumberCuesDialogStore.getState().onOpen(scopeId),
          matchGroupDuration: () => entryActions.matchGroupDuration(entryId),
          markForSwap,
          swap,
          insert: (type, position) => addEntry(type, position === 'above' ? { before: entryId } : { after: entryId }),
          clone: () => entryActions.clone(entryId, { after: entryId }),
          copy: () => useEntryCopy.getState().setEntryCopyIds(isMulti ? getCopyIds() : [entryId], rundownId),
          cut: () => useEntryCopy.getState().setEntryCopyIds([entryId], rundownId, 'cut'),
          paste:
            useEntryCopy.getState().entryCopyIds.length > 0
              ? () => pasteClipboard(entryId, { rundownId, selectionStore }, entryActions)
              : null,
          ungroup: () => entryActions.ungroup(entryId),
          makePermanent: () => entryActions.applyDelay(entryId),
          remove: () => {
            if (isMulti) {
              const ids = selectedIds();
              clearSelectedEvents();
              entryActions.deleteEntry(ids);
              return;
            }
            entryActions.deleteEntry([entryId]);
            unselect(entryId);
          },
        },
      });

      if (options.length === 0) return;
      setContextMenu(getMenuPosition(event), options, scopeId);
    },
    [addEntry, editEntry, editorMode, entryActions, isEditInModal, queryClient, scope, setContextMenu, setEditorMode],
  );
}
