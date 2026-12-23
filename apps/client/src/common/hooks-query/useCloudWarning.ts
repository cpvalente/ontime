import { useQuery } from '@tanstack/react-query';

import { isOntimeCloud } from '../../externals';
import { CLOUD_WARNING } from '../api/constants';
import { getCloudWarning } from '../api/session';

/**
 * The message Ontime Cloud wants the people running the show to see, if any
 */
export default function useCloudWarning() {
  const { data } = useQuery({
    queryKey: CLOUD_WARNING,
    queryFn: ({ signal }) => getCloudWarning({ signal }),
    enabled: Boolean(isOntimeCloud),
  });

  return data;
}
