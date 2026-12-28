import { RuntimeStore } from 'ontime-types';
import { PropsWithChildren, memo } from 'react';

import { useLoadedRundownAuxData } from '../../common/hooks-query/useLoadedRundown';
import { useRuntimeStore } from '../../common/stores/runtime';
import { AppMode } from '../../ontimeConfig';
import { getShowMessage } from '../../views/timer/timer.utils';
import { useEditorFollowMode } from '../rundown/useEditorFollowMode';
import ModeSwitch from './composite/ModeSwitch';
import OverviewHeader from './OverviewHeader';

import style from './EditorOverview.module.scss';

export default memo(EditorOverview);
function EditorOverview({ children }: PropsWithChildren) {
  const { editorMode, setEditorMode } = useEditorFollowMode();
  const { data: rundownData } = useLoadedRundownAuxData();
  const rundownTitle = rundownData.title.trim();

  return (
    <OverviewHeader
      navElements={children}
      rundownTitle={
        rundownTitle && (
          <div className={style.rundown} title={rundownTitle}>
            {rundownTitle}
          </div>
        )
      }
      modeSwitch={<ModeSwitch mode={editorMode} setMode={setEditorMode} runTitle='Operate the show' />}
      className={style.overview}
    >
      {editorMode === AppMode.Edit && <OnScreenNotice />}
    </OverviewHeader>
  );
}

const selectOnScreen = ({ message }: RuntimeStore) => {
  if (message.timer.blackout) return 'Timer blackout on';
  return getShowMessage(message.timer) ? 'Timer message on' : null;
};

/** What covers the timer screens is controlled in Run, so Edit says so */
function OnScreenNotice() {
  const notice = useRuntimeStore(selectOnScreen);
  if (notice === null) return null;

  return <span className={style.notice}>{notice}</span>;
}
