import { useLocation, useNavigate } from 'react-router';

import { getParamsToSave, keepNavigationParams, useSavedViewParams } from '../stores/savedViewParams';

/** The view is given without a leading slash */
export function useNavigateToView() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const save = useSavedViewParams((store) => store.save);

  return (view: string, params?: string) => {
    save(pathname.replace(/^\/|\/$/g, ''), getParamsToSave(search));
    // read after saving, so that picking the current view keeps its params
    const nextParams = params ?? useSavedViewParams.getState().params[view] ?? '';
    const destination = keepNavigationParams(nextParams, search);
    navigate(`/${view}${destination ? `?${destination}` : ''}`);
  };
}
