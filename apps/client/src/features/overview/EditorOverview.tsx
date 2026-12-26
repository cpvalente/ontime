import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { ErrorBoundary } from '@sentry/react';
import { RuntimeStore } from 'ontime-types';
import { MouseEvent, PropsWithChildren, memo } from 'react';
import { useSearchParams } from 'react-router';

import ConnectionIndicator from '../../common/components/connection-indicator/ConnectionIndicator';
import { useLoadedRundownAuxData } from '../../common/hooks-query/useLoadedRundown';
import useProjectData from '../../common/hooks-query/useProjectData';
import { useIsOnline } from '../../common/hooks/useSocket';
import { useRuntimeStore } from '../../common/stores/runtime';
import { AppMode } from '../../ontimeConfig';
import { useSidePanel } from '../../views/editor/useSidePanel';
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
        <ConnectionIndicator />
        <div className={style.nav}>{children}</div>
        <Titles />
        {editorMode === AppMode.Edit && <OnScreenNotice />}
        <ModeSwitch />
        <ClockOverview shouldFormat className={style.clock} />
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

/** What covers the timer screens is controlled in Run, so Edit says so and leads there */
function OnScreenNotice() {
  const notice = useRuntimeStore(selectOnScreen);
  const [, setSearchParams] = useSearchParams();
  const { open: openControls } = useSidePanel(AppMode.Run);

  if (notice === null) return null;

  const goToControls = () => {
    openControls();
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set('mode', AppMode.Run);
      // the settings would cover the controls
      next.delete('settings');
      return next;
    });
  };

  return (
    <button type='button' className={style.notice} title='Go to its controls in Run' onClick={goToControls}>
      {notice}
    </button>
  );
}
