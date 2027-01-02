import { MaybeNumber } from 'ontime-types';
import { type Ref, memo } from 'react';

import { useProvidedSchedule } from '../../../common/context/ExpectedScheduleContext';
import { useIsLive } from '../../../common/hooks/useSocket';
import { getEventStatus } from '../../../common/utils/eventStatus';
import { formatDuration, formatScheduleTime } from '../../../common/utils/time';
import EventTimes from '../../../views/common/event-times/EventTimes';
import { ScheduledEvent, getExpectedTimes } from '../../../views/common/event-times/eventTimes.utils';
import TranslatedTimeSpan from '../../../views/common/time-span/TranslatedTimeSpan';

import style from './OperatorGroup.module.scss';

type GroupEdge = ScheduledEvent & { isPast: boolean; isLoaded: boolean };

interface OperatorGroupProps {
  title: string;
  first: GroupEdge | null;
  last: GroupEdge | null;
  timeStart: MaybeNumber;
  timeEnd: MaybeNumber;
  duration: number;
  ref?: Ref<HTMLDivElement>;
}

export default memo(OperatorGroup);
function OperatorGroup({ title, first, last, timeStart, timeEnd, duration, ref }: OperatorGroupProps) {
  return (
    <div className={style.group} ref={ref}>
      <span className={style.title}>{title}</span>
      {timeStart !== null && timeEnd !== null && (
        <span className={style.times}>
          {first && last ? (
            <GroupTimes first={first} last={last} />
          ) : (
            `${formatScheduleTime(timeStart)} → ${formatScheduleTime(timeEnd)}`
          )}
          {' · '}
          <TranslatedTimeSpan text={formatDuration(duration)} />
        </span>
      )}
    </div>
  );
}

const timeClassNames = { delay: style.delayed, over: style.delayed, under: style.ahead };

/** Isolated because it renders with the offset */
function GroupTimes({ first, last }: { first: GroupEdge; last: GroupEdge }) {
  const isLive = useIsLive();
  const schedule = useProvidedSchedule();
  const { plannedEnd, expectedEnd, endDelay } = getExpectedTimes(last, schedule, getEventStatus({ ...last, isLive }));
  const start = getExpectedTimes(first, schedule, getEventStatus({ ...first, isLive }));

  return (
    <EventTimes
      times={{ ...start, plannedEnd, expectedEnd, endDelay }}
      showExpected
      hidePlanned
      classNames={timeClassNames}
    />
  );
}
