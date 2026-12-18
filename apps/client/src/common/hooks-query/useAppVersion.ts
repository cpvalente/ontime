import { useQuery } from '@tanstack/react-query';

import { version } from '../../../../../package.json';
import { isLocalhost } from '../../externals';
import { APP_VERSION } from '../api/constants';
import { HasUpdate, getLatestVersion } from '../api/external';

const placeholder: HasUpdate & { hasUpdates: boolean } = { url: '', version: '', hasUpdates: false };

/**
 * The latest release, checked against GitHub once per page load
 * Pass checkNow where the user asks about the version (eg: the About panel), which checks again
 */
export default function useAppVersion({ checkNow = false }: { checkNow?: boolean } = {}) {
  const {
    data: fetchData,
    status,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: APP_VERSION,
    queryFn: ({ signal }) => getLatestVersion({ signal }),
    placeholderData: (previousData, _previousQuery) => previousData,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
    // one check per page load is enough, and GitHub rate limits anonymous requests
    staleTime: Infinity,
    gcTime: Infinity,
    // a failed check, eg: offline, is not repeated each time the settings open
    retryOnMount: checkNow,
    refetchOnMount: checkNow ? 'always' : false,
    enabled: isLocalhost,
  });

  const hasUpdates = fetchData?.version && fetchData.version.replace(/^v/, '') !== version;

  const data = fetchData ? { ...fetchData, hasUpdates } : placeholder;

  return { data, placeholder, status, isFetching, isError, refetch };
}
