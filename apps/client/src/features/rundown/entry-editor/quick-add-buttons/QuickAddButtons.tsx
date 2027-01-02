import { Toolbar } from '@base-ui/react/toolbar';
import { MaybeString, SupportedEntry } from 'ontime-types';
import { memo } from 'react';
import { IoAdd } from 'react-icons/io5';

import Button from '../../../../common/components/buttons/Button';
import { addableEntries } from '../../addableEntries';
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
      {addableEntries.map(({ type, label }) => {
        // groups do not nest
        if (type === SupportedEntry.Group && parentGroup !== null) return null;
        return (
          <Toolbar.Button key={type} render={<Button size='small' />} onClick={() => add(type)}>
            <IoAdd />
            {label}
          </Toolbar.Button>
        );
      })}
    </Toolbar.Root>
  );
}
