import { SortableContext, horizontalListSortingStrategy } from '@dnd-kit/sortable';
import { FlexRender } from '@tanstack/react-table';
import { memo } from 'react';
import { IoLockClosed } from 'react-icons/io5';

import { AppMode } from '../../../../ontimeConfig';
import { useCuesheetPermissions } from '../../useTablePermissions';
import { hasMenuColumn } from '../cuesheet-table-menu/tableMenu.utils';
import { useColumnMenu } from '../cuesheet-table-menu/useColumnMenu';
import type { CuesheetColumn, CuesheetHeaderGroup } from '../cuesheetTable.features';
import SortableCell from './SortableCell';

import style from '../CuesheetTable.module.scss';

interface CuesheetHeaderProps {
  /** all columns, also the hidden ones */
  columns: CuesheetColumn[];
  headerGroup: CuesheetHeaderGroup;
  cuesheetMode: AppMode;
}

/**
 * Widths are CSS variables, so a resize does not render the header again.
 * It has to stay mounted: a touch only reports to the element it started on
 */
export default memo(CuesheetHeader);
function CuesheetHeader({ columns, headerGroup, cuesheetMode }: CuesheetHeaderProps) {
  const { openColumnMenu, openTableMenu } = useColumnMenu();
  const hasColumn = useCuesheetPermissions(hasMenuColumn);

  return (
    <tr>
      {hasColumn && <th className={style.actionColumn} tabIndex={-1} />}
      <th className={style.indexColumn} tabIndex={-1}>
        {/* always on screen, so the way back when every column is hidden */}
        <button
          type='button'
          className={style.columnLabel}
          aria-label='Table menu'
          aria-haspopup='menu'
          onClick={(event) => openTableMenu(event, columns)}
          onContextMenu={(event) => openTableMenu(event, columns)}
        >
          #
        </button>
      </th>
      <SortableContext items={headerGroup.headers} strategy={horizontalListSortingStrategy}>
        {headerGroup.headers.map((header) => {
          // a lock marks the columns which the user may only read. Not in Run, where nothing can be edited
          const isLocked = cuesheetMode === AppMode.Edit && !header.column.columnDef.meta?.canWrite;
          return (
            <SortableCell key={header.column.id} header={header} onMenu={openColumnMenu}>
              {isLocked && <IoLockClosed className={style.lock} role='img' aria-label='Read only' />}
              <FlexRender header={header} />
            </SortableCell>
          );
        })}
      </SortableContext>
    </tr>
  );
}
