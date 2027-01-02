import { useSessionStorage } from '@mantine/hooks';
import { useSearchParams } from 'react-router';

import { useLoadedProjectId } from '../../common/hooks-query/useProjectList';
import { useProjectRundowns } from '../../common/hooks-query/useProjectRundowns';
import { useNavigateToView } from '../../common/hooks/useNavigateToView';
import { getRundownParamValue, rundownParam } from '../../common/utils/urlPresets';
import { AppMode, sessionKeys } from '../../ontimeConfig';

export const FOLLOW_LOADED_RUNDOWN_ID = '__follow-loaded__' as const;

export function resolveSelectedRundownId(picked: string | null, projectId: string, rundownIds: string[]): string {
  // while the project loads, following the loaded rundown would show, and let edit, the wrong one
  if (picked && (!projectId || rundownIds.length === 0)) return picked.slice(picked.indexOf('.') + 1);
  return rundownIds.find((id) => getRundownParamValue(projectId, id) === picked) ?? FOLLOW_LOADED_RUNDOWN_ID;
}

export function useCuesheetRundownSelection() {
  'use memo';

  const { data: projectRundowns } = useProjectRundowns();
  const loadedProjectId = useLoadedProjectId();
  const [searchParams, setSearchParams] = useSearchParams();

  const selectedRundownId = resolveSelectedRundownId(
    searchParams.get(rundownParam),
    loadedProjectId,
    projectRundowns.rundowns.map(({ id }) => id),
  );

  return {
    loadedRundownId: projectRundowns.loaded,
    selectedRundownId,
    projectRundowns: projectRundowns.rundowns,
    setSelectedRundownId: (rundownId: string) => {
      if (!loadedProjectId) return;
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        if (rundownId === FOLLOW_LOADED_RUNDOWN_ID) {
          next.delete(rundownParam);
        } else {
          next.set(rundownParam, getRundownParamValue(loadedProjectId, rundownId));
        }
        return next;
      });
    },
  };
}

export function useDirectLinkToBackgroundEdit() {
  const loadedProjectId = useLoadedProjectId();
  const navigateToView = useNavigateToView();
  const [_mode, setCuesheetMode] = useSessionStorage<AppMode>({ key: sessionKeys.cuesheetMode });

  return (rundownId: string) => {
    setCuesheetMode(AppMode.Edit);
    const params = new URLSearchParams({ [rundownParam]: getRundownParamValue(loadedProjectId, rundownId) });
    navigateToView('cuesheet', params.toString());
  };
}
