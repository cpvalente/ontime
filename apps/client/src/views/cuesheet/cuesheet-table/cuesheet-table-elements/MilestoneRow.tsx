import { FlexRender } from '@tanstack/react-table';
import { OntimeMilestone, SupportedEntry } from 'ontime-types';
import { CSSProperties, memo } from 'react';
import { IoEllipsisHorizontal } from 'react-icons/io5';

import IconButton from '../../../../common/components/buttons/IconButton';
import { useRundownScope } from '../../../../common/context/RundownScopeContext';
import { cx, enDash, getAccessibleColour } from '../../../../common/utils/styleUtils';
import { AppMode } from '../../../../ontimeConfig';
import { useCuesheetTableMenu } from '../cuesheet-table-menu/useCuesheetTableMenu';
import type { CuesheetColumn, CuesheetTable, CuesheetTableMeta } from '../cuesheetTable.features';

import style from './MilestoneRow.module.scss';

interface MilestoneRowProps {
  entry: OntimeMilestone;
  isPast: boolean;
  parentBgColour?: string;
  rowId: string;
  rowIndex: number;
  table: CuesheetTable;
  options: CuesheetTableMeta['options'];
  visibleColumns: CuesheetColumn[];
  injectedStyles?: CSSProperties;
  hasCursor?: boolean;
}

export default memo(MilestoneRow);
function MilestoneRow({
  entry,
  isPast,
  parentBgColour,
  rowId,
  rowIndex,
  table,
  options,
  visibleColumns,
  injectedStyles,
  hasCursor,
  ...virtuosoProps
}: MilestoneRowProps) {
  const { id: entryId, parent: parentId, colour } = entry;
  const { cuesheetMode, hideIndexColumn } = options;

  const { scopeId } = useRundownScope();
  const openMenu = useCuesheetTableMenu((store) => store.openMenu);

  const cells = table.getRow(rowId).getAllCellsByColumnId();

  return (
    <tr
      className={cx([
        style.milestoneRow,
        colour && style.coloured,
        isPast && style.past,
        Boolean(parentBgColour) && style.hasParent,
      ])}
      style={{
        ...injectedStyles,
        '--user-bg': parentBgColour ?? 'transparent',
        '--entry-colour': getAccessibleColour(colour).backgroundColor,
      }}
      data-testid='cuesheet-milestone'
      data-cursor={hasCursor}
      {...virtuosoProps}
    >
      {cuesheetMode === AppMode.Edit && (
        <td className={style.actionColumn} tabIndex={-1} role='cell'>
          <IconButton
            aria-label='Options'
            variant='ghosted-white'
            size='small'
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const yPos = 8 + rect.y + rect.height / 2;
              openMenu({ x: rect.x, y: yPos }, entryId, SupportedEntry.Milestone, rowIndex, parentId, null, scopeId);
            }}
          >
            <IoEllipsisHorizontal />
          </IconButton>
        </td>
      )}
      {!hideIndexColumn && (
        <td className={style.indexColumn} tabIndex={-1} role='cell'>
          {enDash}
        </td>
      )}
      {visibleColumns.map((column) => {
        const cell = cells[column.id];
        const canRender = column.id !== 'duration' && column.id !== 'timeStart' && column.id !== 'timeEnd';
        return (
          <td
            key={cell.id}
            className={canRender ? style.content : undefined}
            style={{ width: `calc(var(--col-${column.id}-size) * 1px)` }}
            tabIndex={-1}
          >
            {canRender && <FlexRender cell={cell} />}
          </td>
        );
      })}
    </tr>
  );
}
