import { SortableContext, horizontalListSortingStrategy } from '@dnd-kit/sortable';
import { FlexRender } from '@tanstack/react-table';
import { IoLockClosed } from 'react-icons/io5';

import { AppMode } from '../../../../ontimeConfig';
import type { CuesheetHeaderCell, CuesheetHeaderGroup } from '../cuesheetTable.features';
import { Draggable, SortableCell, TableCell } from './SortableCell';

import style from '../CuesheetTable.module.scss';

interface CuesheetHeaderProps {
  headerGroup: CuesheetHeaderGroup;
  cuesheetMode: AppMode;
  hideIndexColumn: boolean;
}

interface HeaderLabelProps {
  header: CuesheetHeaderCell;
  cuesheetMode: AppMode;
}

/** A lock marks the columns which the user may only read. Not in Run, where nothing can be edited */
function HeaderLabel({ header, cuesheetMode }: HeaderLabelProps) {
  const isLocked = cuesheetMode === AppMode.Edit && !header.column.columnDef.meta?.canWrite;
  return (
    <>
      {isLocked && <IoLockClosed className={style.lock} role='img' aria-label='Read only' />}
      <FlexRender header={header} />
    </>
  );
}

export function SortableCuesheetHeader({ headerGroup, cuesheetMode, hideIndexColumn }: CuesheetHeaderProps) {
  return (
    <tr key={headerGroup.id}>
      {cuesheetMode === AppMode.Edit && <th className={style.actionColumn} tabIndex={-1} />}
      {!hideIndexColumn && (
        <th className={style.indexColumn} tabIndex={-1}>
          #
        </th>
      )}
      <SortableContext key={headerGroup.id} items={headerGroup.headers} strategy={horizontalListSortingStrategy}>
        {headerGroup.headers.map((header) => {
          return (
            <SortableCell
              key={header.column.columnDef.id}
              columnId={header.column.id}
              colSpan={header.colSpan}
              injectedStyles={{ width: `calc(var(--header-${header?.id}-size) * 1px)` }}
              fieldColour={header.column.columnDef.meta?.colour}
              draggable={<Draggable header={header} />}
            >
              {header.isPlaceholder ? null : <HeaderLabel header={header} cuesheetMode={cuesheetMode} />}
            </SortableCell>
          );
        })}
      </SortableContext>
    </tr>
  );
}

export function CuesheetHeader({ headerGroup, cuesheetMode, hideIndexColumn }: CuesheetHeaderProps) {
  return (
    <tr key={headerGroup.id}>
      {cuesheetMode === AppMode.Edit && <th className={style.actionColumn} tabIndex={-1} />}
      {!hideIndexColumn && (
        <th className={style.indexColumn} tabIndex={-1}>
          #
        </th>
      )}
      {headerGroup.headers.map((header) => {
        return (
          <TableCell
            key={header.column.columnDef.id}
            columnId={header.column.id}
            colSpan={header.colSpan}
            injectedStyles={{ width: `calc(var(--header-${header?.id}-size) * 1px)` }}
            fieldColour={header.column.columnDef.meta?.colour}
            draggable={<Draggable header={header} />}
          >
            {header.isPlaceholder ? null : <HeaderLabel header={header} cuesheetMode={cuesheetMode} />}
          </TableCell>
        );
      })}
    </tr>
  );
}
