import { PropsWithChildren } from 'react';

import { cx } from '../../../common/utils/styleUtils';

import style from './TimeInputGroup.module.scss';

interface TimeInputGroupProps {
  hasDelay?: boolean;
  /** draws one field around the input and its button, which fills the space given */
  filled?: boolean;
}

export default function TimeInputGroup({ hasDelay, filled, children }: PropsWithChildren<TimeInputGroupProps>) {
  return <div className={cx([style.inputGroup, filled && style.filled, hasDelay && style.delayed])}>{children}</div>;
}
