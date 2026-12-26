import { QueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { MILLIS_PER_MINUTE, MILLIS_PER_SECOND } from 'ontime-utils';

import { isOntimeCloud } from '../externals';

/**
 * Whether asking again may get a different answer
 * Server failures and unreachable servers may recover, as may timeouts and rate limits from a proxy in front of the server
 * Any other answer from the server is final, and a cancelled request was not wanted
 */
function isTransientError(error: unknown): boolean {
  if (axios.isCancel(error)) {
    return false;
  }
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  return status === undefined || status >= 500 || status === 408 || status === 429;
}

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
      retry: (failureCount, error) => failureCount < 5 && isTransientError(error),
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
