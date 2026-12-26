import { useSearchParams } from 'react-router';

import { useProjectRundowns } from '../../common/hooks-query/useProjectRundowns';
import { useEditorFollowMode } from '../../features/rundown/useEditorFollowMode';
import { AppMode } from '../../ontimeConfig';

const splitParam = 'split';
const lastSplitKey = 'editor-last-split';

/**
 * The rundown shown beside the loaded one in Edit
 * kept apart from useEditorFollowMode, which every rundown row reads, so rows do not observe the project rundowns
 */
export function useSplitRundown() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { editorMode } = useEditorFollowMode();
  const { data: projectRundowns, status } = useProjectRundowns();

  const requested = searchParams.get(splitParam);
  // a deleted rundown closes the split, until the list arrives a reload keeps it
  const isKnown = status !== 'success' || projectRundowns.rundowns.some((rundown) => rundown.id === requested);
  /** whether Edit shows a split. The param survives Run, so returning to Edit restores it */
  const hasSplit = requested !== null && isKnown;
  const splitRundownId = hasSplit && editorMode === AppMode.Edit ? requested : null;

  const setSplitRundownId = (rundownId: string | null) => {
    const nextParams = new URLSearchParams(searchParams);
    if (rundownId) {
      nextParams.set(splitParam, rundownId);
      localStorage.setItem(lastSplitKey, rundownId);
    } else {
      nextParams.delete(splitParam);
    }
    setSearchParams(nextParams, { replace: true });
  };

  // reopens with the rundown shown there last, unless it is gone or now loaded, else the first other rundown
  const openSplit = () => {
    const { rundowns, loaded } = projectRundowns;
    const lastId = localStorage.getItem(lastSplitKey);
    const last = rundowns.find((rundown) => rundown.id === lastId && rundown.id !== loaded);
    const other = rundowns.find((rundown) => rundown.id !== loaded);
    setSplitRundownId(last?.id ?? other?.id ?? loaded);
  };

  return { splitRundownId, hasSplit, setSplitRundownId, openSplit };
}
