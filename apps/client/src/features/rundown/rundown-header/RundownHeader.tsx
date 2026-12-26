import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { Toolbar } from '@base-ui/react/toolbar';
import { SupportedEntry } from 'ontime-types';
import { memo } from 'react';
import { IoAdd } from 'react-icons/io5';
import { LuArrowUpRight, LuColumns2, LuPanelRight } from 'react-icons/lu';

import Button from '../../../common/components/buttons/Button';
import IconButton from '../../../common/components/buttons/IconButton';
import { DropdownMenu } from '../../../common/components/dropdown-menu/DropdownMenu';
import Tooltip from '../../../common/components/tooltip/Tooltip';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { handleLinks } from '../../../common/utils/linkUtils';
import { cx } from '../../../common/utils/styleUtils';
import { AppMode } from '../../../ontimeConfig';
import { useSidePanel } from '../../../views/editor/useSidePanel';
import { useSplitRundown } from '../../../views/editor/useSplitRundown';
import { useAddEntry } from '../rundown-context-menu/useAddEntry';
import { RundownViewMode } from '../rundown.options';
import SplitRundownPicker, { SplitCloseButton } from '../split/SplitRundownPicker';
import { useEditorFollowMode } from '../useEditorFollowMode';
import RundownMenu from './RundownMenu';

import style from './RundownHeader.module.scss';

interface RundownHeaderProps {
  isExtracted?: boolean;
  viewMode: RundownViewMode;
  setViewMode: (mode: RundownViewMode) => void;
}

export default memo(RundownHeader);
function RundownHeader({ isExtracted, viewMode, setViewMode }: RundownHeaderProps) {
  // only the split side chooses its rundown, the other sides follow the loaded one
  const { followsLoaded, isLoaded } = useRundownScope();
  const isChosenSplit = !followsLoaded;
  const { editorMode, setEditorMode } = useEditorFollowMode();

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
    <Toolbar.Root className={cx([style.header, isExtracted && style.extracted])}>
      {isExtracted && (
        <ToggleGroup value={[editorMode]} onValueChange={toggleAppMode} className={style.group}>
          <Tooltip
            text='Manual editing without playback automation'
            render={<Toolbar.Button render={<Toggle />} value={AppMode.Edit} className={style.radioButton} />}
          >
            Edit
          </Tooltip>
          <Tooltip
            text='Live playback view with auto-follow'
            render={<Toolbar.Button render={<Toggle />} value={AppMode.Run} className={style.radioButton} />}
          >
            Run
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
        <>
          <SplitRundownPicker />
          {!isLoaded && <span className={style.notLive}>Not live</span>}
          <div className={style.apart}>
            <AddMenu />
            <SplitCloseButton />
          </div>
        </>
      ) : (
        <div className={style.apart}>
          {editorMode === AppMode.Edit && <AddMenu />}
          {!isExtracted && <EditorActions />}
          <RundownMenu allowNavigation={!isExtracted} />
        </div>
      )}
    </Toolbar.Root>
  );
}

/** Adds after the selection, without one at the end */
function AddMenu() {
  const addEntry = useAddEntry();
  const { selectionStore } = useRundownScope();

  const add = (type: SupportedEntry) => addEntry(type, { after: selectionStore.getState().getCopyIds().at(-1) });

  return (
    <DropdownMenu
      render={<Toolbar.Button render={<Button variant='subtle' />} />}
      items={[
        { type: 'item', label: 'Event', onClick: () => add(SupportedEntry.Event) },
        { type: 'item', label: 'Group', onClick: () => add(SupportedEntry.Group) },
        { type: 'item', label: 'Milestone', onClick: () => add(SupportedEntry.Milestone) },
        { type: 'item', label: 'Delay', onClick: () => add(SupportedEntry.Delay) },
      ]}
    >
      <IoAdd /> Add
    </DropdownMenu>
  );
}

/** Controls which only make sense inside the editor */
function EditorActions() {
  const { editorMode } = useEditorFollowMode();
  const { splitRundownId, setSplitRundownId, openSplit } = useSplitRundown();
  const { isOpen: isSideOpen, toggle: toggleSide } = useSidePanel();

  return (
    <>
      {editorMode === AppMode.Edit && (
        <Toolbar.Button
          render={<Button variant='subtle' />}
          className={cx([splitRundownId && style.splitOpen])}
          aria-pressed={splitRundownId !== null}
          onClick={splitRundownId ? () => setSplitRundownId(null) : openSplit}
        >
          <LuColumns2 /> Split
        </Toolbar.Button>
      )}
      {splitRundownId === null && (
        <Toolbar.Button
          render={<IconButton variant='ghosted-white' />}
          aria-label='Toggle right side'
          title='Toggle right side'
          aria-pressed={isSideOpen}
          onClick={toggleSide}
        >
          <LuPanelRight />
        </Toolbar.Button>
      )}
      <Toolbar.Button
        render={<IconButton variant='ghosted-white' />}
        aria-label='Open in new window'
        title='Open in new window'
        onClick={(event) => handleLinks('rundown', event)}
      >
        <LuArrowUpRight />
      </Toolbar.Button>
    </>
  );
}
