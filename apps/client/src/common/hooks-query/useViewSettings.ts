import { queryOptions, useMutation, useQuery } from '@tanstack/react-query';
import { MILLIS_PER_HOUR } from 'ontime-utils';

import { getViewSettings, postViewSettings } from '../../common/api/viewSettings';
import { ontimeQueryClient } from '../../common/queryClient';
import { VIEW_SETTINGS } from '../api/constants';
import { viewsSettingsPlaceholder } from '../models/ViewSettings.type';

export const viewSettingsQuery = queryOptions({
  queryKey: VIEW_SETTINGS,
  queryFn: ({ signal }) => getViewSettings({ signal }),
  staleTime: MILLIS_PER_HOUR,
});

export default function useViewSettings() {
  const { data, status } = useQuery({
    ...viewSettingsQuery,
    placeholderData: (previousData, _previousQuery) => previousData,
  });

  return { data: data ?? viewsSettingsPlaceholder, status };
}

export function useUpdateViewSettings() {
  const { mutateAsync } = useMutation({
    mutationFn: postViewSettings,
    onMutate: () => {
      ontimeQueryClient.cancelQueries({ queryKey: VIEW_SETTINGS });
    },
    onSuccess: (data) => {
      ontimeQueryClient.setQueryData(VIEW_SETTINGS, data);
    },
  });

  return { updateViewSettings: mutateAsync };
}
