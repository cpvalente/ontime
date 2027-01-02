// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import axios from 'axios';
import { OntimeEntry, Rundown, SupportedEntry } from 'ontime-types';
import { act, createElement } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getRundownQueryKey } from '../../api/constants';
import { ontimeQueryClient } from '../../queryClient';
import { flattenRundown, useRundownById } from '../useRundownById';

const entry = (id: string) => ({ id, type: SupportedEntry.Event, revision: 0 }) as OntimeEntry;

async function waitFor(condition: () => boolean) {
  for (let attempt = 0; attempt < 20; attempt++) {
    if (condition()) return;
    // eslint-disable-next-line no-await-in-loop -- each attempt lets pending updates settle before checking again
    await act(async () => Promise.resolve());
  }
  throw new Error('Timed out waiting for condition');
}

const readRundown = vi.fn<(rundown: Rundown) => void>();

function RundownReader({ rundownId }: { rundownId: string | null }) {
  readRundown(useRundownById(rundownId).data);
  return null;
}

const makeRundown = (id: string, revision = 1) =>
  ({ id, title: id, entries: {}, order: [], flatOrder: [], revision }) as Rundown;

describe('useRundownById', () => {
  let root: Root;
  let queryClient: QueryClient;

  function render(rundownId: string | null) {
    return act(async () => {
      root.render(
        createElement(QueryClientProvider, { client: queryClient }, createElement(RundownReader, { rundownId })),
      );
    });
  }

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    // the app defaults decide when cached data is reused
    queryClient = new QueryClient({
      defaultOptions: { queries: { ...ontimeQueryClient.getDefaultOptions().queries, retry: false } },
    });
    root = createRoot(document.createElement('div'));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    vi.clearAllMocks();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('seeds the id-keyed cache while bootstrapping, so the loaded rundown shows as soon as its id is known', async () => {
    const rundown = makeRundown('loaded');
    const get = vi
      .spyOn(axios, 'get')
      .mockImplementation((url) =>
        url.endsWith('/rundowns/current') ? Promise.resolve({ data: rundown }) : new Promise(() => {}),
      );

    await render(null);
    await waitFor(() => queryClient.getQueryData(getRundownQueryKey(rundown.id)) === rundown);

    await render(rundown.id);
    expect(readRundown).toHaveBeenLastCalledWith(rundown);
    // the seed is fresh, fetching it again would cost a round-trip on every page load
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('refetches an explicitly selected rundown when its cached data is stale', async () => {
    queryClient.setQueryData(getRundownQueryKey('background'), makeRundown('background', 1), { updatedAt: 0 });
    const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: makeRundown('background', 2) });

    await render('background');
    await waitFor(() => queryClient.getQueryData<Rundown>(getRundownQueryKey('background'))?.revision === 2);

    expect(get).toHaveBeenCalledWith(expect.stringMatching(/\/rundowns\/background$/), expect.any(Object));
  });
});

describe('flattenRundown', () => {
  it('resolves the flat order into entries', () => {
    const rundown = { entries: { a: entry('a'), b: entry('b') }, flatOrder: ['a', 'b'] } as unknown as Rundown;
    expect(flattenRundown(rundown).map((e) => e.id)).toEqual(['a', 'b']);
  });

  it('skips ids which have no entry', () => {
    const rundown = { entries: { a: entry('a') }, flatOrder: ['a', 'missing'] } as unknown as Rundown;
    expect(flattenRundown(rundown).map((e) => e.id)).toEqual(['a']);
  });

  it('flattens an optimistic rundown, which carries revision -1', () => {
    const optimistic = { entries: { a: entry('a') }, flatOrder: ['a'], revision: -1 } as unknown as Rundown;
    expect(flattenRundown(optimistic).map((e) => e.id)).toEqual(['a']);
  });
});
