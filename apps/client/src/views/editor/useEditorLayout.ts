import { isValueOfEnum } from 'ontime-utils';
import { useSearchParams } from 'react-router';

import { useProjectRundowns } from '../../common/hooks-query/useProjectRundowns';

const layoutParam = 'layout';
const splitParam = 'split';

export enum EditorLayoutMode {
  CONTROL = 'control',
  PLANNING = 'planning',
  TRACKING = 'tracking',
}

/**
 * Resolves the current editor layout mode from a nullable string value
 */
function getEditorLayout(value: string | null): EditorLayoutMode {
  if (isValueOfEnum(EditorLayoutMode, value)) {
    return value;
  }
  return EditorLayoutMode.CONTROL;
}

export function useEditorLayout() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: projectRundowns, status: rundownsStatus } = useProjectRundowns();
  const layoutMode = getEditorLayout(searchParams.get(layoutParam));

  const setLayoutMode = (mode: EditorLayoutMode) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set(layoutParam, mode);
    setSearchParams(nextParams, { replace: true });
  };

  // the planning layout can show a second rundown beside the loaded one
  // the param survives other layouts, so returning to planning restores the split
  // a rundown which is gone, eg: deleted in the settings, closes the split rather than showing an empty one
  const requestedSplit = layoutMode === EditorLayoutMode.PLANNING ? searchParams.get(splitParam) : null;
  // until the list arrives the requested rundown is trusted, a reload keeps its split on screen
  const isKnownRundown =
    rundownsStatus !== 'success' || projectRundowns.rundowns.some((rundown) => rundown.id === requestedSplit);
  const splitRundownId = isKnownRundown ? requestedSplit : null;

  const setSplitRundownId = (rundownId: string | null) => {
    const nextParams = new URLSearchParams(searchParams);
    if (rundownId) {
      nextParams.set(splitParam, rundownId);
    } else {
      nextParams.delete(splitParam);
    }
    setSearchParams(nextParams, { replace: true });
  };

  return { layoutMode, setLayoutMode, splitRundownId, setSplitRundownId };
}
