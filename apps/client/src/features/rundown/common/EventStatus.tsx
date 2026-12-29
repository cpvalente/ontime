import { OntimeEvent } from 'ontime-types';
import { getEventVariance } from 'ontime-utils';

import TimeSpan from '../../../common/components/time-span/TimeSpan';
import useReport from '../../../common/hooks-query/useReport';
import { ExtendedEntry } from '../../../common/utils/rundownMetadata';
import { formatDuration, formatTimeUntil, nearCountdown, useTimeUntilExpectedStart } from '../../../common/utils/time';

import style from './EventStatus.module.scss';

export type EventStatusProps = Pick<
  ExtendedEntry<OntimeEvent>,
  'id' | 'timeStart' | 'delay' | 'dayOffset' | 'isPast' | 'totalGap' | 'overlapPush' | 'isLinkedToLoaded'
> & {
  isActive: boolean;
};

/** How an event which is not loaded did, or how long until it starts */
export default function EventStatus({ isActive, ...event }: EventStatusProps) {
  if (!isActive || event.isPast) return <EventReport id={event.id} />;
  return <TimeUntil {...event} />;
}

function EventReport({ id }: { id: string }) {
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

function TimeUntil({
  timeStart,
  delay,
  dayOffset,
  totalGap,
  overlapPush,
  isLinkedToLoaded,
}: Omit<EventStatusProps, 'isActive'>) {
  const timeUntil = useTimeUntilExpectedStart(
    { timeStart, delay, dayOffset },
    { totalGap, overlapPush, isLinkedToLoaded },
  );

  if (timeUntil <= 0) return <span className={style.over}>Due</span>;
  return (
    <span title='Expected time until start'>
      <TimeSpan text={formatTimeUntil(timeUntil)} template='in {time}' />
    </span>
  );
}
