import { CustomField } from 'ontime-types';
import { KeyboardEvent, memo, useRef } from 'react';

import Select from '../../../../common/components/select/Select';
import { getOptionTint, makeOptionSelectItems } from '../../../../common/utils/customFieldOptions';
import { cx } from '../../../../common/utils/styleUtils';

import style from './OptionCell.module.scss';

interface OptionCellProps {
  field: Extract<CustomField, { type: 'option' }>;
  value: string;
  readOnly?: boolean;
  handleUpdate: (newValue: string) => void;
}

/**
 * Shows the value of an option field as a chip of the option colour, and picks a new one
 */
function OptionCell({ field, value, readOnly, handleUpdate }: OptionCellProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const tint = getOptionTint(field, value);

  const className = value ? cx([style.chip, !tint && style.plain]) : style.empty;

  if (readOnly) {
    return (
      <div className={className} style={tint}>
        <span className={style.label}>{value}</span>
      </div>
    );
  }

  // a closed select takes the first option which starts with a typed letter, here the menu must be open to change a value
  // the open menu is in a portal: its keys also come by, and are left alone
  const ignoreClosedTyping = (event: KeyboardEvent<HTMLDivElement>) => {
    const hasModifier = event.ctrlKey || event.metaKey || event.altKey;
    const isTyping = event.key.length === 1 && event.key !== ' ' && !hasModifier;
    if (isTyping && event.currentTarget.contains(event.target as Node)) event.stopPropagation();
  };

  return (
    <div ref={ref} onKeyDownCapture={ignoreClosedTyping}>
      <Select
        aria-label={`${field.label} editor`}
        options={makeOptionSelectItems(field, value)}
        value={value || null}
        onValueChange={(newValue) => {
          if (newValue !== null && newValue !== value) handleUpdate(newValue);
        }}
        // return to the cell, so the arrow keys keep moving between cells rather than reopening the menu
        // the select gives focus back to its trigger once closed, so we move on from there in the next frame
        onOpenChangeComplete={(open) => {
          if (open) return;
          requestAnimationFrame(() => {
            if (ref.current?.contains(document.activeElement)) ref.current.closest('td')?.focus();
          });
        }}
        placeholder='Select option'
        triggerClassName={className}
        triggerStyle={tint}
      />
    </div>
  );
}

export default memo(OptionCell);
