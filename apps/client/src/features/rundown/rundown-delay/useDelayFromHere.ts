import { useQueryClient } from '@tanstack/react-query';
import { EntryId, Rundown, SupportedEntry, isOntimeEvent } from 'ontime-types';
import { useCallback } from 'react';

import { getRundownCacheKey } from '../../../common/api/constants';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { requestFieldFocus } from '../common/fieldFocus';
import { useAddEntry } from '../rundown-context-menu/useAddEntry';
import { getDelayBefore } from './delay.utils';

/** Types in the delay which starts at an event, and adds it if there is none */
export function useDelayFromHere() {
  const queryClient = useQueryClient();
  const { rundownId, selectionStore } = useRundownScope();
  const addEntry = useAddEntry();

  return useCallback(
    (eventId: EntryId) => {
      const rundown = queryClient.getQueryData<Rundown>(getRundownCacheKey(rundownId));
      const event = rundown?.entries[eventId];
      // a skipped event has no time to move
      if (!rundown || !isOntimeEvent(event) || event.skip) return;

      const existing = getDelayBefore(eventId, rundown.entries, rundown.flatOrder);
      if (!existing) {
        void addEntry(SupportedEntry.Delay, { before: eventId });
        return;
      }
      requestFieldFocus(existing.id, 'duration');
      selectionStore.getState().selectAndReveal(existing.id);
    },
    [addEntry, queryClient, rundownId, selectionStore],
  );
}
