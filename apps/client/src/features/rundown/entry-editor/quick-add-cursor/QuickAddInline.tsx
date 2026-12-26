import { EntryId, MaybeString, SupportedEntry } from 'ontime-types';
import { memo } from 'react';
import { IoAdd } from 'react-icons/io5';

import { DropdownMenu } from '../../../../common/components/dropdown-menu/DropdownMenu';
import { deviceAlt } from '../../../../common/utils/deviceUtils';
import { cx } from '../../../../common/utils/styleUtils';
import { useAddEntry } from '../../rundown-context-menu/useAddEntry';

import style from './QuickAddInline.module.scss';

interface QuickAddInlineProps {
  referenceEntryId: EntryId;
  parentGroup: MaybeString;
  placement: 'before' | 'after';
}

/** A small button on the edge of the selected entry, which adds an entry next to it */
export default memo(QuickAddInline);
function QuickAddInline({ referenceEntryId, parentGroup, placement }: QuickAddInlineProps) {
  const addEntry = useAddEntry();
  const label = placement === 'before' ? 'Insert above' : 'Insert below';
  const shortcut = (key: string) => `${deviceAlt} + ${placement === 'before' ? 'Shift + ' : ''}${key}`;
  const add = (type: SupportedEntry) => addEntry(type, { [placement]: referenceEntryId }, parentGroup);

  return (
    // the menu renders in a portal, react still bubbles its clicks to the row
    <div
      className={cx([style.quickAdd, style[placement]])}
      onClick={(event) => event.stopPropagation()}
      data-testid='quick-add-inline'
    >
      <DropdownMenu
        items={[
          { type: 'header', label: parentGroup ? `${label}, in the group` : label },
          { type: 'item', label: 'Event', shortcut: shortcut('E'), onClick: () => add(SupportedEntry.Event) },
          {
            type: 'item',
            label: 'Group',
            description: parentGroup ? 'Groups cannot be nested' : undefined,
            shortcut: parentGroup ? undefined : shortcut('G'),
            onClick: () => add(SupportedEntry.Group),
            disabled: parentGroup !== null,
          },
          { type: 'item', label: 'Milestone', shortcut: shortcut('M'), onClick: () => add(SupportedEntry.Milestone) },
          { type: 'item', label: 'Delay', shortcut: shortcut('D'), onClick: () => add(SupportedEntry.Delay) },
        ]}
        className={style.button}
        aria-label={label}
        title={label}
      >
        <IoAdd />
      </DropdownMenu>
    </div>
  );
}
