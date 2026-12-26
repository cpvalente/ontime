import { lazy } from 'react';

import { RundownScopeProvider, useActivateRundownScopeProps } from '../../common/context/RundownScopeContext';
import RundownEntryEditor from '../../features/rundown/entry-editor/RundownEntryEditor';
import { useEditorFollowMode } from '../../features/rundown/useEditorFollowMode';
import { AppMode } from '../../ontimeConfig';
import TitleList from './title-list/TitleList';
import { useSidePanel } from './useSidePanel';
import { useSplitRundown } from './useSplitRundown';

import styles from './Editor.module.scss';

const Rundown = lazy(() => import('../../features/rundown/RundownExport'));
const TimerControl = lazy(() => import('../../features/control/playback/TimerControlExport'));
const MessageControl = lazy(() => import('../../features/control/message/MessageControlExport'));

/**
 * The left side and the rundown are the same elements in both modes, so nothing moves or remounts on a mode change.
 * Only the right side changes: the screens in Run, the entry editor or a second rundown in Edit
 */
export default function Editor() {
  const { editorMode } = useEditorFollowMode();
  const { splitRundownId } = useSplitRundown();
  const { isOpen: isSideOpen } = useSidePanel();
  // the titles belong to the scope, so clicking them gives it the keyboard as the rundown does
  const activateProps = useActivateRundownScopeProps();

  return (
    <div id='panels' className={styles.panels}>
      <div className={styles.left} {...activateProps}>
        <TimerControl />
        <TitleList />
      </div>
      <div className={styles.rundown}>
        <Rundown isSplit={splitRundownId !== null} />
      </div>
      {splitRundownId !== null && (
        <div className={styles.rundown}>
          <RundownScopeProvider rundownId={splitRundownId}>
            <Rundown isSplit />
          </RundownScopeProvider>
        </div>
      )}
      {splitRundownId === null && isSideOpen && (
        <div className={styles.side} {...activateProps}>
          {editorMode === AppMode.Edit ? <RundownEntryEditor /> : <MessageControl />}
        </div>
      )}
    </div>
  );
}
