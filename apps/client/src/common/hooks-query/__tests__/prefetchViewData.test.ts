// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import axios from 'axios';
import { Rundown } from 'ontime-types';
import { act, createElement } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ontimeQueryClient } from '../../queryClient';
import { prefetchViewData } from '../prefetchViewData';
import useCustomFields from '../useCustomFields';
import { useLoadedRundown } from '../useLoadedRundown';
import useProjectData from '../useProjectData';
import useViewSettings from '../useViewSettings';

const rundown = { id: 'loaded', title: '', entries: {}, order: [], flatOrder: [], revision: 1 } as Rundown;

const responses: [RegExp, unknown][] = [
  [/\/rundowns$/, { loaded: rundown.id, rundowns: [] }],
  [/\/rundowns\/current$/, rundown],
  [/\/rundowns\/loaded$/, rundown],
  [/\/project$/, {}],
  [/\/custom-fields$/, []],
  [/\/view-settings$/, {}],
];

function View() {
  useLoadedRundown();
  useProjectData();
  useCustomFields();
  useViewSettings();
  return null;
}

describe('prefetchViewData', () => {
  let root: Root;
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    queryClient = new QueryClient({
      defaultOptions: { queries: { ...ontimeQueryClient.getDefaultOptions().queries, retry: false } },
    });
    root = createRoot(document.createElement('div'));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('a view mounting after the prefetch reuses its data, without requesting it again', async () => {
    const get = vi.spyOn(axios, 'get').mockImplementation((url) => {
      const response = responses.find(([path]) => path.test(url));
      return response ? Promise.resolve({ data: response[1] }) : new Promise(() => {});
    });

    prefetchViewData(queryClient);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const prefetched = get.mock.calls.map(([url]) => url);

    await act(async () => {
      root.render(createElement(QueryClientProvider, { client: queryClient }, createElement(View)));
    });

    expect(prefetched).toHaveLength(5);
    expect(get.mock.calls.map(([url]) => url)).toEqual(prefetched);
  });
});
