import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { ErrorBoundary } from '@sentry/react';
import { RuntimeStore } from 'ontime-types';
import { MouseEvent, PropsWithChildren, memo } from 'react';

import ConnectionIndicator from '../../common/components/connection-indicator/ConnectionIndicator';
import { useLoadedRundownAuxData } from '../../common/hooks-query/useLoadedRundown';
import useProjectData from '../../common/hooks-query/useProjectData';
import { useIsOnline } from '../../common/hooks/useSocket';
import { useRuntimeStore } from '../../common/stores/runtime';
import { AppMode } from '../../ontimeConfig';
import { getShowMessage } from '../../views/timer/timer.utils';
import { useEditorFollowMode } from '../rundown/useEditorFollowMode';
import { ClockOverview } from './composite/TimeElements';

import style from './EditorOverview.module.scss';

export default memo(EditorOverview);
function EditorOverview({ children }: PropsWithChildren) {
  const isOnline = useIsOnline();
  const { editorMode } = useEditorFollowMode();

  return (
    <div className={style.overview} data-offline={!isOnline || undefined}>
      <ErrorBoundary>
        <div className={style.left}>
          <ConnectionIndicator />
          <div className={style.nav}>{children}</div>
          <Titles />
        </div>
        <ModeSwitch />
        <div className={style.right}>
          {editorMode === AppMode.Edit && <OnScreenNotice />}
          <ClockOverview shouldFormat className={style.clock} />
        </div>
      </ErrorBoundary>
    </div>
  );
}

function Titles() {
  const { data: projectData } = useProjectData();
  const { data: rundownData } = useLoadedRundownAuxData();

  const projectTitle = projectData.title.trim();
  const rundownTitle = rundownData.title.trim();

  return (
    <div className={style.titles}>
      {projectTitle && (
        <div className={style.project} title={projectTitle}>
          {projectTitle}
        </div>
      )}
      {rundownTitle && (
        <div className={style.rundown} title={rundownTitle}>
          {rundownTitle}
        </div>
      )}
    </div>
  );
}

function ModeSwitch() {
  const { editorMode, setEditorMode } = useEditorFollowMode();

  const handleChange = (value: AppMode[]) => {
    // pressing the current mode would leave none
    const mode = value.at(0);
    if (mode) setEditorMode(mode);
  };

  // a click leaves no focus behind, or Space would press the switch instead of starting the show
  const releaseFocus = (event: MouseEvent<HTMLButtonElement>) => {
    const isPointerClick = event.detail > 0;
    if (isPointerClick) event.currentTarget.blur();
  };

  return (
    <ToggleGroup value={[editorMode]} onValueChange={handleChange} className={style.modes}>
      <Toggle value={AppMode.Edit} className={style.mode} title='Arrange the rundown'>
        Edit
      </Toggle>
      <Toggle
        value={AppMode.Run}
        className={style.mode}
        title='Operate the show. Space starts the next event, N loads it'
        onClick={releaseFocus}
      >
        Run
      </Toggle>
    </ToggleGroup>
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
