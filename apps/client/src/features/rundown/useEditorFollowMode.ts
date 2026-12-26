import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

import { AppMode } from '../../ontimeConfig';

const modeParam = 'mode';
/** links saved before Edit and Run carry the layout instead: planning, tracking or control */
const legacyLayoutParam = 'layout';

export function getEditorMode(searchParams: URLSearchParams): AppMode {
  const mode = searchParams.get(modeParam);
  if (mode === AppMode.Edit || mode === AppMode.Run) return mode;
  return searchParams.get(legacyLayoutParam) === 'planning' ? AppMode.Edit : AppMode.Run;
}

/**
 * The mode of the editor, kept in the URL
 *
 * Edit: arranging the rundown, follows the user selection
 * Run: operating the show, follows the live event
 */
export function useEditorFollowMode() {
  const [searchParams, setSearchParams] = useSearchParams();
  const editorMode = getEditorMode(searchParams);

  const setEditorMode = useCallback(
    (mode: AppMode) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.delete(legacyLayoutParam);
          next.set(modeParam, mode);
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  return { editorMode, setEditorMode };
}
