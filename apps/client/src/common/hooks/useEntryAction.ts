import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  EntryId,
  MaybeNumber,
  MaybeString,
  OntimeDelay,
  OntimeEntry,
  OntimeEvent,
  OntimeGroup,
  OntimeMilestone,
  PasteEntries,
  PatchWithId,
  Rundown,
  SupportedEntry,
  TimeField,
  isOntimeEvent,
  isOntimeGroup,
} from 'ontime-types';
import {
  addToRundown,
  createDelay,
  createEvent,
  createGroup,
  createMilestone,
  generateId,
  getInsertAfterId,
  resolveInsertParent,
  swapEventData,
} from 'ontime-utils';
import { useCallback, useMemo, useRef } from 'react';

import { moveDown, moveUp, orderEntries } from '../../features/rundown/rundown.utils';
import { getRundownCacheKey, getRundownMutationKey } from '../api/constants';
import {
  ReorderEntry,
  deleteEntries,
  patchReorderEntry,
  postAddEntry,
  postCloneEntry,
  postMoveEntries,
  postPasteEntries,
  patchRenumberCues,
  putBatchEditEvents,
  putEditEntry,
  requestApplyDelay,
  requestDeleteAll,
  requestEventSwap,
  requestGroupEntries,
  requestUngroup,
  requestFitGroupTarget,
} from '../api/rundown';
import { logAxiosError } from '../api/utils';
import {
  AnnouncedChange,
  getAnnouncedChanges,
  getTimePatch,
  isStaleRundown,
  optimisticDeleteEntries,
  patchEntry,
} from './entryAction.utils';

export type EventOptions = Partial<{
  // options of any new entries (event / delay / group)
  after: MaybeString;
  before: MaybeString;
}>;

type ClientInsertOptions = {
  after?: EntryId;
  before?: EntryId;
};

export type EntryActions = ReturnType<typeof useEntryActions>;

/**
 * Gather utilities for actions on entries of a rundown.
 * Components reach these through the rundown scope, see RundownScopeProvider.
 */
