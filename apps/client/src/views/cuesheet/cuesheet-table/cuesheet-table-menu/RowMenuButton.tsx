import { EntryId, OntimeEntry } from 'ontime-types';
import { IoEllipsisHorizontal } from 'react-icons/io5';

import IconButton from '../../../../common/components/buttons/IconButton';
import { useCuesheetPermissions } from '../../useTablePermissions';
import { hasTableMenu } from './tableMenu.utils';
import type { TableMenu } from './useTableMenu';

interface RowMenuButtonProps {
  entryId: EntryId;
  type: OntimeEntry['type'];
  menu: TableMenu;
}

export default function RowMenuButton({ entryId, type, menu }: RowMenuButtonProps) {
  const hasMenu = useCuesheetPermissions((state) => hasTableMenu(type, state));

  return (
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
  );
}
