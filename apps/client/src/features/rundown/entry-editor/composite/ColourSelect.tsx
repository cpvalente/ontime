import { Popover } from '@base-ui/react/popover';
import { LuChevronsUpDown } from 'react-icons/lu';

import * as Editor from '../../../../common/components/editor-utils/EditorUtils';
import SwatchSelect from '../../../../common/components/input/colour-input/SwatchSelect';
import PopoverContents from '../../../../common/components/popover/Popover';
import { getColourName } from '../entryEditor.utils';

import style from '../EntryEditor.module.scss';

interface ColourSelectProps {
  /** undefined when the edited entries differ */
  value: string | undefined;
  handleChange: (field: 'colour', value: string) => void;
}

/** The swatches in a popover, behind the chosen colour */
export default function ColourSelect({ value, handleChange }: ColourSelectProps) {
  return (
    <div>
      <Editor.Label htmlFor='colour'>Colour</Editor.Label>
      <Popover.Root>
        <Popover.Trigger id='colour' className={style.colourTrigger}>
          {value !== undefined && <span className={style.colourSquare} style={{ backgroundColor: value }} />}
          <span className={style.colourName}>{getColourName(value)}</span>
          <LuChevronsUpDown />
        </Popover.Trigger>
        <PopoverContents className={style.swatches} align='start'>
          <SwatchSelect name='colour' value={value} handleChange={handleChange} />
        </PopoverContents>
      </Popover.Root>
    </div>
  );
}
