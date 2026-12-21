import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { Toolbar } from '@base-ui/react/toolbar';
import { memo } from 'react';

import Tooltip from '../../../common/components/tooltip/Tooltip';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { AppMode } from '../../../ontimeConfig';
import { EditorLayoutMode, useEditorLayout } from '../../../views/editor/useEditorLayout';
import { RundownViewMode } from '../rundown.options';
import SplitLoadButton from '../split/SplitLoadButton';
import SplitRundownPicker, { SplitCloseButton } from '../split/SplitRundownPicker';
import { useEditorFollowMode } from '../useEditorFollowMode';
import RundownMenu from './RundownMenu';

import style from './RundownHeader.module.scss';

interface RundownHeaderProps {
  isExtracted?: boolean;
  viewMode: RundownViewMode;
  setViewMode: (mode: RundownViewMode) => void;
}

interface HeaderControlsConfig {
  showRunEditToggle: boolean;
  showOverflowMenu: boolean;
}

export const HEADER_CONTROLS_CONFIG: Record<EditorLayoutMode, HeaderControlsConfig> = {
  [EditorLayoutMode.CONTROL]: {
    showRunEditToggle: true,
    showOverflowMenu: true,
  },
  [EditorLayoutMode.PLANNING]: {
    showRunEditToggle: false,
    showOverflowMenu: true,
  },
  [EditorLayoutMode.TRACKING]: {
    showRunEditToggle: false,
    showOverflowMenu: false,
  },
} as const;

export default memo(RundownHeader);
function RundownHeader({ isExtracted, viewMode, setViewMode }: RundownHeaderProps) {
  // only the split side chooses its rundown, the other sides follow the loaded one
  const { followsLoaded } = useRundownScope();
  const isChosenSplit = !followsLoaded;
  const { editorMode, setEditorMode } = useEditorFollowMode();
  const { layoutMode } = useEditorLayout();

  const { showRunEditToggle, showOverflowMenu } = HEADER_CONTROLS_CONFIG[layoutMode];

  const toggleAppMode = (mode: AppMode[]) => {
    // we need to stop user from deselecting a mode
    const newValue = mode.at(0);
    if (!newValue) return;
    setEditorMode(newValue);
  };

  const toggleViewMode = (mode: RundownViewMode[]) => {
    const newValue = mode.at(0);
    if (!newValue) return;
    setViewMode(newValue);
  };

  return (
    <Toolbar.Root className={style.header}>
      {isChosenSplit && <SplitRundownPicker />}
      {showRunEditToggle && (
        <ToggleGroup value={[editorMode]} onValueChange={toggleAppMode} className={style.group}>
          <Tooltip
            text='Live playback view with auto-follow'
            render={<Toolbar.Button render={<Toggle />} value={AppMode.Run} className={style.radioButton} />}
          >
            Run
          </Tooltip>
          <Tooltip
            text='Manual editing without playback automation'
            render={<Toolbar.Button render={<Toggle />} value={AppMode.Edit} className={style.radioButton} />}
          >
            Edit
          </Tooltip>
        </ToggleGroup>
      )}

      <ToggleGroup value={[viewMode]} onValueChange={toggleViewMode} className={style.group}>
        <Tooltip
          text='View rundown in list mode'
          render={<Toolbar.Button render={<Toggle />} value={RundownViewMode.List} className={style.radioButton} />}
        >
          List
        </Tooltip>
        <Tooltip
          text='View rundown in table mode'
          render={<Toolbar.Button render={<Toggle />} value={RundownViewMode.Table} className={style.radioButton} />}
        >
          Table
        </Tooltip>
      </ToggleGroup>

      {isChosenSplit ? (
        <div className={style.apart}>
          <SplitLoadButton />
          <SplitCloseButton />
        </div>
      ) : (
        showOverflowMenu && <RundownMenu allowNavigation={!isExtracted} />
      )}
    </Toolbar.Root>
  );
}
