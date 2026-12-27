import { lazy } from 'react';

import { RundownScopeProvider, useActivateRundownScopeProps } from '../../common/context/RundownScopeContext';
import AppSettings from '../../features/app-settings/AppSettings';
import useAppSettingsNavigation from '../../features/app-settings/useAppSettingsNavigation';
import { usePlaybackKeys } from '../../features/control/playback/usePlaybackKeys';
import RundownEntryEditor from '../../features/rundown/entry-editor/RundownEntryEditor';
import RundownOverlays from '../../features/rundown/RundownOverlays';
import { useEditorFollowMode } from '../../features/rundown/useEditorFollowMode';
import { AppMode } from '../../ontimeConfig';
import PipWindow from './pip-timer/PipWindow';
import TitleList from './title-list/TitleList';
import { useSidePanel } from './useSidePanel';
import { useSplitRundown } from './useSplitRundown';

import styles from './Editor.module.scss';

const Rundown = lazy(() => import('../../features/rundown/RundownExport'));
const TimerControl = lazy(() => import('../../features/control/playback/TimerControlExport'));
const MessageControl = lazy(() => import('../../features/control/message/MessageControlExport'));

/**
 * The left side is the same element in both modes and beside the settings, so the timer never moves or remounts.
 * The rundown stays between modes too, only the right side changes: the screens in Run,
 * the entry editor or a second rundown in Edit
 */
export default function Editor() {
  const { editorMode } = useEditorFollowMode();
  const { isOpen: isSettingsOpen } = useAppSettingsNavigation();
  // the titles belong to the scope, so clicking them gives it the keyboard as the rundown does
  const activateProps = useActivateRundownScopeProps();

  usePlaybackKeys(editorMode === AppMode.Run && !isSettingsOpen);

  return (
    <div id='panels' className={styles.panels}>
      <div className={styles.left} {...activateProps}>
        <TimerControl />
        <TitleList />
      </div>
      {isSettingsOpen ? <AppSettings /> : <RundownPanels />}
      <RundownOverlays />
      <PipWindow />
    </div>
  );
}

function RundownPanels() {
  const { editorMode } = useEditorFollowMode();
  const { splitRundownId } = useSplitRundown();
  const { isOpen: isSideOpen } = useSidePanel();
  const activateProps = useActivateRundownScopeProps();

  return (
    <>
      <div className={styles.rundown}>
        <Rundown isSplit={splitRundownId !== null} />
      </div>
      {splitRundownId !== null && (
        <div className={styles.rundown}>
          <RundownScopeProvider rundownId={splitRundownId}>
            <Rundown isSplit />
            <RundownOverlays />
          </RundownScopeProvider>
        </div>
      )}
      {splitRundownId === null && isSideOpen && (
        <div className={styles.side} {...activateProps}>
          {editorMode === AppMode.Edit ? <RundownEntryEditor /> : <MessageControl />}
        </div>
      )}
    </>
  );
}
