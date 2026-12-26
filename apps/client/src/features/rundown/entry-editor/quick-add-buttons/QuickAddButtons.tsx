import { Toolbar } from '@base-ui/react/toolbar';
import { MaybeString, SupportedEntry } from 'ontime-types';
import { memo } from 'react';
import { IoAdd } from 'react-icons/io5';

import Button from '../../../../common/components/buttons/Button';
import { useAddEntry } from '../../rundown-context-menu/useAddEntry';

import style from './QuickAddButtons.module.scss';

interface QuickAddButtonsProps {
  previousEventId: MaybeString;
  parentGroup: MaybeString;
}

export default memo(QuickAddButtons);
function QuickAddButtons({ previousEventId, parentGroup }: QuickAddButtonsProps) {
  const addEntry = useAddEntry();
  const options = previousEventId ? { after: previousEventId } : undefined;
  const add = (type: SupportedEntry) => addEntry(type, options, parentGroup);

  return (
    <Toolbar.Root className={style.quickAdd} data-testid='quick-add-buttons'>
      <Toolbar.Button render={<Button size='small' />} onClick={() => add(SupportedEntry.Event)}>
        <IoAdd />
        Event
      </Toolbar.Button>

      {parentGroup === null && (
        <Toolbar.Button render={<Button size='small' />} onClick={() => add(SupportedEntry.Group)}>
          <IoAdd />
          Group
        </Toolbar.Button>
      )}

      <Toolbar.Button render={<Button size='small' />} onClick={() => add(SupportedEntry.Milestone)}>
        <IoAdd />
        Milestone
      </Toolbar.Button>

      <Toolbar.Button render={<Button size='small' />} onClick={() => add(SupportedEntry.Delay)}>
        <IoAdd />
        Delay
      </Toolbar.Button>
    </Toolbar.Root>
  );
}
