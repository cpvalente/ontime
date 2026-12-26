import { EntryId } from 'ontime-types';
import { IoEllipsisHorizontal } from 'react-icons/io5';

import IconButton from '../../../../common/components/buttons/IconButton';
import { useEntryMenu } from '../../rundown-context-menu/useEntryMenu';

export default function EntryMenuButton({ entryId }: { entryId: EntryId }) {
  const openMenu = useEntryMenu();

  return (
    <IconButton
      variant='subtle-white'
      size='small'
      aria-label='Entry menu'
      onClick={(event) => openMenu(event, entryId)}
    >
      <IoEllipsisHorizontal />
    </IconButton>
  );
}
