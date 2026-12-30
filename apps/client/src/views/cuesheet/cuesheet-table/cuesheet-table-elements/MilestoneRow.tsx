import { FlexRender } from '@tanstack/react-table';
import { OntimeMilestone, SupportedEntry } from 'ontime-types';
import { CSSProperties, memo } from 'react';

import { useIsEntryCopyTarget } from '../../../../common/stores/entryCopyStore';
import { cx } from '../../../../common/utils/styleUtils';
import { AppMode } from '../../../../ontimeConfig';
import RowMenuButton from '../cuesheet-table-menu/RowMenuButton';
import type { TableMenu } from '../cuesheet-table-menu/useTableMenu';
import type { CuesheetColumn, CuesheetTable, CuesheetTableMeta } from '../cuesheetTable.features';

import style from './MilestoneRow.module.scss';

interface MilestoneRowProps {
  entry: OntimeMilestone;
  isPast: boolean;
  parentBgColour?: string;
  rowId: string;
  table: CuesheetTable;
  options: CuesheetTableMeta['options'];
  visibleColumns: CuesheetColumn[];
  injectedStyles?: CSSProperties;
  hasCursor?: boolean;
  menu: TableMenu;
}

export default memo(MilestoneRow);
function MilestoneRow({
  entry,
  isPast,
  parentBgColour,
  rowId,
  table,
  options,
  visibleColumns,
  injectedStyles,
  hasCursor,
  menu,
  ...virtuosoProps
}: MilestoneRowProps) {
  const { id: entryId, colour } = entry;
  const { cuesheetMode } = options;
  const isCopyTarget = useIsEntryCopyTarget(entryId);

  const cells = table.getRow(rowId).getAllCellsByColumnId();

  return (
    <tr
      className={cx([
        style.milestoneRow,
        isPast && style.past,
        isCopyTarget && style.copyTarget,
        Boolean(parentBgColour) && style.hasParent,
      ])}
      style={{
        ...injectedStyles,
        '--user-bg': parentBgColour ?? 'transparent',
        ...(colour ? { '--milestone': colour } : {}),
      }}
      data-testid='cuesheet-milestone'
      data-cursor={hasCursor}
      data-entry-id={entryId}
      {...virtuosoProps}
    >
      {cuesheetMode === AppMode.Edit && (
        <td className={style.actionColumn} tabIndex={-1} role='cell'>
          <RowMenuButton entryId={entryId} type={SupportedEntry.Milestone} menu={menu} />
        </td>
      )}
      <td className={style.indexColumn} tabIndex={-1} role='cell'>
        <span className={style.diamond} />
      </td>
      {visibleColumns.map((column) => {
        const cell = cells[column.id];
        const canRender = column.id !== 'duration' && column.id !== 'timeStart' && column.id !== 'timeEnd';
        return (
          <td
            key={cell.id}
            style={{ width: `calc(var(--col-${column.id}-size) * 1px)` }}
            tabIndex={-1}
            role='cell'
            data-column-id={column.id}
          >
            {canRender && <FlexRender cell={cell} />}
          </td>
        );
      })}
    </tr>
  );
}
