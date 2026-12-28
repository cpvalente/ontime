import { PropsWithChildren } from 'react';

import Tooltip from '../../../../common/components/tooltip/Tooltip';
import { millisToDelayString } from '../../../../common/utils/dateConfig';

import style from './DelayedTime.module.scss';

interface DelayedTimeProps {
  delay: number;
}

/** The time after the delays before the event, shown under the planned time */
export default function DelayedTime({ delay, children }: PropsWithChildren<DelayedTimeProps>) {
  return (
    <Tooltip text={millisToDelayString(delay)} render={<span />} className={style.delayedTime} data-ahead={delay < 0}>
      {children}
    </Tooltip>
  );
}
