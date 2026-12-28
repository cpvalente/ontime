import { Popover } from '@base-ui/react/popover';
import { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IoChevronDown, IoOptions } from 'react-icons/io5';

import Button from '../../../../common/components/buttons/Button';
import Checkbox from '../../../../common/components/checkbox/Checkbox';
import * as Editor from '../../../../common/components/editor-utils/EditorUtils';
import PopoverContents from '../../../../common/components/popover/Popover';
import { cx } from '../../../../common/utils/styleUtils';
import { useCuesheetPermissions } from '../../useTablePermissions';
import type { CuesheetColumn } from '../cuesheetTable.features';
import CuesheetShareModal from './CuesheetShareModal';

import style from './CuesheetTableSettings.module.scss';

type TableHeaderOptionsStore = {
  hideTableSeconds: boolean;
  setOption: <K extends keyof TableHeaderOptionValues>(key: K, value: TableHeaderOptionValues[K]) => void;
};

type TableHeaderOptionValues = Pick<TableHeaderOptionsStore, 'hideTableSeconds'>;

interface CuesheetTableHeaderToolbarProps {
  columns: CuesheetColumn[];
  optionsStore: TableHeaderOptionsStore;
  handleShowAllColumns: () => void;
  handleResetLayout: () => void;
  /** element which holds the options, null until it is ready. Without it they have a row over the table */
  optionsSlot?: HTMLElement | null;
}

export default function CuesheetTableHeaderToolbar({ optionsSlot, ...tableSettings }: CuesheetTableHeaderToolbarProps) {
  const canShare = useCuesheetPermissions((state) => state.canShare);

  if (optionsSlot === undefined) {
    return (
      <div className={style.tableSettings}>
        <TableSettings {...tableSettings} showShare={false} />
      </div>
    );
  }

  return optionsSlot && createPortal(<TableSettings {...tableSettings} showShare={canShare} />, optionsSlot);
}

interface TableSettingsProps {
  columns: CuesheetColumn[];
  optionsStore: TableHeaderOptionsStore;
  handleShowAllColumns: () => void;
  handleResetLayout: () => void;
  showShare: boolean;
}

/** Single entry point for view and column options, it also holds sharing on small screens to keep the header short */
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
          <Button variant='ghosted-white' aria-label='Table options'>
            <IoOptions />
            <span className={style.optionsLabel}>Options</span>
            <IoChevronDown className={style.optionsArrow} />
          </Button>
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
              <CuesheetShareModal inMenu />
            </div>
          )}
        </div>
      </PopoverContents>
    </Popover.Root>
  );
}
