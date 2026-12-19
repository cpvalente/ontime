import { QueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { MILLIS_PER_MINUTE, MILLIS_PER_SECOND } from 'ontime-utils';

import { isOntimeCloud } from '../externals';

export const ontimeQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: 10 * MILLIS_PER_MINUTE,
      // refetch signals from the server invalidate data whatever its age
      // a short staleTime lets anything mounting during a page load reuse what was just fetched, eg: the startup prefetch
      // TODO: once every query has a refetch signal, data can be fresh until the server signals a change
      staleTime: 30 * MILLIS_PER_SECOND,
      networkMode: isOntimeCloud ? 'online' : 'always',
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        if (axios.isCancel(error)) {
          return false;
        }
        return failureCount < 5;
      },
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 5000),
    },
    mutations: {
      /**
       * React Query detects whether the client is online
       * However, web access is not required for the clients when deployed locally
       * - use 'always' for clients that may be online
       * - use 'online' for clients that are connected to the cloud
       */
      networkMode: isOntimeCloud ? 'online' : 'always',
      retry: 0,
    },
  },
});
