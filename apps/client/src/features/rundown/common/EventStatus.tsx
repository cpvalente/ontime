import { EntryId } from 'ontime-types';
import { getEventVariance } from 'ontime-utils';

import TimeSpan from '../../../common/components/time-span/TimeSpan';
import useReport from '../../../common/hooks-query/useReport';
import { useTimeUntilExpectedStart } from '../../../common/hooks/useTimeUntilExpectedStart';
import { formatDuration, formatTimeUntil, nearCountdown } from '../../../common/utils/time';

import style from './EventStatus.module.scss';

export interface EventStatusProps {
  id: EntryId;
  isPast: boolean;
  isActive: boolean;
}

/** How an event which is not loaded did, or how long until it starts */
export default function EventStatus({ id, isPast, isActive }: EventStatusProps) {
  if (!isActive || isPast) return <EventReport id={id} />;
  return <TimeUntil id={id} />;
}

function EventReport({ id }: { id: EntryId }) {
  const { data } = useReport();
  // compares with the schedule recorded when the event ran, so later edits do not change it
  const { status, delta } = getEventVariance(data[id]);

  if (status === 'not-run') return null;
  if (status === 'ontime') return <span title='Finished on time'>On time</span>;

  const variance = Math.abs(delta);
  return (
    <span className={style[status]} title={`Ran ${status} time by ${formatDuration(variance, false)}`}>
      <TimeSpan text={formatDuration(variance, variance >= nearCountdown)} template={`{time} ${status}`} />
    </span>
  );
}

function TimeUntil({ id }: { id: EntryId }) {
  const timeUntil = useTimeUntilExpectedStart(id);
  if (timeUntil === null) return null;
  if (timeUntil <= 0) return <span className={style.over}>Due</span>;
  return (
    <span title='Expected time until start'>
      <TimeSpan text={formatTimeUntil(timeUntil)} template='in {time}' />
    </span>
  );
}
