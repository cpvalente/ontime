import { Toolbar } from '@base-ui/react/toolbar';
import { SupportedEntry } from 'ontime-types';
import { memo } from 'react';
import { IoAdd } from 'react-icons/io5';
import { LuArrowUpRight, LuColumns2, LuPanelRight } from 'react-icons/lu';

import Button from '../../../common/components/buttons/Button';
import IconButton from '../../../common/components/buttons/IconButton';
import { DropdownMenu } from '../../../common/components/dropdown-menu/DropdownMenu';
import SegmentedControl from '../../../common/components/segmented-control/SegmentedControl';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { handleLinks } from '../../../common/utils/linkUtils';
import { cx } from '../../../common/utils/styleUtils';
import { AppMode } from '../../../ontimeConfig';
import { useSidePanel } from '../../../views/editor/useSidePanel';
import { useSplitRundown } from '../../../views/editor/useSplitRundown';
import { addableEntries } from '../addableEntries';
import { useAddEntry } from '../rundown-context-menu/useAddEntry';
import { RundownViewMode } from '../rundown.options';
import SplitRundownPicker, { SplitCloseButton } from '../split/SplitRundownPicker';
import { useEditorFollowMode } from '../useEditorFollowMode';
import RundownMenu from './RundownMenu';

import style from './RundownHeader.module.scss';

const modeOptions = [
  { value: AppMode.Edit, label: 'Edit', tooltip: 'Manual editing without playback automation' },
  { value: AppMode.Run, label: 'Run', tooltip: 'Live playback view with auto-follow' },
];

const viewOptions = [
  { value: RundownViewMode.List, label: 'List', tooltip: 'View rundown in list mode' },
  { value: RundownViewMode.Table, label: 'Table', tooltip: 'View rundown in table mode' },
];

interface RundownHeaderProps {
  /** a phone only has room to choose what it shows */
  isSmallDevice?: boolean;
  isExtracted?: boolean;
  viewMode: RundownViewMode;
  setViewMode: (mode: RundownViewMode) => void;
}

export default memo(RundownHeader);
function RundownHeader({ isSmallDevice, isExtracted, viewMode, setViewMode }: RundownHeaderProps) {
  const { editorMode, setEditorMode } = useEditorFollowMode();

  return (
    <Toolbar.Root className={cx([style.header, isExtracted && style.extracted])}>
      {isExtracted && <SegmentedControl value={editorMode} options={modeOptions} onChange={setEditorMode} />}
      <SegmentedControl variant='subtle' value={viewMode} options={viewOptions} onChange={setViewMode} />
      {!isSmallDevice && <HeaderActions isExtracted={isExtracted} />}
    </Toolbar.Root>
  );
}

function HeaderActions({ isExtracted }: Pick<RundownHeaderProps, 'isExtracted'>) {
  // only the split side chooses its rundown, the other sides follow the loaded one
  const { followsLoaded } = useRundownScope();
  const { editorMode } = useEditorFollowMode();

  if (!followsLoaded) {
    return (
      <>
        <SplitRundownPicker />
        <div className={style.apart}>
          <AddMenu />
          <SplitCloseButton />
        </div>
      </>
    );
  }

  return (
    <div className={style.apart}>
      {editorMode === AppMode.Edit && <AddMenu />}
      {!isExtracted && <EditorActions />}
      <RundownMenu allowNavigation={!isExtracted} />
    </div>
  );
}

/** Adds after the selection, without one at the end */
function AddMenu() {
  const addEntry = useAddEntry();
  const { selectionStore } = useRundownScope();

  const add = (type: SupportedEntry) => addEntry(type, { after: selectionStore.getState().getCopyIds().at(-1) });

  return (
    <DropdownMenu
      render={<Toolbar.Button render={<Button variant='subtle-white' />} />}
      items={addableEntries.map(({ type, label }) => ({ type: 'item', label, onClick: () => add(type) }))}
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
          render={<Button variant='ghosted-white' />}
          className={style.toggle}
          aria-pressed={splitRundownId !== null}
          onClick={splitRundownId ? () => setSplitRundownId(null) : openSplit}
        >
          <LuColumns2 /> Split
        </Toolbar.Button>
      )}
      {splitRundownId === null && (
        <Toolbar.Button
          render={<IconButton variant='ghosted-white' />}
          className={style.toggle}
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
        onClick={(event) => handleLinks(`rundown?mode=${editorMode}`, event)}
      >
        <LuArrowUpRight />
      </Toolbar.Button>
    </>
  );
}
