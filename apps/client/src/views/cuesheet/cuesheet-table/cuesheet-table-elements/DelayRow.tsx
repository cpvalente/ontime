import { EntryId, SupportedEntry } from 'ontime-types';
import { CSSProperties, memo } from 'react';

import { useIsEntryCopyTarget } from '../../../../common/stores/entryCopyStore';
import { cx } from '../../../../common/utils/styleUtils';
import { formatDelay } from '../../../../features/rundown/rundown-delay/delay.utils';
import { AppMode } from '../../../../ontimeConfig';
import RowMenuButton from '../cuesheet-table-menu/RowMenuButton';
import type { TableMenu } from '../cuesheet-table-menu/useTableMenu';
import type { CuesheetColumn, CuesheetTableMeta } from '../cuesheetTable.features';

import style from './DelayRow.module.scss';

interface DelayRowProps {
  entryId: EntryId;
  duration: number;
  groupColour: string | undefined;
  injectedStyles?: CSSProperties;
  hasCursor?: boolean;
  menu: TableMenu;
  options: CuesheetTableMeta['options'];
  visibleColumns: CuesheetColumn[];
}

function DelayRow({
  entryId,
  duration,
  groupColour,
  injectedStyles,
  hasCursor,
  menu,
  options,
  visibleColumns,
  ...virtuosoProps
}: DelayRowProps) {
  const isCopyTarget = useIsEntryCopyTarget(entryId);
  const rowStyle = { ...injectedStyles, '--user-bg': groupColour ?? 'transparent' };

  if (duration === 0) {
    return (
      <tr
        className={cx([style.delayRow, style.delayRowHidden])}
        data-testid='cuesheet-delay-hidden'
        data-hidden-delay
        style={rowStyle}
        {...virtuosoProps}
      >
        <td />
      </tr>
    );
  }

  // in line with the titles and starts of the events, or in the first column when those are not there
  const labelColumn = visibleColumns.find(({ id }) => id === 'title') ?? visibleColumns[0];
  const valueColumn = visibleColumns.find(({ id }) => id === 'timeStart') ?? labelColumn;

  return (
    <tr
      className={cx([style.delayRow, isCopyTarget && style.copyTarget])}
      data-testid='cuesheet-delay'
      style={rowStyle}
      data-cursor={hasCursor}
      data-entry-id={entryId}
      {...virtuosoProps}
    >
      {options.cuesheetMode === AppMode.Edit && (
        <td className={style.actionColumn} tabIndex={-1} role='cell'>
          <RowMenuButton entryId={entryId} type={SupportedEntry.Delay} menu={menu} />
        </td>
      )}
      <td className={cx([style.indexColumn, style.line])} tabIndex={-1} role='cell' />
      {visibleColumns.map((column) => (
        <td
          key={column.id}
          className={style.line}
          style={{ width: `calc(var(--col-${column.id}-size) * 1px)` }}
          tabIndex={-1}
          role='cell'
        >
          {column === labelColumn && <span className={style.label}>Delay</span>}
          {column === valueColumn && <span className={style.value}>{formatDelay(duration)}</span>}
        </td>
      ))}
    </tr>
  );
}

export default memo(DelayRow);
