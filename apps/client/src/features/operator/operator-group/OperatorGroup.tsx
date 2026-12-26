import { MaybeNumber } from 'ontime-types';
import { type Ref, memo } from 'react';

import { cx } from '../../../common/utils/styleUtils';
import { formatDuration, formatScheduleTime } from '../../../common/utils/time';

import style from './OperatorGroup.module.scss';

interface OperatorGroupProps {
  title: string;
  timeStart: MaybeNumber;
  timeEnd: MaybeNumber;
  duration: number;
  isDelayed: boolean;
  ref?: Ref<HTMLDivElement>;
}

export default memo(OperatorGroup);
function OperatorGroup({ title, timeStart, timeEnd, duration, isDelayed, ref }: OperatorGroupProps) {
  return (
    <div className={style.group} ref={ref}>
      <span className={style.title}>{title}</span>
      {timeStart !== null && timeEnd !== null && (
        <span className={style.times}>
          <span className={cx([isDelayed && style.delayed])}>
            {`${formatScheduleTime(timeStart)} → ${formatScheduleTime(timeEnd)}`}
          </span>
          {` · ${formatDuration(duration)}`}
        </span>
      )}
    </div>
  );
}
