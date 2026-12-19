import { QueryClient } from '@tanstack/react-query';

import { customFieldsQuery } from './useCustomFields';
import { projectDataQuery } from './useProjectData';
import { projectRundownsQuery } from './useProjectRundowns';
import { rundownQuery } from './useRundownById';
import { viewSettingsQuery } from './useViewSettings';

/**
 * Starts loading the data most views read while the view code loads,
 * otherwise each request waits for the view to mount
 */
export function prefetchViewData(queryClient: QueryClient) {
  void queryClient.prefetchQuery(projectRundownsQuery);
  // the loaded rundown id is not known yet, this seeds the id-keyed cache, see rundownQuery
  void queryClient.prefetchQuery(rundownQuery(''));
  void queryClient.prefetchQuery(projectDataQuery);
  void queryClient.prefetchQuery(customFieldsQuery);
  void queryClient.prefetchQuery(viewSettingsQuery);
}
