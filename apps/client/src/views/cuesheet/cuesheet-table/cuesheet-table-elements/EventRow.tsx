import { FlexRender } from '@tanstack/react-table';
import { OntimeEvent, RGBColour, SupportedEntry } from 'ontime-types';
import { colourToHex, cssOrHexToColour } from 'ontime-utils';
import { CSSProperties, memo, useMemo } from 'react';

import { useIsEntryCopyTarget } from '../../../../common/stores/entryCopyStore';
import { cx, getAccessibleColour } from '../../../../common/utils/styleUtils';
import { AppMode } from '../../../../ontimeConfig';
import RowMenuButton from '../cuesheet-table-menu/RowMenuButton';
import type { TableMenu } from '../cuesheet-table-menu/useTableMenu';
import type { CuesheetColumn, CuesheetTable, CuesheetTableMeta } from '../cuesheetTable.features';

import style from './EventRow.module.scss';

interface EventRowProps {
  entry: OntimeEvent;
  eventIndex: number;
  isFirstAfterGroup: boolean;
  isLoaded: boolean;
  isPast: boolean;
  groupColour: string | undefined;
  rowId: string;
  table: CuesheetTable;
  options: CuesheetTableMeta['options'];
  visibleColumns: CuesheetColumn[];
  injectedStyles?: CSSProperties;
  hasCursor?: boolean;
  menu: TableMenu;
}

export default memo(EventRow);
function EventRow({
  entry,
  eventIndex,
  isFirstAfterGroup,
  isLoaded,
  isPast,
  groupColour,
  rowId,
  table,
  options,
  visibleColumns,
  injectedStyles,
  hasCursor,
  menu,
  ...virtuosoProps
}: EventRowProps) {
  const { id, colour, skip, parent } = entry;
  const { cuesheetMode } = options;
  const isCopyTarget = useIsEntryCopyTarget(id);

  const { backgroundColor, mutedText } = useMemo(() => {
    const accessible = getAccessibleColour(colour);
    const tmpColour = cssOrHexToColour(accessible.color) as RGBColour;

    return {
      backgroundColor: accessible.backgroundColor,
      mutedText: colourToHex({ ...tmpColour, alpha: tmpColour.alpha * 0.8 }),
    };
  }, [colour]);

  // the colour of the event recedes with the row
  const isQuiet = isPast || (skip && !isLoaded);
  const cells = table.getRow(rowId).getAllCellsByColumnId();

  return (
    <tr
      id={rowId}
      className={cx([
        style.eventRow,
        colour && style.coloured,
        isPast && style.past,
        isCopyTarget && style.copyTarget,
        isLoaded && style.loaded,
        skip && style.skip,
        isFirstAfterGroup && style.firstAfterGroup,
        parent && style.hasParent,
      ])}
      style={{
        ...injectedStyles,
        '--user-bg': groupColour ?? 'transparent',
        '--entry-colour': backgroundColor,
      }}
      data-cursor={hasCursor}
      data-testid='cuesheet-event'
      data-entry-id={id}
      {...virtuosoProps}
    >
      {cuesheetMode === AppMode.Edit && (
        <td className={style.actionColumn} tabIndex={-1} role='cell'>
          <RowMenuButton entryId={id} type={SupportedEntry.Event} menu={menu} />
        </td>
      )}
      <td
        className={style.indexColumn}
        style={isQuiet ? undefined : { backgroundColor, color: mutedText }}
        tabIndex={-1}
        role='cell'
      >
        {eventIndex}
      </td>
      {visibleColumns.map((column) => {
        const cell = cells[column.id];
        return (
          <td
            key={cell.id}
            style={{ width: `calc(var(--col-${column.id}-size) * 1px)` }}
            tabIndex={-1}
            role='cell'
            data-testid={`cuesheet-cell-${column.id}`}
            data-column-id={column.id}
          >
            <FlexRender cell={cell} />
          </td>
        );
      })}
    </tr>
  );
}
