import { EntryId, OntimeEntry, PasteEntries } from 'ontime-types';
import { PropsWithChildren, createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

import { formatDelayedStart } from '../../features/rundown/rundown-event/rundownEvent.utils';
import Button from '../components/buttons/Button';
import Dialog from '../components/dialog/Dialog';
import type { AnnouncedChange } from '../hooks/entryAction.utils';
import type { EntryActions } from '../hooks/useEntryAction';
import { isLoadedEntry, runtimeStore } from '../stores/runtime';

type EntryActionsContextValue = EntryActions;
const EntryActionsContext = createContext<EntryActionsContextValue | null>(null);

type PendingAction =
  | { kind: 'delete'; entryIds: EntryId[]; deleteEntry: EntryActions['deleteEntry'] }
  | { kind: 'skip'; entry: Partial<OntimeEntry>; updateEntry: EntryActions['updateEntry'] }
  | { kind: 'move'; payload: PasteEntries; pasteEntries: EntryActions['pasteEntries'] };

const dialogCopy = {
  delete: {
    title: 'Delete running event?',
    body: 'This includes the running event. Deleting it will stop the timer.',
    confirm: 'Delete and stop',
  },
  skip: {
    title: 'Skip running event?',
    body: 'This is the running event. Skipping it will stop the timer.',
    confirm: 'Skip and stop',
  },
  move: {
    title: 'Paste a copy?',
    body: 'This includes the loaded event. It stays in its rundown, because moving it would stop the timer.',
    confirm: 'Paste a copy',
  },
} as const;

interface EntryActionsProviderProps extends PropsWithChildren {
  actions: EntryActionsContextValue;
  /** whether the actions target the loaded rundown, the only one with a running entry */
  isLoaded: boolean;
  loadedRundownId: string;
}

export function EntryActionsProvider({ children, actions, isLoaded, loadedRundownId }: EntryActionsProviderProps) {
  // keeps the action of the rundown it was asked in, so a confirm cannot reach another rundown
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [announcedChanges, setAnnouncedChanges] = useState<AnnouncedChange[]>([]);
  const { applyDelay, deleteEntry, moveEntries, pasteEntries, updateEntry } = actions;

  // deleting or skipping the running entry affects playback, so we ask first
  // the running entry is read on call, so playback changes do not re-render consumers
  const deleteOrConfirm = useCallback(
    async (entryIds: EntryId[]) => {
      if (isLoaded && entryIds.some(isLoadedEntry)) {
        // a request made while the dialog is open is ignored
        setPending((current) => current ?? { kind: 'delete', entryIds, deleteEntry });
        return;
      }
      return deleteEntry(entryIds);
    },
    [deleteEntry, isLoaded],
  );

  const updateOrConfirm = useCallback(
    async (entry: Partial<OntimeEntry>) => {
      const { eventNow } = runtimeStore.getState();
      if (isLoaded && 'skip' in entry && entry.skip === true && entry.id === eventNow?.id) {
        setPending((current) => current ?? { kind: 'skip', entry, updateEntry });
        return false;
      }
      return updateEntry(entry);
    },
    [updateEntry, isLoaded],
  );

  const moveOrConfirm = useCallback(
    async (payload: PasteEntries): Promise<EntryId[]> => {
      if (payload.fromRundownId === loadedRundownId && payload.ids.some(isLoadedEntry)) {
        setPending((current) => current ?? { kind: 'move', payload, pasteEntries });
        return [];
      }
      return moveEntries(payload);
    },
    [moveEntries, pasteEntries, loadedRundownId],
  );

  // the crew was told these starts, so whoever changes them has to know
  const applyDelayAndNotify = useCallback(
    async (delayId: EntryId) => {
      const changes = await applyDelay(delayId);
      if (changes.length > 0) setAnnouncedChanges(changes);
      return changes;
    },
    [applyDelay],
  );

  const value = useMemo(
    () => ({
      ...actions,
      applyDelay: applyDelayAndNotify,
      deleteEntry: deleteOrConfirm,
      moveEntries: moveOrConfirm,
      updateEntry: updateOrConfirm,
    }),
    [actions, applyDelayAndNotify, deleteOrConfirm, moveOrConfirm, updateOrConfirm],
  );

  const close = () => setPending(null);
  const confirm = () => {
    if (pending?.kind === 'delete') {
      void pending.deleteEntry(pending.entryIds);
    } else if (pending?.kind === 'skip') {
      void pending.updateEntry(pending.entry);
    } else if (pending?.kind === 'move') {
      void pending.pasteEntries(pending.payload);
    }
    close();
  };

  // keep the last copy while the dialog fades out
  const lastKind = useRef<PendingAction['kind']>('delete');
  if (pending) lastKind.current = pending.kind;
  const copy = dialogCopy[lastKind.current];

  return (
    <EntryActionsContext.Provider value={value}>
      {children}
      <Dialog
        isOpen={pending !== null}
        onClose={close}
        title={copy.title}
        showBackdrop
        showCloseButton
        bodyElements={copy.body}
        footerElements={
          <>
            <Button variant='ghosted-white' size='large' onClick={close}>
              Cancel
            </Button>
            <Button variant={lastKind.current === 'move' ? 'primary' : 'destructive'} size='large' onClick={confirm}>
              {copy.confirm}
            </Button>
          </>
        }
      />
      <Dialog
        isOpen={announcedChanges.length > 0}
        onClose={() => setAnnouncedChanges([])}
        title='Announced start changed'
        showBackdrop
        showCloseButton
        bodyElements={
          <>
            <div>The delay is now permanent, but these events could not keep the start you announced:</div>
            {announcedChanges.map(({ before, after }) => (
              <div key={after.id}>
                {after.title || after.cue || 'Untitled'}: {formatDelayedStart(before.timeStart, before.delay)} →{' '}
                {formatDelayedStart(after.timeStart, after.delay)}
              </div>
            ))}
          </>
        }
        footerElements={
          <Button size='large' onClick={() => setAnnouncedChanges([])}>
            Close
          </Button>
        }
      />
    </EntryActionsContext.Provider>
  );
}

export function useEntryActionsContext(): EntryActionsContextValue {
  const context = useContext(EntryActionsContext);

  if (!context) {
    throw new Error('useEntryActionsContext must be used within EntryActionsProvider');
  }

  return context;
}
