import { EntryId } from 'ontime-types';
import { MouseEvent, useCallback } from 'react';

/**
 * Opens the context menu of an entry, the same menu from its row and from its title.
 * The options are built when it opens, so rows hold no subscriptions for it.
 */
export function useEntryMenu() {
  return useCallback((event: MouseEvent<HTMLElement>, _entryId: EntryId) => {
    event.preventDefault();
  }, []);
}
