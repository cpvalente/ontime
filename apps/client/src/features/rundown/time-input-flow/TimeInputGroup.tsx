import { PropsWithChildren } from 'react';

import { cx } from '../../../common/utils/styleUtils';

import style from './TimeInputGroup.module.scss';

interface TimeInputGroupProps {
  hasDelay?: boolean;
}

/** Draws one field around the input and its button, which fills the space given */
export default function TimeInputGroup({ hasDelay, children }: PropsWithChildren<TimeInputGroupProps>) {
  return <div className={cx([style.inputGroup, hasDelay && style.delayed])}>{children}</div>;
}
