import { PropsWithChildren } from 'react';

import Tooltip from '../../../../common/components/tooltip/Tooltip';
import { formatDelay } from '../../../../features/rundown/rundown-delay/delay.utils';

import style from './DelayedTime.module.scss';

interface DelayedTimeProps {
  delay: number;
}

/** The time after the delays before the event, shown under the planned time */
export default function DelayedTime({ delay, children }: PropsWithChildren<DelayedTimeProps>) {
  return (
    <Tooltip text={formatDelay(delay)} render={<span />} className={style.delayedTime}>
      {children}
    </Tooltip>
  );
}
