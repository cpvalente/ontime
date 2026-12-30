import { EntryId, Playback, Rundown, isOntimeEvent } from 'ontime-types';
import { useCallback } from 'react';

import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { setEventPlayback } from '../../../common/hooks/useSocket';
import { ConnectionStatus, useConnectionStore } from '../../../common/stores/connectionStore';
import { runtimeStore } from '../../../common/stores/runtime';
import { useDelayFromHere } from '../rundown-delay/useDelayFromHere';
import { selectSwapEventId, useEventIdSwapping } from '../useEventIdSwapping';
import type { EventListActions } from './entryMenu.utils';

/** What the menu of an event offers in the editor, the same in its list and its table */
export function useEventListActions() {
  const { rundownId, selectionStore, isLoaded, followsLoaded } = useRundownScope();
  const { swapEvents } = useEntryActionsContext();
  const delayFromHere = useDelayFromHere();

  return useCallback(
    (entryId: EntryId, entries: Rundown['entries']): EventListActions => {
      const swapStore = useEventIdSwapping.getState();
      const markedId = selectSwapEventId(swapStore, rundownId);
      const marked = markedId ? entries[markedId] : undefined;
      const { isListShown } = selectionStore.getState();

      return {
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
                  swapEvents(marked.id, entryId);
                  swapStore.clearSelectedEventId();
                },
              }
            : null,
      };
    },
    [delayFromHere, followsLoaded, isLoaded, rundownId, selectionStore, swapEvents],
  );
}
