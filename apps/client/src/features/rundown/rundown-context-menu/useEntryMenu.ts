import { useQueryClient } from '@tanstack/react-query';
import { EntryId, Playback, Rundown, isOntimeEvent } from 'ontime-types';
import { MouseEvent, useCallback } from 'react';

import { getRundownCacheKey } from '../../../common/api/constants';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { getMenuPosition } from '../../../common/hooks/useContextMenu';
import { setEventPlayback } from '../../../common/hooks/useSocket';
import { useEntryCopy } from '../../../common/stores/entryCopyStore';
import { runtimeStore } from '../../../common/stores/runtime';
import { AppMode } from '../../../ontimeConfig';
import { useSidePanel } from '../../../views/editor/useSidePanel';
import { useRenumberCuesDialogStore } from '../renumber-cues-dialog/RenumberCuesDialog';
import { useDelayFromHere } from '../rundown-delay/useDelayFromHere';
import { pasteClipboard } from '../rundownClipboard';
import { useEditInModal } from '../useEditEntry';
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
  const editInModal = useEditInModal();
  const { editorMode, setEditorMode } = useEditorFollowMode();
  const { open: openSide } = useSidePanel(AppMode.Edit);
  const addEntry = useAddEntry();
  const delayFromHere = useDelayFromHere();
  const setContextMenu = useContextMenuStore((state) => state.setContextMenu);

  return useCallback(
    (event: MouseEvent<HTMLElement>, entryId: EntryId) => {
      event.preventDefault();

      const { rundownId, scopeId, selectionStore, isLoaded, followsLoaded } = scope;
      const rundown = queryClient.getQueryData<Rundown>(getRundownCacheKey(rundownId));
      if (!rundown) return;

      const { entries, flatOrder } = rundown;
      const { selectedEvents, getCopyIds, clearSelectedEvents, unselect, isListShown } = selectionStore.getState();
      const isMulti = selectedEvents.size > 1 && selectedEvents.has(entryId);
      const selectedIds = () => Array.from(selectedEvents);
      const isEditing = editorMode === AppMode.Edit;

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
        flatOrder,
        entryId,
        selectedEvents,
        isEditing,
        actions: {
          edit: () => editInModal(entryId),
          editSelection: () => {
            // only the side edits several, a split would take its place
            setEditorMode(AppMode.Edit, { closeSplit: true });
            openSide();
          },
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
          // a closing menu gives the focus back, which the field takes after it
          delayFromHere: isListShown ? () => requestAnimationFrame(() => delayFromHere(entryId)) : null,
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
    [
      addEntry,
      delayFromHere,
      editInModal,
      editorMode,
      entryActions,
      openSide,
      queryClient,
      scope,
      setContextMenu,
      setEditorMode,
    ],
  );
}
