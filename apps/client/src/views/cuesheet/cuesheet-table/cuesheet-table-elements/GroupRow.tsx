import { FlexRender } from '@tanstack/react-table';
import { OntimeGroup, SupportedEntry } from 'ontime-types';
import { CSSProperties, memo } from 'react';

import { useIsEntryCopyTarget } from '../../../../common/stores/entryCopyStore';
import { cx } from '../../../../common/utils/styleUtils';
import RowMenuCell from '../cuesheet-table-menu/RowMenuCell';
import type { TableMenu } from '../cuesheet-table-menu/useTableMenu';
import type { CuesheetColumn, CuesheetTable, CuesheetTableMeta } from '../cuesheetTable.features';

import style from './GroupRow.module.scss';

interface GroupRowProps {
  entry: OntimeGroup;
  rowId: string;
  table: CuesheetTable;
  options: CuesheetTableMeta['options'];
  visibleColumns: CuesheetColumn[];
  injectedStyles?: CSSProperties;
  hasCursor?: boolean;
  menu: TableMenu;
}

export default memo(GroupRow);
function GroupRow({
  entry,
  rowId,
  table,
  options,
  visibleColumns,
  injectedStyles,
  hasCursor,
  menu,
  ...virtuosoProps
}: GroupRowProps) {
  const { id: groupId, colour } = entry;
  const isCopyTarget = useIsEntryCopyTarget(groupId);

  const cells = table.getRow(rowId).getAllCellsByColumnId();

  return (
    <tr
      className={cx([style.groupRow, isCopyTarget && style.copyTarget])}
      style={{ ...injectedStyles, '--user-bg': colour }}
      data-testid='cuesheet-group'
      data-cursor={hasCursor}
      data-entry-id={groupId}
      {...virtuosoProps}
    >
      <RowMenuCell
        entryId={groupId}
        type={SupportedEntry.Group}
        menu={menu}
        cuesheetMode={options.cuesheetMode}
        className={style.actionColumn}
      />
      <td className={style.indexColumn} tabIndex={-1} role='cell' />
      {visibleColumns.map((column) => {
        const cell = cells[column.id];
        return (
          <td
            key={cell.id}
            tabIndex={-1}
            style={{
              width: `calc(var(--col-${column.id}-size) * 1px)`,
            }}
            role='cell'
            data-column-id={column.id}
          >
            <FlexRender cell={cell} />
          </td>
        );
      })}
    </tr>
  );
}
