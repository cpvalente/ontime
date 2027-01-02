import { IoChevronDown, IoChevronUp } from 'react-icons/io5';

import { millisToDelayString } from '../../utils/dateConfig';
import Tooltip from '../tooltip/Tooltip';

import style from './DelayIndicator.module.scss';

interface DelayIndicatorProps {
  delayValue?: number;
}

export default function DelayIndicator({ delayValue }: DelayIndicatorProps) {
  if (typeof delayValue !== 'number' || delayValue === 0) {
    return null;
  }

  return (
    <Tooltip text={millisToDelayString(delayValue)} render={<span />} className={style.delaySymbol}>
      {delayValue < 0 ? <IoChevronDown /> : <IoChevronUp />}
    </Tooltip>
  );
}
