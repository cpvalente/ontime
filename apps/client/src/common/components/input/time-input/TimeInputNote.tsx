import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip';
import { RefObject } from 'react';

import { cx } from '../../../utils/styleUtils';

import style from './TimeInput.module.scss';

interface TimeInputNoteProps {
  id: string;
  anchor: RefObject<HTMLElement | null>;
  text: string;
  isError: boolean;
}

/** One line under a field, over what is below it so that nothing moves */
export default function TimeInputNote({ id, anchor, text, isError }: TimeInputNoteProps) {
  return (
    <BaseTooltip.Root open>
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner anchor={anchor} side='bottom' align='start' sideOffset={6} className={style.positioner}>
          <BaseTooltip.Popup id={id} role='status' className={cx([style.note, isError && style.error])}>
            {text}
          </BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  );
}
