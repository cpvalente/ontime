import { EntryId, MaybeString, SupportedEntry } from 'ontime-types';
import { memo } from 'react';
import { IoAdd } from 'react-icons/io5';

import { DropdownMenu } from '../../../../common/components/dropdown-menu/DropdownMenu';
import { deviceAlt } from '../../../../common/utils/deviceUtils';
import { cx } from '../../../../common/utils/styleUtils';
import { addableEntries } from '../../addableEntries';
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
          ...addableEntries.map(({ type, label, shortcutKey }) => ({
            type: 'item' as const,
            label,
            // groups do not nest
            description: parentGroup && type === SupportedEntry.Group ? 'Beside this group' : undefined,
            shortcut: shortcut(shortcutKey),
            onClick: () => add(type),
          })),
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
