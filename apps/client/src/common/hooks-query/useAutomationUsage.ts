import { useQuery } from '@tanstack/react-query';

import { queryRefetchIntervalSlow } from '../../ontimeConfig';
import { getAllAutomationUsage } from '../api/automation';
import { AUTOMATION_USAGE } from '../api/constants';

/** Where events use each automation, in every rundown. Undefined until it is known */
export default function useAutomationUsage() {
  const { data } = useQuery({
    queryKey: AUTOMATION_USAGE,
    queryFn: ({ signal }) => getAllAutomationUsage({ signal }),
    placeholderData: (previousData, _previousQuery) => previousData,
    refetchInterval: queryRefetchIntervalSlow,
  });

  return data;
}
