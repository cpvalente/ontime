import { EntryId, OntimeEntry } from 'ontime-types';
import { IoEllipsisHorizontal } from 'react-icons/io5';

import IconButton from '../../../../common/components/buttons/IconButton';
import { AppMode } from '../../../../ontimeConfig';
import { useCuesheetPermissions } from '../../useTablePermissions';
import { hasMenuColumn, hasTableMenu } from './tableMenu.utils';
import type { TableMenu } from './useTableMenu';

interface RowMenuCellProps {
  entryId: EntryId;
  type: OntimeEntry['type'];
  menu: TableMenu;
  cuesheetMode: AppMode;
  className: string;
}

export default function RowMenuCell({ entryId, type, menu, cuesheetMode, className }: RowMenuCellProps) {
  const hasColumn = useCuesheetPermissions(hasMenuColumn);
  const hasMenu = useCuesheetPermissions((state) => hasTableMenu(type, state)) && cuesheetMode === AppMode.Edit;

  if (!hasColumn) return null;

  return (
    <td className={className} tabIndex={-1} role='cell'>
      <IconButton
        aria-label='Entry menu'
        variant='ghosted-white'
        size='small'
        // keeps the width of the column
        style={hasMenu ? undefined : { visibility: 'hidden' }}
        onClick={(event) => menu.open(event, entryId)}
      >
        <IoEllipsisHorizontal />
      </IconButton>
    </td>
  );
}
