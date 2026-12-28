import { useQueryClient } from '@tanstack/react-query';
import { EntryId, Playback, Rundown, isOntimeEvent } from 'ontime-types';
import { MouseEvent, useCallback } from 'react';

import { getRundownCacheKey } from '../../../common/api/constants';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { getMenuPosition } from '../../../common/hooks/useContextMenu';
import { setEventPlayback } from '../../../common/hooks/useSocket';
import { ConnectionStatus, useConnectionStore } from '../../../common/stores/connectionStore';
import { useEntryCopy } from '../../../common/stores/entryCopyStore';
import { runtimeStore } from '../../../common/stores/runtime';
import { AppMode } from '../../../ontimeConfig';
import { useSidePanel } from '../../../views/editor/useSidePanel';
import { useRenumberCuesDialogStore } from '../renumber-cues-dialog/RenumberCuesDialog';
import { useDelayFromHere } from '../rundown-delay/useDelayFromHere';
import { useEditorFollowMode } from '../useEditorFollowMode';
import { selectSwapEventId, useEventIdSwapping } from '../useEventIdSwapping';
import { getEntryMenu, getSelectionMenu } from './entryMenu.utils';
import { useContextMenuStore } from './RundownContextMenu';
import { useAddEntry } from './useAddEntry';
import { useEntryMenuActions } from './useEntryMenuActions';

/**
 * Opens the context menu of an entry, the same menu from its row and from its title.
 * The options are built when it opens, so rows hold no subscriptions for it.
 */
export function useEntryMenu() {
  const queryClient = useQueryClient();
  const scope = useRundownScope();
  const entryActions = useEntryActionsContext();
  const getActions = useEntryMenuActions();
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
      const { selectedEvents, getCopyIds, clearSelectedEvents, isListShown } = selectionStore.getState();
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

        const swapStore = useEventIdSwapping.getState();
        const markedId = selectSwapEventId(swapStore, rundownId);
        const marked = markedId ? entries[markedId] : undefined;

        return getEntryMenu({
          entries,
          flatOrder,
          entryId,
          isEditing,
          actions: {
            ...actions,
            list: {
              playback:
                isLoaded && followsLoaded
                  ? {
                      start: () => setEventPlayback.startEvent(entryId),
                      load: () => setEventPlayback.loadEvent(entryId),
                      isRolling: runtimeStore.getState().timer.playback === Playback.Roll,
                      isConnected: useConnectionStore.getState().status === ConnectionStatus.Connected,
                    }
                  : null,
              // a closing menu gives the focus back, which the field takes after it
              delayFromHere: isListShown ? () => requestAnimationFrame(() => delayFromHere(entryId)) : null,
              markForSwap: () => swapStore.setSelectedEventId(entryId, rundownId),
              swap:
                marked && isOntimeEvent(marked) && marked.id !== entryId
                  ? {
                      cue: marked.cue,
                      run: () => {
                        entryActions.swapEvents(marked.id, entryId);
                        swapStore.clearSelectedEventId();
                      },
                    }
                  : null,
            },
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
      delayFromHere,
      editorMode,
      entryActions,
      getActions,
      openSide,
      queryClient,
      scope,
      setContextMenu,
      setEditorMode,
    ],
  );
}
