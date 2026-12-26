import { MaybeNumber } from 'ontime-types';
import { type Ref, memo } from 'react';

import { formatDuration, formatScheduleTime } from '../../../common/utils/time';

import style from './OperatorGroup.module.scss';

interface OperatorGroupProps {
  title: string;
  timeStart: MaybeNumber;
  timeEnd: MaybeNumber;
  duration: number;
  ref?: Ref<HTMLDivElement>;
}

export default memo(OperatorGroup);
function OperatorGroup({ title, timeStart, timeEnd, duration, ref }: OperatorGroupProps) {
  return (
    <div className={style.group} ref={ref}>
      <span className={style.title}>{title}</span>
      {timeStart !== null && timeEnd !== null && (
        <span className={style.times}>
          {`${formatScheduleTime(timeStart)} → ${formatScheduleTime(timeEnd)} · ${formatDuration(duration)}`}
        </span>
      )}
    </div>
  );
}
