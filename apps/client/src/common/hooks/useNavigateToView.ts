import { useLocation, useNavigate } from 'react-router';

import { getParamsToSave, keepNavigationParams, useSavedViewParams } from '../stores/savedViewParams';

/** Navigates to a view, given without leading slash, with the params it was last left with */
export function useNavigateToView() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const save = useSavedViewParams((store) => store.save);

  return (view: string) => {
    save(pathname.replace(/^\/|\/$/g, ''), getParamsToSave(search));
    // read after saving, so that picking the current view keeps its params
    const saved = useSavedViewParams.getState().params[view];
    const destination = keepNavigationParams(saved ?? '', search);
    navigate(`/${view}${destination ? `?${destination}` : ''}`);
  };
}
