import { useQuery } from '@tanstack/react-query';
import { MILLIS_PER_HOUR } from 'ontime-utils';

import { getAllAutomationUsage } from '../api/automation';
import { AUTOMATION_USAGE } from '../api/constants';

/** Where events use each automation, in every rundown. Undefined until it is known */
export default function useAutomationUsage() {
  const { data } = useQuery({
    queryKey: AUTOMATION_USAGE,
    queryFn: ({ signal }) => getAllAutomationUsage({ signal }),
    placeholderData: (previousData, _previousQuery) => previousData,
    staleTime: MILLIS_PER_HOUR,
  });

  return data;
}
