import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { OntimeEntry, Rundown, SupportedEntry } from 'ontime-types';
import { createEvent } from 'ontime-utils';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { getRundownCacheKey } from '../../../../common/api/constants';
import * as entryActions from '../../../../common/context/EntryActionsContext';
import * as rundownScope from '../../../../common/context/RundownScopeContext';
import type { EntryActions } from '../../../../common/hooks/useEntryAction';
import { createEventSelectionStore } from '../../../../common/stores/eventSelectionStore';
import { useAddEntry } from '../useAddEntry';

const queryKey = getRundownCacheKey('test');

function makeRundown(ids: string[]): Rundown {
  const entries = Object.fromEntries(ids.map((id) => [id, createEvent({ id })!]));
  return { id: 'test', title: '', order: ids, flatOrder: ids, entries, revision: 1 };
}

/** adds an event which shows at once, while the server has not replied yet */
async function addToSlowServer() {
  const queryClient = new QueryClient();
  const show = (ids: string[]) => act(async () => queryClient.setQueryData(queryKey, makeRundown(ids)));
  await show(['first']);
  const store = createEventSelectionStore(() => queryClient.getQueryData<Rundown>(queryKey));

  let addedId = '';
  let reply = () => {};
  const addEntry = async (entry: Partial<OntimeEntry>) => {
    addedId = entry.id!;
    queryClient.setQueryData(queryKey, makeRundown(['first', addedId]));
    await new Promise<void>((resolve) => (reply = resolve));
  };
  vi.spyOn(entryActions, 'useEntryActionsContext').mockReturnValue({ addEntry } as unknown as EntryActions);
  vi.spyOn(rundownScope, 'useRundownScope').mockReturnValue({
    scopeId: 'scope',
    rundownId: 'test',
    isLoaded: true,
    followsLoaded: true,
    selectionStore: store,
  });

  let add: ReturnType<typeof useAddEntry>;
  function Harness() {
    add = useAddEntry();
    return null;
  }
  const root = createRoot(document.createElement('div'));
  await act(async () =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <Harness />
      </QueryClientProvider>,
    ),
  );
  await act(async () => void add(SupportedEntry.Event));
  await vi.waitFor(() => expect(store.getState().cursor).toBe(addedId));

  return { store, show, addedId, reply: () => act(async () => reply()) };
}

beforeEach(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('useAddEntry()', () => {
  it('selects the entry before the server replies, and leaves a later selection alone', async () => {
    const { store, reply } = await addToSlowServer();

    store.getState().select('first');
    await reply();

    expect(store.getState().cursor).toBe('first');
  });
});
