import { SupportedEntry } from 'ontime-types';
import { IoAdd } from 'react-icons/io5';

import Button from '../../../common/components/buttons/Button';
import { cx } from '../../../common/utils/styleUtils';
import { useAddEntry } from '../rundown-context-menu/useAddEntry';

import style from './RundownEmpty.module.scss';

interface RundownEmptyProps {
  isEditMode: boolean;
  isDropTarget: boolean;
}

export default function RundownEmpty({ isEditMode, isDropTarget }: RundownEmptyProps) {
  const addEntry = useAddEntry();

  return (
    <div className={cx([style.empty, isDropTarget && style.dropTarget])}>
      <div className={style.title}>This rundown is empty</div>
      <div className={style.guidance}>
        {isEditMode
          ? 'Add your first event. Groups collect events into sections.'
          : 'Go to Edit to add your first event.'}
      </div>
      {isEditMode && (
        <div className={style.actions}>
          <Button variant='primary' size='large' onClick={() => addEntry(SupportedEntry.Event)}>
            <IoAdd />
            Create event
          </Button>
          <Button size='large' onClick={() => addEntry(SupportedEntry.Group)}>
            <IoAdd />
            Create group
          </Button>
        </div>
      )}
    </div>
  );
}
