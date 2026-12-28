// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import axios from 'axios';
import { OntimeEntry, OntimeEvent, Rundown, SupportedEntry } from 'ontime-types';
import { act, createElement, useEffect } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PROJECT_RUNDOWNS, getRundownQueryKey } from '../../api/constants';
import { runtimeStore } from '../../stores/runtime';
import { type EntryActions, useEntryActions } from '../useEntryAction';

function makeEvent(revision: number, title: string): OntimeEvent {
  return { id: 'event', type: SupportedEntry.Event, revision, title } as OntimeEvent;
}

function makeRundown(event: OntimeEvent, id = 'rundown'): Rundown {
  return {
    id,
    title: id,
    entries: { [event.id]: event },
    order: [event.id],
    flatOrder: [event.id],
    revision: 1,
  } as Rundown;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

async function flush() {
  await act(async () => Promise.resolve());
}

function EntryActionsReader({
  rundownId = 'rundown',
  onActions,
}: {
  rundownId?: string;
  onActions: (actions: EntryActions) => void;
}) {
  const actions = useEntryActions(rundownId);

  useEffect(() => {
    onActions(actions);
  }, [actions, onActions]);

  return null;
}

describe('useEntryActions()', () => {
  let root: Root | undefined;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    // never resolves: the hook only needs a settings query it can read the placeholder from
    vi.spyOn(axios, 'get').mockReturnValue(new Promise(() => {}));
  });

  afterEach(async () => {
    if (root) {
      await act(async () => root?.unmount());
      root = undefined;
    }
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps the newer optimistic edit when responses resolve out of order', async () => {
    const firstResponse = deferred<{ data: OntimeEntry }>();
    const secondResponse = deferred<{ data: OntimeEntry }>();
    vi.spyOn(axios, 'put')
      .mockReturnValueOnce(firstResponse.promise as ReturnType<typeof axios.put>)
      .mockReturnValueOnce(secondResponse.promise as ReturnType<typeof axios.put>);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(getRundownQueryKey('rundown'), makeRundown(makeEvent(1, 'original')));
    const container = document.createElement('div');
    root = createRoot(container);
    let actions: EntryActions | undefined;

    await act(async () => {
      root?.render(
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(EntryActionsReader, { onActions: (value) => (actions = value) }),
        ),
      );
    });

    await act(async () => {
      void actions?.updateEntry({ id: 'event', title: 'first edit' });
      await Promise.resolve();
    });
    await act(async () => {
      void actions?.updateEntry({ id: 'event', title: 'second edit' });
      await Promise.resolve();
    });

    expect(queryClient.getQueryData<Rundown>(getRundownQueryKey('rundown'))?.entries.event).toMatchObject({
      title: 'second edit',
      revision: 3,
    });

    secondResponse.resolve({ data: makeEvent(3, 'second edit') });
    await flush();
    firstResponse.resolve({ data: makeEvent(2, 'first edit') });
    await flush();

    expect(queryClient.getQueryData<Rundown>(getRundownQueryKey('rundown'))?.entries.event).toMatchObject({
      title: 'second edit',
      revision: 3,
    });
  });

  it('sends nothing for an entry which was deleted', async () => {
    const event = makeEvent(1, 'original');
    const put = vi.spyOn(axios, 'put').mockResolvedValue({ data: event });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(getRundownQueryKey('rundown'), makeRundown(event));
    root = createRoot(document.createElement('div'));
    let actions: EntryActions | undefined;
    await act(async () => {
      root?.render(
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(EntryActionsReader, { onActions: (value) => (actions = value) }),
        ),
      );
    });

    await act(async () => actions?.updateEntry({ id: 'deleted', title: 'typed' }));
    await act(async () => actions?.updateTimer('deleted', 'timeStart', 120_000));
    expect(put).not.toHaveBeenCalled();
  });

  it('sends an edit after the entry it changes is saved, and refetches once both are', async () => {
    const addResponse = deferred<{ data: OntimeEntry }>();
    const post = vi.spyOn(axios, 'post').mockReturnValue(addResponse.promise as ReturnType<typeof axios.post>);
    const editResponse = deferred<{ data: OntimeEntry }>();
    const put = vi.spyOn(axios, 'put').mockReturnValue(editResponse.promise as ReturnType<typeof axios.put>);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(getRundownQueryKey('rundown'), makeRundown(makeEvent(1, 'original')));
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    root = createRoot(document.createElement('div'));
    let actions: EntryActions | undefined;
    await act(async () => {
      root?.render(
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(EntryActionsReader, { onActions: (value) => (actions = value) }),
        ),
      );
    });

    await act(async () => {
      void actions?.addEntry({ id: 'new', type: SupportedEntry.Event });
      await vi.waitFor(() => expect(post).toHaveBeenCalledOnce());
      void actions?.updateEntry({ id: 'new', title: 'typed' });
      await new Promise((resolve) => setTimeout(resolve));
    });
    // shown at once, but not sent
    expect(queryClient.getQueryData<Rundown>(getRundownQueryKey('rundown'))?.entries.new).toMatchObject({
      title: 'typed',
    });
    expect(put).not.toHaveBeenCalled();

    await act(async () => {
      addResponse.resolve({ data: { ...makeEvent(1, ''), id: 'new' } });
      await vi.waitFor(() => expect(put).toHaveBeenCalledOnce());
      expect(invalidate).not.toHaveBeenCalled();
      editResponse.resolve({ data: { ...makeEvent(2, 'typed'), id: 'new' } });
      await vi.waitFor(() => expect(invalidate).toHaveBeenCalledOnce());
    });
  });

  it('does not let a late rundown response undo a newer rundown', async () => {
    const response = deferred<{ data: Rundown }>();
    vi.spyOn(axios, 'patch').mockReturnValueOnce(response.promise as ReturnType<typeof axios.patch>);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(getRundownQueryKey('rundown'), makeRundown(makeEvent(1, 'original')));
    root = createRoot(document.createElement('div'));
    let actions: EntryActions | undefined;

    await act(async () => {
      root?.render(
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(EntryActionsReader, { onActions: (value) => (actions = value) }),
        ),
      );
    });

    await act(async () => {
      void actions?.applyDelay('delay');
      await Promise.resolve();
    });

    // a later change lands first
    queryClient.setQueryData(getRundownQueryKey('rundown'), { ...makeRundown(makeEvent(4, 'newer')), revision: 5 });
    response.resolve({ data: { ...makeRundown(makeEvent(2, 'older')), revision: 3 } });
    await flush();

    expect(queryClient.getQueryData<Rundown>(getRundownQueryKey('rundown'))).toMatchObject({
      revision: 5,
      entries: { event: { title: 'newer' } },
    });
  });

  it('writes a delayed mutation response to the rundown that initiated it', async () => {
    const response = deferred<{ data: Rundown }>();
    vi.spyOn(axios, 'patch').mockReturnValueOnce(response.promise as ReturnType<typeof axios.patch>);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(getRundownQueryKey('rundown-a'), makeRundown(makeEvent(1, 'A'), 'rundown-a'));
    queryClient.setQueryData(getRundownQueryKey('rundown-b'), makeRundown(makeEvent(1, 'B'), 'rundown-b'));
    const container = document.createElement('div');
    root = createRoot(container);
    let actions: EntryActions | undefined;
    const onActions = (value: EntryActions) => (actions = value);

    await act(async () => {
      root?.render(
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(EntryActionsReader, { rundownId: 'rundown-a', onActions }),
        ),
      );
    });

    await act(async () => {
      void actions?.applyDelay('delay');
      await Promise.resolve();
      root?.render(
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(EntryActionsReader, { rundownId: 'rundown-b', onActions }),
        ),
      );
    });

    response.resolve({ data: makeRundown(makeEvent(2, 'A updated'), 'rundown-a') });
    await flush();

    expect(queryClient.getQueryData<Rundown>(getRundownQueryKey('rundown-a'))?.entries.event).toMatchObject({
      title: 'A updated',
      revision: 2,
    });
    expect(queryClient.getQueryData<Rundown>(getRundownQueryKey('rundown-b'))?.entries.event).toMatchObject({
      title: 'B',
      revision: 1,
    });
  });

  it('writes the rundown returned when matching the group duration', async () => {
    const post = vi.spyOn(axios, 'post').mockResolvedValueOnce({
      data: { ...makeRundown(makeEvent(2, 'fitted')), revision: 2 },
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(getRundownQueryKey('rundown'), makeRundown(makeEvent(1, 'original')));
    root = createRoot(document.createElement('div'));
    let actions: EntryActions | undefined;

    await act(async () => {
      root?.render(
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(EntryActionsReader, { onActions: (value) => (actions = value) }),
        ),
      );
    });

    await act(async () => {
      await actions?.matchGroupDuration('event');
    });

    expect(post).toHaveBeenCalledWith(expect.stringMatching(/\/rundowns\/rundown\/event\/fit-group-duration$/));
    expect(queryClient.getQueryData<Rundown>(getRundownQueryKey('rundown'))?.entries.event).toMatchObject({
      title: 'fitted',
      revision: 2,
    });
  });

  it('resolves without a request when matching the group duration of an uninitialised rundown', async () => {
    const post = vi.spyOn(axios, 'post');
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    root = createRoot(document.createElement('div'));
    let actions: EntryActions | undefined;

    await act(async () => {
      root?.render(
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(EntryActionsReader, { onActions: (value) => (actions = value) }),
        ),
      );
    });

    await expect(actions?.matchGroupDuration('event')).resolves.toBeUndefined();
    expect(post).not.toHaveBeenCalled();
  });

  describe('moveEntries()', () => {
    const payload = { fromRundownId: 'from', ids: ['event'] };
    let queryClient: QueryClient;
    let actions: EntryActions | undefined;

    beforeEach(async () => {
      queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      queryClient.setQueryData(PROJECT_RUNDOWNS, { loaded: 'from', rundowns: [] });
      queryClient.setQueryData(getRundownQueryKey('from'), makeRundown(makeEvent(1, 'moved'), 'from'));
      queryClient.setQueryData(getRundownQueryKey('to'), { ...makeRundown(makeEvent(1, 'other'), 'to') });
      root = createRoot(document.createElement('div'));
      await act(async () => {
        root?.render(
          createElement(
            QueryClientProvider,
            { client: queryClient },
            createElement(EntryActionsReader, { rundownId: 'to', onActions: (value) => (actions = value) }),
          ),
        );
      });
    });

    it('shows the entry in one rundown and takes it from the other at once', async () => {
      const rundown = { ...makeRundown(makeEvent(0, 'moved'), 'to'), revision: 2 };
      const source = { ...makeRundown(makeEvent(1, 'moved'), 'from'), revision: 2, entries: {}, order: [] };
      vi.spyOn(axios, 'post').mockResolvedValue({ data: { rundown, pastedIds: ['event'], source } });

      await act(async () => {
        await expect(actions?.moveEntries(payload)).resolves.toStrictEqual(['event']);
      });

      expect(queryClient.getQueryData<Rundown>(getRundownQueryKey('to'))?.entries.event).toMatchObject({
        title: 'moved',
      });
      expect(queryClient.getQueryData<Rundown>(getRundownQueryKey('from'))?.entries).toStrictEqual({});
    });

    it('copies the loaded event, taking it away would stop the timer', async () => {
      const post = vi.spyOn(axios, 'post').mockResolvedValue({
        data: { rundown: makeRundown(makeEvent(0, 'moved'), 'to'), pastedIds: ['event'] },
      });
      const { eventNow } = runtimeStore.getState();
      runtimeStore.setState({ eventNow: makeEvent(1, 'moved') });

      await act(async () => {
        await actions?.moveEntries(payload);
      });
      runtimeStore.setState({ eventNow });

      expect(post).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/\/rundowns\/to\/paste$/), payload);
    });
  });
});
