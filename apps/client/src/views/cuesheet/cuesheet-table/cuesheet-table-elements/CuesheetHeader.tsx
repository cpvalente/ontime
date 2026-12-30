import { SortableContext, horizontalListSortingStrategy } from '@dnd-kit/sortable';
import { FlexRender } from '@tanstack/react-table';
import { memo } from 'react';
import { IoLockClosed } from 'react-icons/io5';

import { AppMode } from '../../../../ontimeConfig';
import { useColumnMenu } from '../cuesheet-table-menu/useColumnMenu';
import type { CuesheetHeaderGroup } from '../cuesheetTable.features';
import SortableCell from './SortableCell';

import style from '../CuesheetTable.module.scss';

interface CuesheetHeaderProps {
  headerGroup: CuesheetHeaderGroup;
  cuesheetMode: AppMode;
}

/**
 * Widths are CSS variables, so a resize does not render the header again.
 * It has to stay mounted: a touch only reports to the element it started on
 */
export default memo(CuesheetHeader);
function CuesheetHeader({ headerGroup, cuesheetMode }: CuesheetHeaderProps) {
  const openMenu = useColumnMenu();

  return (
    <tr>
      {cuesheetMode === AppMode.Edit && <th className={style.actionColumn} tabIndex={-1} />}
      <th className={style.indexColumn} tabIndex={-1}>
        #
      </th>
      <SortableContext items={headerGroup.headers} strategy={horizontalListSortingStrategy}>
        {headerGroup.headers.map((header) => {
          // a lock marks the columns which the user may only read. Not in Run, where nothing can be edited
          const isLocked = cuesheetMode === AppMode.Edit && !header.column.columnDef.meta?.canWrite;
          return (
            <SortableCell key={header.column.id} header={header} onMenu={openMenu}>
              {isLocked && <IoLockClosed className={style.lock} role='img' aria-label='Read only' />}
              <FlexRender header={header} />
            </SortableCell>
          );
        })}
      </SortableContext>
    </tr>
  );
}
