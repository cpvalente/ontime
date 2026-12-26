import { useQueryClient } from '@tanstack/react-query';
import { MaybeString, OntimeEntry, Rundown, SupportedEntry } from 'ontime-types';
import { useCallback } from 'react';

import { getRundownCacheKey } from '../../../common/api/constants';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import type { EventOptions } from '../../../common/hooks/useEntryAction';
import { requestFieldFocus } from '../common/fieldFocus';

/** Adds an entry to the rundown of the scope and selects it, ready to type its title */
export function useAddEntry() {
  const queryClient = useQueryClient();
  const { rundownId, selectionStore } = useRundownScope();
  const { addEntry } = useEntryActionsContext();

  return useCallback(
    /** the parent is only needed without an anchor, eg: in an empty group */
    async (type: SupportedEntry, options?: EventOptions, parent: MaybeString = null) => {
      const readEntries = () => queryClient.getQueryData<Rundown>(getRundownCacheKey(rundownId))?.entries ?? {};
      const entries = readEntries();
      const known = new Set(Object.keys(entries));

      // groups do not nest, a group goes beside the group of its anchor
      const outOfGroups = (anchorId: MaybeString = null) => {
        const anchor = anchorId ? entries[anchorId] : undefined;
        if (type !== SupportedEntry.Group || !anchor || !('parent' in anchor)) return anchorId ?? undefined;
        return anchor.parent ?? anchor.id;
      };

      await addEntry({ type, ...(parent && { parent }) } as Partial<OntimeEntry>, {
        after: outOfGroups(options?.after),
        before: outOfGroups(options?.before),
      });
      // the id is given by the action, it does not come back to us
      const addedId = Object.keys(readEntries()).find((id) => !known.has(id));
      if (!addedId) return;
      if (type !== SupportedEntry.Delay) requestFieldFocus(addedId, 'title');
      selectionStore.getState().selectAndReveal(addedId);
    },
    [addEntry, queryClient, rundownId, selectionStore],
  );
}
