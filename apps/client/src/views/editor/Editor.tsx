import { lazy } from 'react';

import { RundownScopeProvider, useActivateRundownScopeProps } from '../../common/context/RundownScopeContext';
import TrackingPlaybackBar from '../../features/control/playback/tracking-playback-bar/TrackingPlaybackBar';
import { AppMode } from '../../ontimeConfig';
import TitleList from './title-list/TitleList';
import { EditorLayoutMode, useEditorLayout } from './useEditorLayout';
import { useSplitRundown } from './useSplitRundown';

import styles from './Editor.module.scss';

const Rundown = lazy(() => import('../../features/rundown/RundownExport'));
const TimerControl = lazy(() => import('../../features/control/playback/TimerControlExport'));
const MessageControl = lazy(() => import('../../features/control/message/MessageControlExport'));

export default function Editor() {
  const { layoutMode } = useEditorLayout();
  const { splitRundownId } = useSplitRundown();
  // the titles belong to the scope, so clicking them gives it the keyboard as the rundown does
  const activateProps = useActivateRundownScopeProps();

  if (layoutMode === EditorLayoutMode.CONTROL) {
    return (
      <div id='panels' className={styles.panelContainer}>
        <div className={styles.left}>
          <TimerControl />
          <MessageControl />
        </div>
        <Rundown />
      </div>
    );
  }

  if (layoutMode === EditorLayoutMode.TRACKING) {
    return (
      <div id='panels' className={`${styles.panelContainer} ${styles.panelContainerTracking}`}>
        <div className={styles.rundownLayout}>
          <div className={styles.titlesPanel} {...activateProps}>
            <TitleList mode={AppMode.Run} />
          </div>
          <div className={styles.rundownPanel}>
            <Rundown />
          </div>
        </div>
        <TrackingPlaybackBar />
      </div>
    );
  }

  if (splitRundownId) {
    // the titles stay with the loaded rundown, the same rundown may show on both sides
    return (
      <div id='panels' className={styles.panelContainer}>
        <div className={styles.titlesPanel} {...activateProps}>
          <TitleList mode={AppMode.Edit} />
        </div>
        <div className={styles.splitPanel}>
          <Rundown isSplit />
        </div>
        <div className={styles.splitPanel}>
          <RundownScopeProvider rundownId={splitRundownId}>
            <Rundown isSplit />
          </RundownScopeProvider>
        </div>
      </div>
    );
  }

  return (
    <div id='panels' className={styles.panelContainer}>
      <div className={styles.rundownLayout}>
        <div className={styles.titlesPanel} {...activateProps}>
          <TitleList mode={AppMode.Edit} />
        </div>
        <div className={styles.rundownPanel}>
          <Rundown />
        </div>
      </div>
    </div>
  );
}
