import { useSessionStorage } from '@mantine/hooks';
import { startTransition, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router';

import { useLoadedProjectId } from '../../common/hooks-query/useProjectList';
import { useProjectRundowns } from '../../common/hooks-query/useProjectRundowns';
import { serverURL } from '../../externals';
import { AppMode, sessionKeys } from '../../ontimeConfig';

export const FOLLOW_LOADED_RUNDOWN_ID = '__follow-loaded__' as const;

export function getCuesheetRundownStorageKey(server: string, projectId: string) {
  return `cuesheet-selected-rundown:${server}:${projectId}`;
}

export function resolveSelectedRundownId(storedSelectedRundownId: string | null, availableRundownIds: Set<string>) {
  if (storedSelectedRundownId && availableRundownIds.has(storedSelectedRundownId)) return storedSelectedRundownId;
  return FOLLOW_LOADED_RUNDOWN_ID;
}

export function useCuesheetRundownSelection() {
  'use memo';

  const { data: projectRundowns } = useProjectRundowns();
  const loadedProjectId = useLoadedProjectId();
  const storageKey = useMemo(() => getCuesheetRundownStorageKey(serverURL, loadedProjectId), [loadedProjectId]);
  const [storedSelectedRundownId, setStoredSelectedRundownId] = useSessionStorage<string | null>({
    key: storageKey,
    defaultValue: FOLLOW_LOADED_RUNDOWN_ID,
  });

  const availableRundownIds = new Set(projectRundowns.rundowns.map(({ id }) => id)).add(FOLLOW_LOADED_RUNDOWN_ID);
  const { loaded: loadedRundownId } = projectRundowns;

  const selectedRundownId = resolveSelectedRundownId(storedSelectedRundownId, availableRundownIds);

  return {
    loadedRundownId,
    selectedRundownId,
    projectRundowns: projectRundowns.rundowns,
    setSelectedRundownId: (rundownId: string) => {
      // without a loaded project the key is not a project's own, so nothing is persisted
      if (!loadedProjectId) return;
      startTransition(() => {
        setStoredSelectedRundownId(rundownId);
      });
    },
  };
}

export function useDirectLinkToBackgroundEdit() {
  const loadedProjectId = useLoadedProjectId();
  const navigate = useNavigate();
  const storageKey = getCuesheetRundownStorageKey(serverURL, loadedProjectId);
  const [_, setStoredSelectedRundownId] = useSessionStorage<string | null>({ key: storageKey, defaultValue: null });
  const [_mode, setCuesheetMode] = useSessionStorage<AppMode>({ key: sessionKeys.cuesheetMode });

  return useCallback(
    async (rundownId: string) => {
      setCuesheetMode(AppMode.Edit);
      await navigate('/cuesheet');
      if (!loadedProjectId) return;
      startTransition(() => setStoredSelectedRundownId(rundownId));
    },
    [loadedProjectId, setCuesheetMode, setStoredSelectedRundownId, navigate],
  );
}
