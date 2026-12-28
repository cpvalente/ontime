import { Popover } from '@base-ui/react/popover';
import { Toolbar } from '@base-ui/react/toolbar';
import { ReactNode } from 'react';
import { IoChevronDown, IoOptions } from 'react-icons/io5';

import Button from '../../../../common/components/buttons/Button';
import Checkbox from '../../../../common/components/checkbox/Checkbox';
import * as Editor from '../../../../common/components/editor-utils/EditorUtils';
import PopoverContents from '../../../../common/components/popover/Popover';
import SegmentedControl from '../../../../common/components/segmented-control/SegmentedControl';
import { cx } from '../../../../common/utils/styleUtils';
import { AppMode } from '../../../../ontimeConfig';
import { useCuesheetPermissions } from '../../useTablePermissions';
import type { CuesheetColumn } from '../cuesheetTable.features';
import CuesheetShareModal from './CuesheetShareModal';

import style from './CuesheetTableSettings.module.scss';

const modeOptions = [
  { value: AppMode.Run, label: 'Run' },
  { value: AppMode.Edit, label: 'Edit' },
];

type TableHeaderOptionsStore = {
  hideTableSeconds: boolean;
  setOption: <K extends keyof TableHeaderOptionValues>(key: K, value: TableHeaderOptionValues[K]) => void;
};

type TableHeaderOptionValues = Pick<TableHeaderOptionsStore, 'hideTableSeconds'>;

type TableModeControls = {
  cuesheetMode: AppMode;
  setCuesheetMode: (mode: AppMode) => void;
  isCurrentRundown?: boolean;
};

interface CuesheetTableHeaderToolbarProps {
  columns: CuesheetColumn[];
  optionsStore: TableHeaderOptionsStore;
  handleShowAllColumns: () => void;
  handleResetLayout: () => void;
  insertElement?: ReactNode;
  modeControls?: TableModeControls;
  showShare?: boolean;
}

export default function CuesheetTableHeaderToolbar({
  columns,
  optionsStore,
  handleShowAllColumns,
  handleResetLayout,
  insertElement,
  modeControls,
  showShare = false,
}: CuesheetTableHeaderToolbarProps) {
  const canChangeMode = useCuesheetPermissions((state) => state.canChangeMode);
  const canShare = useCuesheetPermissions((state) => state.canShare);

  const isBackground = !(modeControls?.isCurrentRundown ?? true);

  return (
    <Toolbar.Root className={style.tableSettings} data-background-rundown={isBackground}>
      <TableSettings
        columns={columns}
        optionsStore={optionsStore}
        handleShowAllColumns={handleShowAllColumns}
        handleResetLayout={handleResetLayout}
        showShare={showShare && canShare}
      />
      {modeControls && canChangeMode && (
        <div className={style.apart}>
          {insertElement}
          <SegmentedControl
            value={modeControls.cuesheetMode}
            options={modeOptions}
            onChange={modeControls.setCuesheetMode}
            disabled={!modeControls.isCurrentRundown}
          />
        </div>
      )}
      {showShare && canShare && (
        <div className={style.shareToolbar}>
          <Editor.Separator orientation='vertical' />
          <CuesheetShareModal inToolbar />
        </div>
      )}
    </Toolbar.Root>
  );
}

interface TableSettingsProps {
  columns: CuesheetColumn[];
  optionsStore: TableHeaderOptionsStore;
  handleShowAllColumns: () => void;
  handleResetLayout: () => void;
  showShare: boolean;
}

/** Single entry point for view and column options, it also holds sharing on small screens to keep the toolbar short */
function TableSettings({
  columns,
  optionsStore,
  handleShowAllColumns,
  handleResetLayout,
  showShare,
}: TableSettingsProps) {
  return (
    <Popover.Root>
      <Popover.Trigger
        render={
          <Toolbar.Button
            render={
              <Button variant='ghosted-white' aria-label='Table options'>
                <IoOptions />
                <span className={style.optionsLabel}>Options</span>
                <IoChevronDown />
              </Button>
            }
          />
        }
      />

      <PopoverContents align='start' className={style.inline}>
        <div className={style.column}>
          <Editor.Label className={style.sectionTitle}>Columns</Editor.Label>
          {columns.map((column) => {
            const columnHeader = column.columnDef.header;
            const visible = column.getIsVisible();

            return (
              <Editor.Label key={`${column.id}-${visible}`} className={style.option}>
                <Checkbox defaultChecked={visible} onCheckedChange={(checked) => column.toggleVisibility(checked)} />
                {columnHeader as ReactNode}
              </Editor.Label>
            );
          })}
        </div>

        <div className={cx([style.column, style.actions])}>
          <Editor.Label className={style.sectionTitle}>Table</Editor.Label>
          <Editor.Label className={style.option}>
            <Checkbox
              defaultChecked={optionsStore.hideTableSeconds}
              onCheckedChange={(checked) => optionsStore.setOption('hideTableSeconds', checked)}
            />
            Hide seconds
          </Editor.Label>
          <Button size='small' fluid onClick={handleShowAllColumns}>
            Show all columns
          </Button>
          <Button size='small' fluid onClick={handleResetLayout}>
            Reset layout
          </Button>
          {showShare && (
            <div className={style.shareMenu}>
              <Editor.Separator orientation='horizontal' />
              <CuesheetShareModal />
            </div>
          )}
        </div>
      </PopoverContents>
    </Popover.Root>
  );
}