export function useEntryActions(scopedRundownId: string) {
  const queryClient = useQueryClient();
  // changes are sent in order: a new entry can be edited, moved or deleted before the server has saved it
  const mutationKey = getRundownMutationKey(scopedRundownId);
  const inOrder = { mutationKey, scope: { id: mutationKey.join('-') } };

  /** While later changes wait, the server does not know them yet and its rundown would undo what is on screen */
  const hasLaterChanges = useCallback(
    () => queryClient.isMutating({ mutationKey: getRundownMutationKey(scopedRundownId) }) > 1,
    [queryClient, scopedRundownId],
  );

  /** Whether a change to another rundown is on its way, which will refetch it */
  const isChanging = (rundownId: string) =>
    queryClient.isMutating({ mutationKey: getRundownMutationKey(rundownId) }) > 0;

  /** Fetches the rundown after a change, the last of the waiting changes does it for all */
  const refetchRundown = async (rundownId: string) => {
    if (hasLaterChanges()) return;
    await queryClient.invalidateQueries({ queryKey: getRundownCacheKey(rundownId) });
  };

  /**
   * Returns the currently loaded rundown
   */
  const getCurrentRundownData = useCallback(() => {
    return queryClient.getQueryData<Rundown>(getRundownCacheKey(scopedRundownId));
  }, [queryClient, scopedRundownId]);

  /**
   * Writes a rundown the server returned, unless the cache already holds a later revision
   * Responses can land out of order, the one for an earlier mutation must not undo a later one
   */
  const applyRundownResponse = useCallback(
    (queryKey: QueryKey, { id, title, order, flatOrder, entries, revision }: Rundown) => {
      if (hasLaterChanges()) return;
      if (isStaleRundown(queryClient.getQueryData<Rundown>(queryKey), revision)) return;
      queryClient.setQueryData<Rundown>(queryKey, { id, title, order, flatOrder, entries, revision });
    },
    [hasLaterChanges, queryClient],
  );

  /**
   * Looks for an entry with a given ID in the currently loaded rundown
   */
  const getEntryById = useCallback(
    (eventId: EntryId): OntimeEntry | undefined => {
      const cachedRundown = getCurrentRundownData();
      if (!cachedRundown?.entries) {
        return;
      }
      return cachedRundown.entries[eventId];
    },
    [getCurrentRundownData],
  );

  /**
   * Calls mutation to add new entry
   * @private
   */
  const { mutateAsync: addEntryMutation } = useMutation({
    ...inOrder,
    mutationFn: ([rundownId, entry]: [string, PatchWithId & ClientInsertOptions]) => postAddEntry(rundownId, entry),
    onMutate: async ([rundownId, entry]) => {
      const queryKey = getRundownCacheKey(rundownId);
      await queryClient.cancelQueries({ queryKey });

      const previousData = queryClient.getQueryData<Rundown>(queryKey);

      if (previousData) {
        const optimisticEntry = createOptimisticEntry(entry);
        const parentId = resolveInsertParent(previousData, entry);
        const maybeParent = parentId ? previousData.entries[parentId] : null;
        const parent = maybeParent && isOntimeGroup(maybeParent) ? maybeParent : null;
        const afterId = getInsertAfterId(previousData, parent, entry.after, entry.before);

        // create a mutable copy — addToRundown mutates in place using immutable array operations
        const newRundown: Rundown = {
          ...previousData,
          entries: { ...previousData.entries },
          revision: -1,
        };

        // copy the parent group so we don't mutate the original
        if (parent && parentId) {
          newRundown.entries[parentId] = { ...parent, entries: [...parent.entries] };
        }

        addToRundown(
          newRundown,
          optimisticEntry,
          parent ? (newRundown.entries[parent.id] as OntimeGroup) : null,
          afterId,
          entry.before ?? null,
        );

        queryClient.setQueryData<Rundown>(queryKey, newRundown);
      }

      return { previousData, queryKey };
    },
    onSuccess: (response, _variables, context) => {
      if (!response.data || !context?.queryKey || hasLaterChanges()) return;

      const serverEntry = response.data;
      const currentData = queryClient.getQueryData<Rundown>(context.queryKey);

      if (currentData) {
        queryClient.setQueryData<Rundown>(context.queryKey, {
          ...currentData,
          entries: { ...currentData.entries, [serverEntry.id]: serverEntry },
        });
      }
    },
    onError: (_error, _variables, context) => {
      if (context?.previousData && context?.queryKey) {
        queryClient.setQueryData<Rundown>(context.queryKey, context.previousData);
      }
    },
    onSettled: (_data, _error, [rundownId]) => {
      void refetchRundown(rundownId);
    },
  });

  /**
   * Adds an entry to rundown
   */
  const addEntry = useCallback(
    async (entry: Partial<OntimeEntry>, options?: EventOptions) => {
      const rundownData = getCurrentRundownData();
      const rundownId = rundownData?.id;

      if (!rundownId) {
        throw new Error('Rundown not initialised');
      }

      const newEntry: PatchWithId & ClientInsertOptions = { ...entry, id: entry.id ?? generateId() };

      // handle adding options that concern all event types
      if (options?.after) {
        newEntry.after = options.after;
      }
      if (options?.before) {
        newEntry.before = options.before;
      }

      try {
        await addEntryMutation([rundownId, newEntry]);
      } catch (error) {
        logAxiosError('Failed adding event', error);
      }
    },
    [getCurrentRundownData, addEntryMutation],
  );

  /**
   * Calls mutation to clone a selection
   * @private
   */
  const { mutateAsync: cloneEntryMutation } = useMutation({
    ...inOrder,
    mutationFn: ([rundownId, entryId, options]: Parameters<typeof postCloneEntry>) =>
      postCloneEntry(rundownId, entryId, options),
    onMutate: ([rundownId]) => queryClient.cancelQueries({ queryKey: getRundownCacheKey(rundownId) }),
    onSettled: (_data, _error, [rundownId]) => refetchRundown(rundownId),
  });

  /**
   * Clone an entry
   */
  const clone = useCallback(
    async (entryId: EntryId, options?: ClientInsertOptions) => {
      try {
        const rundownId = getCurrentRundownData()?.id;
        if (!rundownId) {
          throw new Error('Rundown not initialised');
        }

        await cloneEntryMutation([rundownId, entryId, options]);
      } catch (error) {
        logAxiosError('Error cloning entry', error);
      }
    },
    [cloneEntryMutation, getCurrentRundownData],
  );

  /**
   * Calls mutation to paste copies of entries
   * @private
   */
  const { mutateAsync: pasteEntriesMutation } = useMutation({
    ...inOrder,
    mutationFn: ([rundownId, payload]: Parameters<typeof postPasteEntries>) => postPasteEntries(rundownId, payload),
    onMutate: ([rundownId]) => queryClient.cancelQueries({ queryKey: getRundownCacheKey(rundownId) }),
    onSuccess: ({ data }, [rundownId]) => applyRundownResponse(getRundownCacheKey(rundownId), data.rundown),
    onSettled: (_data, _error, [rundownId]) => refetchRundown(rundownId),
  });

  /**
   * Pastes copies of entries of any rundown into this one
   * Resolves to the pasted ids once the rundown in the cache has them, or to none if the paste failed
   */
  const pasteEntries = useCallback(
    async (payload: PasteEntries): Promise<EntryId[]> => {
      try {
        const rundownId = getCurrentRundownData()?.id;
        if (!rundownId) {
          throw new Error('Rundown not initialised');
        }

        const { data } = await pasteEntriesMutation([rundownId, payload]);
        return data.pastedIds;
      } catch (error) {
        logAxiosError('Error pasting entries', error);
        return [];
      }
    },
    [pasteEntriesMutation, getCurrentRundownData],
  );

  const { mutateAsync: moveEntriesMutation } = useMutation({
    ...inOrder,
    mutationFn: ([rundownId, payload]: Parameters<typeof postMoveEntries>) => postMoveEntries(rundownId, payload),
    // the entries leave at once, so that nobody moves them again while the server is slow, and return if it fails
    onMutate: async ([rundownId, { fromRundownId, ids }]) => {
      const sourceKey = getRundownCacheKey(fromRundownId);
      await Promise.all([
        queryClient.cancelQueries({ queryKey: getRundownCacheKey(rundownId) }),
        queryClient.cancelQueries({ queryKey: sourceKey }),
      ]);
      const previousSource = queryClient.getQueryData<Rundown>(sourceKey);
      if (previousSource) {
        const remaining = optimisticDeleteEntries(ids, previousSource);
        queryClient.setQueryData<Rundown>(sourceKey, { ...previousSource, ...remaining, revision: -1 });
      }
      return { previousSource, sourceKey };
    },
    onError: (_error, _variables, context) => {
      if (context) queryClient.setQueryData<Rundown>(context.sourceKey, context.previousSource);
    },
    onSuccess: ({ data }, [rundownId, { fromRundownId }]) => {
      applyRundownResponse(getRundownCacheKey(rundownId), data.rundown);
      if (!isChanging(fromRundownId)) applyRundownResponse(getRundownCacheKey(fromRundownId), data.source);
    },
    onSettled: (_data, _error, [rundownId, { fromRundownId }]) => {
      if (!isChanging(fromRundownId)) void refetchRundown(fromRundownId);
      return refetchRundown(rundownId);
    },
  });

  /**
   * Moves entries of another rundown into this one, they get new ids
   * Resolves to the new ids, or to none if the move failed
   */
  const moveEntries = useCallback(
    async (payload: PasteEntries): Promise<EntryId[]> => {
      try {
        const rundownId = getCurrentRundownData()?.id;
        if (!rundownId) {
          throw new Error('Rundown not initialised');
        }

        const { data } = await moveEntriesMutation([rundownId, payload]);
        return data.pastedIds;
      } catch (error) {
        logAxiosError('Error moving entries', error);
        return [];
      }
    },
    [moveEntriesMutation, getCurrentRundownData],
  );

  /**
   * Calls mutation to update existing entry
   * @private
   */
  const { mutateAsync: updateEntryMutation } = useMutation({
    ...inOrder,
    mutationFn: ([rundownId, newEvent]: Parameters<typeof putEditEntry>) => putEditEntry(rundownId, newEvent),
    // we optimistically update here
    onMutate: async ([rundownId, newEvent]) => {
      const queryKey = getRundownCacheKey(rundownId);
      // cancel ongoing queries
      await queryClient.cancelQueries({ queryKey });

      // Snapshot the previous value
      const previousData = queryClient.getQueryData<Rundown>(queryKey);
      const eventId = newEvent.id;

      if (previousData && eventId) {
        // optimistically update object
        const newRundown = { ...previousData.entries };
        const previousEntry = newRundown[eventId];
        if (previousEntry) {
          newRundown[eventId] = patchEntry(previousEntry, newEvent);
        }
        queryClient.setQueryData<Rundown>(queryKey, {
          id: previousData.id,
          title: previousData.title,
          order: previousData.order,
          flatOrder: previousData.flatOrder,
          entries: newRundown,
          revision: -1,
        });
      }

      // Return a context with the previous and new events
      return { previousData, newEvent, queryKey };
    },
    // Mutation fails, rollback undoes optimist update
    onError: (_error, _newEvent, context) => {
      if (context?.previousData && context?.queryKey) {
        queryClient.setQueryData<Rundown>(context.queryKey, context.previousData);
      }
    },
    // Mutation finished, failed or successful
    // Fetch anyway, just to be sure
    onSettled: async (_data, _error, [rundownId]) => {
      await refetchRundown(rundownId);
    },
  });

  /**
   * Updates existing entry
   */
  const updateEntry = useCallback(
    async (entry: Partial<OntimeEntry>) => {
      try {
        const rundown = getCurrentRundownData();
        if (!rundown?.id) {
          throw new Error('Rundown not initialised');
        }
        const rundownId = rundown.id;
        // a field saves as it goes away, also when another client deleted its entry
        if (entry.id && !rundown.entries[entry.id]) return;

        await updateEntryMutation([rundownId, entry]);
        return true;
      } catch (error) {
        logAxiosError('Error updating event', error);
        return false;
      }
    },
    [getCurrentRundownData, updateEntryMutation],
  );

  /**
   * Updates time of existing event
   * @param eventId {EntryId} - id of the event
   * @param field {TimeField} - field to update
   * @param value {MaybeNumber} - the new time, null leaves it for Ontime to work out
   */
  const updateTimer = useCallback(
    async (eventId: EntryId, field: TimeField, value: MaybeNumber) => {
      const rundown = getCurrentRundownData();
      if (!rundown?.id) {
        throw new Error('Rundown not initialised');
      }
      const rundownId = rundown.id;
      const event = rundown.entries[eventId];
      // a field saves as it goes away, also when another client deleted its event
      if (!event || !isOntimeEvent(event)) return;

      try {
        await updateEntryMutation([rundownId, { id: eventId, ...getTimePatch(field, value) }]);
      } catch (error) {
        logAxiosError('Error updating event', error);
      }
    },
    [getCurrentRundownData, updateEntryMutation],
  );

  /**
   * Calls mutation to fit an event to its group target duration
   * @private
   */
  const { mutateAsync: fitGroupDurationMutation } = useMutation({
    ...inOrder,
    mutationFn: ([rundownId, eventId]: Parameters<typeof requestFitGroupTarget>) =>
      requestFitGroupTarget(rundownId, eventId),
    onMutate: ([rundownId]) => queryClient.cancelQueries({ queryKey: getRundownCacheKey(rundownId) }),
    onSuccess: (response, [rundownId]) => {
      if (!response.data) return;
      applyRundownResponse(getRundownCacheKey(rundownId), response.data);
    },
    onSettled: (_data, _error, [rundownId]) => {
      void refetchRundown(rundownId);
    },
  });

  /**
   * Updates duration of existing event so it satisfies the group target duration
   * @param eventId {EntryId} - id of the event
   */
  const matchGroupDuration = useCallback(
    async (eventId: EntryId) => {
      try {
        const rundownId = getCurrentRundownData()?.id;
        if (!rundownId) {
          throw new Error('Rundown not initialised');
        }

        await fitGroupDurationMutation([rundownId, eventId]);
      } catch (error) {
        logAxiosError('Error fitting event to group duration', error);
      }
    },
    [fitGroupDurationMutation, getCurrentRundownData],
  );

  /**
   * Calls mutation to edit multiple events
   * @private
   */
  const { mutateAsync: batchUpdateEventsMutation } = useMutation({
    ...inOrder,
    mutationFn: ([rundownId, data]: Parameters<typeof putBatchEditEvents>) => putBatchEditEvents(rundownId, data),
    onMutate: async ([rundownId, data]) => {
      const queryKey = getRundownCacheKey(rundownId);
      // cancel ongoing queries
      await queryClient.cancelQueries({ queryKey });

      // Snapshot the previous value
      const previousRundown = queryClient.getQueryData<Rundown>(queryKey);

      if (previousRundown) {
        const eventIds = new Set(data.ids);
        const newRundown = { ...previousRundown.entries };

        eventIds.forEach((eventId) => {
          if (Object.hasOwn(newRundown, eventId)) {
            const event = newRundown[eventId];
            if (isOntimeEvent(event)) {
              newRundown[eventId] = patchEntry(event, data.data);
            }
          }
        });

        queryClient.setQueryData<Rundown>(queryKey, {
          id: previousRundown.id,
          title: previousRundown.title,
          order: previousRundown.order,
          flatOrder: previousRundown.flatOrder,
          entries: newRundown,
          revision: -1,
        });
      }

      // Return a context with the previous rundown
      return { previousRundown, queryKey };
    },
    onSuccess: (response, _variables, context) => {
      if (!response.data || !context?.queryKey) return;
      applyRundownResponse(context.queryKey, response.data);
    },
    onError: (_error, _newEvent, context) => {
      if (context?.queryKey) {
        queryClient.setQueryData<Rundown>(context.queryKey, context?.previousRundown);
      }
    },
    onSettled: (_data, _error, [rundownId]) => {
      void refetchRundown(rundownId);
    },
  });

  const batchUpdateEvents = useCallback(
    async (data: Partial<OntimeEvent>, eventIds: EntryId[]) => {
      try {
        const rundownId = getCurrentRundownData()?.id;
        if (!rundownId) {
          throw new Error('Rundown not initialised');
        }

        await batchUpdateEventsMutation([rundownId, { data, ids: eventIds }]);
      } catch (error) {
        logAxiosError('Error updating events', error);
      }
    },
    [batchUpdateEventsMutation, getCurrentRundownData],
  );

  const { mutateAsync: renumberCuesMutation } = useMutation({
    ...inOrder,
    mutationFn: ([rundownId, body]: Parameters<typeof patchRenumberCues>) => patchRenumberCues(rundownId, body),
    onMutate: async ([rundownId]) => {
      const queryKey = getRundownCacheKey(rundownId);
      await queryClient.cancelQueries({ queryKey });
      const previousRundown = queryClient.getQueryData<Rundown>(queryKey);
      return { previousRundown, queryKey };
    },
    onSuccess: (response, _variables, context) => {
      if (!response.data || !context?.queryKey) return;
      applyRundownResponse(context.queryKey, response.data);
    },
    onError: (_error, _vars, context) => {
      if (context?.previousRundown) queryClient.setQueryData<Rundown>(context.queryKey, context.previousRundown);
    },
    onSettled: (_data, _error, [rundownId]) => {
      void refetchRundown(rundownId);
    },
  });

  const renumberCues = useCallback(
    async (eventIds: EntryId[], prefix: string, start: string, increment: string) => {
      const rundown = getCurrentRundownData();
      const rundownId = rundown?.id;
      if (!rundownId) throw new Error('Rundown not initialized');
      try {
        await renumberCuesMutation([rundownId, { ids: eventIds, prefix, start, increment }]);
      } catch (error) {
        logAxiosError('Error renumbering cues', error);
        throw error;
      }
    },
    [getCurrentRundownData, renumberCuesMutation],
  );

  /**
   * Calls mutation to delete an entry
   * @private
   */
  const { mutateAsync: deleteEntryMutation } = useMutation({
    ...inOrder,
    mutationFn: ([rundownId, entryIds]: Parameters<typeof deleteEntries>) => deleteEntries(rundownId, entryIds),
    // we optimistically update here
    onMutate: async ([rundownId, entryIds]) => {
      const queryKey = getRundownCacheKey(rundownId);
      // cancel ongoing queries
      await queryClient.cancelQueries({ queryKey });

      // Snapshot the previous value
      const previousData = queryClient.getQueryData<Rundown>(queryKey);

      if (previousData) {
        // optimistically update object
        const { entries, order, flatOrder } = optimisticDeleteEntries(entryIds, previousData);

        queryClient.setQueryData<Rundown>(queryKey, {
          id: previousData.id,
          title: previousData.title,
          order,
          flatOrder,
          entries,
          revision: -1,
        });
      }

      // Return a context with the previous and new events
      return { previousData, queryKey };
    },

    // Mutation fails, rollback undoes optimist update
    onError: (_error, _entryIds, context) => {
      if (context?.queryKey) {
        queryClient.setQueryData<Rundown>(context.queryKey, context?.previousData);
      }
    },
    // Mutation finished, failed or successful
    // Fetch anyway, just to be sure
    onSettled: (_data, _error, [rundownId]) => {
      void refetchRundown(rundownId);
    },
  });

  /**
   * Deletes an event entry from the rundown
   */
  const deleteEntry = useCallback(
    async (entryIds: EntryId[]) => {
      try {
        const rundownId = getCurrentRundownData()?.id;
        if (!rundownId) {
          throw new Error('Rundown not initialised');
        }

        await deleteEntryMutation([rundownId, entryIds]);
      } catch (error) {
        logAxiosError('Error deleting event', error);
      }
    },
    [deleteEntryMutation, getCurrentRundownData],
  );

  /**
   * Calls mutation to delete all events
   * @private
   */
  const { mutateAsync: deleteAllEntriesMutation } = useMutation({
    ...inOrder,
    mutationFn: ([rundownId]: Parameters<typeof requestDeleteAll>) => requestDeleteAll(rundownId),
    // we optimistically update here
    onMutate: async ([rundownId]) => {
      const queryKey = getRundownCacheKey(rundownId);
      // cancel ongoing queries
      await queryClient.cancelQueries({ queryKey });

      // Snapshot the previous value
      const previousData = queryClient.getQueryData<Rundown>(queryKey);

      // optimistically update object
      queryClient.setQueryData<Rundown>(queryKey, {
        id: previousData?.id ?? 'default',
        title: previousData?.title ?? '',
        order: [],
        flatOrder: [],
        entries: {},
        revision: -1,
      });

      // Return a context with the previous and new events
      return { previousData, queryKey };
    },

    // Mutation fails, rollback optimist update
    onError: (_error, _, context) => {
      if (context?.queryKey) {
        queryClient.setQueryData<Rundown>(context.queryKey, context?.previousData);
      }
    },
    // Mutation finished, failed or successful
    // Fetch anyway, just to be sure
    onSettled: (_data, _error, [rundownId]) => {
      void refetchRundown(rundownId);
    },
  });

  /**
   * Deletes all entries in the rundown
   */
  const deleteAllEntries = useCallback(async () => {
    try {
      const rundownId = getCurrentRundownData()?.id;
      if (!rundownId) {
        throw new Error('Rundown not initialised');
      }

      await deleteAllEntriesMutation([rundownId]);
    } catch (error) {
      logAxiosError('Error deleting events', error);
    }
  }, [deleteAllEntriesMutation, getCurrentRundownData]);

  /**
   * Calls mutation to apply a delay
   * @private
   */
  const { mutateAsync: applyDelayMutation } = useMutation({
    ...inOrder,
    mutationFn: async ([rundownId, delayId]: Parameters<typeof requestApplyDelay>) => {
      // read here, once the edits before this one are saved
      const before = getCurrentRundownData();
      const response = await requestApplyDelay(rundownId, delayId);
      return { response, changes: before ? getAnnouncedChanges(before, response.data) : [] };
    },
    onMutate: ([rundownId]) => queryClient.cancelQueries({ queryKey: getRundownCacheKey(rundownId) }),
    onSuccess: ({ response }, [rundownId]) => {
      if (!response.data) return;
      applyRundownResponse(getRundownCacheKey(rundownId), response.data);
    },
    // Mutation finished, failed or successful
    onSettled: (_data, _error, [rundownId]) => {
      void refetchRundown(rundownId);
    },
  });

  /**
   * Applies a given delay
   * @returns the events which could not keep their announced start
   */
  const applyDelay = useCallback(
    async (delayEventId: EntryId): Promise<AnnouncedChange[]> => {
      try {
        const rundownId = getCurrentRundownData()?.id;
        if (!rundownId) {
          throw new Error('Rundown not initialised');
        }

        const { changes } = await applyDelayMutation([rundownId, delayEventId]);
        return changes;
      } catch (error) {
        logAxiosError('Error applying delay', error);
        return [];
      }
    },
    [applyDelayMutation, getCurrentRundownData],
  );

  /**
   * Calls mutation to dissolve a group
   * @private
   */
  const { mutateAsync: ungroupMutation } = useMutation({
    ...inOrder,
    mutationFn: ([rundownId, groupId]: Parameters<typeof requestUngroup>) => requestUngroup(rundownId, groupId),
    onMutate: ([rundownId]) => queryClient.cancelQueries({ queryKey: getRundownCacheKey(rundownId) }),
    onSuccess: (response, [rundownId]) => {
      if (!response.data) return;
      applyRundownResponse(getRundownCacheKey(rundownId), response.data);
    },
    onSettled: (_data, _error, [rundownId]) => refetchRundown(rundownId),
  });

  /**
   * Deletes a group and moves its events to the top level
   */
  const ungroup = useCallback(
    async (groupId: EntryId) => {
      try {
        const rundownId = getCurrentRundownData()?.id;
        if (!rundownId) {
          throw new Error('Rundown not initialised');
        }

        await ungroupMutation([rundownId, groupId]);
      } catch (error) {
        logAxiosError('Error dissolving group', error);
      }
    },
    [getCurrentRundownData, ungroupMutation],
  );

  /**
   * Calls mutation to create a group with a selection
   * @private
   */
  const { mutateAsync: groupEntriesMutation } = useMutation({
    ...inOrder,
    mutationFn: ([rundownId, entryIds]: Parameters<typeof requestGroupEntries>) =>
      requestGroupEntries(rundownId, entryIds),
    onMutate: ([rundownId]) => queryClient.cancelQueries({ queryKey: getRundownCacheKey(rundownId) }),
    onSuccess: (response, [rundownId]) => {
      if (!response.data) return;
      applyRundownResponse(getRundownCacheKey(rundownId), response.data);
    },
    onSettled: (_data, _error, [rundownId]) => refetchRundown(rundownId),
  });

  /**
   * Create a group with a selection
   */
  const groupEntries = useCallback(
    async (entryIds: EntryId[]) => {
      if (entryIds.length === 0) return;

      try {
        const rundownData = getCurrentRundownData();
        const rundownId = rundownData?.id;
        if (!rundownId) {
          throw new Error('Rundown not initialised');
        }

        if (entryIds.length === 1) {
          await groupEntriesMutation([rundownId, entryIds]);
        } else {
          // the user selection may be out of order
          const orderedIds = orderEntries(entryIds, rundownData.flatOrder);
          await groupEntriesMutation([rundownId, orderedIds]);
        }
      } catch (error) {
        logAxiosError('Error grouping entries', error);
      }
    },
    [getCurrentRundownData, groupEntriesMutation],
  );

  /**
   * Calls mutation to reorder an entry
   * @private
   */
  const { mutateAsync: reorderEntryMutation } = useMutation({
    ...inOrder,
    mutationFn: ([rundownId, data]: Parameters<typeof patchReorderEntry>) => patchReorderEntry(rundownId, data),
    onMutate: ([rundownId]) => queryClient.cancelQueries({ queryKey: getRundownCacheKey(rundownId) }),
    onSuccess: (response, [rundownId]) => {
      if (!response.data) return;
      applyRundownResponse(getRundownCacheKey(rundownId), response.data);
    },
    // not awaited, the response already holds the new order and queued moves should not wait for a refetch
    onSettled: (_data, _error, [rundownId]) => {
      void refetchRundown(rundownId);
    },
  });

  /**
   * Moves are computed from the cached order
   * each waits for the previous to land, so moves made faster than the server replies all apply
   */
  const pendingMove = useRef<Promise<unknown>>(Promise.resolve());

  /**
   * Computes and requests a one step move from the cached order
   * @private
   */
  const moveFromCache = useCallback(
    async (entryId: EntryId, direction: 'up' | 'down') => {
      try {
        const rundownData = getCurrentRundownData();
        const rundownId = rundownData?.id;
        if (!rundownId) {
          throw new Error('Rundown not initialised');
        }

        const { destinationId, order } =
          direction === 'up'
            ? moveUp(entryId, rundownData.flatOrder, rundownData.entries)
            : moveDown(entryId, rundownData.flatOrder, rundownData.entries);

        if (!destinationId) {
          return; // noop
        }

        const reorderObject: ReorderEntry = {
          entryId,
          destinationId,
          order,
        };
        await reorderEntryMutation([rundownId, reorderObject]);
        // the rundown needs to know whether we moved into a group
        return rundownData.entries[destinationId]?.type === SupportedEntry.Group ? destinationId : undefined;
      } catch (error) {
        logAxiosError('Error re-ordering event', error);
      }
      return undefined;
    },
    [getCurrentRundownData, reorderEntryMutation],
  );

  /**
   * Reorders a given entry one step up or down in the timeline
   */
  const move = useCallback(
    (entryId: EntryId, direction: 'up' | 'down') => {
      const result = pendingMove.current.then(() => moveFromCache(entryId, direction));
      pendingMove.current = result;
      return result;
    },
    [moveFromCache],
  );

  /**
   * Reorders a given entry
   */
  const reorderEntry = useCallback(
    async (entryId: EntryId, destinationId: EntryId, order: 'before' | 'after' | 'insert') => {
      try {
        const rundownId = getCurrentRundownData()?.id;
        if (!rundownId) {
          throw new Error('Rundown not initialised');
        }

        await reorderEntryMutation([
          rundownId,
          {
            entryId,
            destinationId,
            order,
          },
        ]);
      } catch (error) {
        logAxiosError('Error re-ordering event', error);
        throw error; // rethrow to handle in the component
      }
    },
    [getCurrentRundownData, reorderEntryMutation],
  );

  /**
   * Calls mutation to swap events
   * @private
   */
  const { mutateAsync: swapEventsMutation } = useMutation({
    ...inOrder,
    mutationFn: ([rundownId, from, to]: Parameters<typeof requestEventSwap>) => requestEventSwap(rundownId, from, to),
    // we optimistically update here
    onMutate: async ([rundownId, from, to]) => {
      const queryKey = getRundownCacheKey(rundownId);
      // cancel ongoing queries
      await queryClient.cancelQueries({ queryKey });

      // Snapshot the previous value
      const previousData = queryClient.getQueryData<Rundown>(queryKey);
      if (previousData) {
        // optimistically update object
        const newRundown = { ...previousData.entries };
        const eventA = previousData.entries[from];
        const eventB = previousData.entries[to];

        if (!isOntimeEvent(eventA) || !isOntimeEvent(eventB)) {
          return;
        }

        const [newA, newB] = swapEventData(eventA, eventB);
        newRundown[from] = newA;
        newRundown[to] = newB;

        queryClient.setQueryData<Rundown>(queryKey, {
          id: previousData.id,
          title: previousData.title,
          order: previousData.order,
          flatOrder: previousData.flatOrder,
          entries: newRundown,
          revision: -1,
        });
      }

      // Return a context with the previous events
      return { previousData, queryKey };
    },

    // Mutation fails, rollback undoes optimist update
    onError: (_error, _eventId, context) => {
      if (context?.queryKey) {
        queryClient.setQueryData<Rundown>(context.queryKey, context?.previousData);
      }
    },
    // Mutation finished, failed or successful
    // Fetch anyway, just to be sure
    onSettled: (_data, _error, [rundownId]) => {
      void refetchRundown(rundownId);
    },
  });

  /**
   * Swaps the schedule of two events
   */
  const swapEvents = useCallback(
    async (from: EntryId, to: EntryId) => {
      try {
        const rundownId = getCurrentRundownData()?.id;
        if (!rundownId) {
          throw new Error('Rundown not initialised');
        }

        await swapEventsMutation([rundownId, from, to]);
      } catch (error) {
        logAxiosError('Error re-ordering event', error);
      }
    },
    [getCurrentRundownData, swapEventsMutation],
  );

  return useMemo(
    () => ({
      addEntry,
      applyDelay,
      batchUpdateEvents,
      clone,
      deleteEntry,
      deleteAllEntries,
      ungroup,
      getEntryById,
      groupEntries,
      move,
      moveEntries,
      pasteEntries,
      reorderEntry,
      renumberCues,
      swapEvents,
      updateEntry,
      updateTimer,
      matchGroupDuration,
    }),
    [
      addEntry,
      applyDelay,
      batchUpdateEvents,
      clone,
      deleteEntry,
      deleteAllEntries,
      ungroup,
      getEntryById,
      groupEntries,
      move,
      moveEntries,
      pasteEntries,
      reorderEntry,
      renumberCues,
      swapEvents,
      updateEntry,
      updateTimer,
      matchGroupDuration,
    ],
  );
}

/**
 * Utility to create an optimistic entry for immediate cache insertion
 */
function createOptimisticEntry(payload: PatchWithId & ClientInsertOptions): OntimeEntry {
  const { after: _after, before: _before, ...entryData } = payload;
  const id = entryData.id;
  let parent: EntryId | null = null;
  if ('parent' in entryData && entryData.parent) {
    parent = entryData.parent;
  }

  switch (entryData.type) {
    case SupportedEntry.Event: {
      return createEvent({ ...entryData, id, parent }) as OntimeEvent;
    }
    case SupportedEntry.Delay:
      return createDelay({ id, duration: (entryData as Partial<OntimeDelay>).duration ?? 0, parent });
    case SupportedEntry.Group:
      return createGroup({ ...(entryData as Partial<OntimeGroup>), id });
    case SupportedEntry.Milestone:
      return createMilestone({ ...(entryData as Partial<OntimeMilestone>), id, parent });
    default:
      throw new Error('Unknown entry type');
  }
}
