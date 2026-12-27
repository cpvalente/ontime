import { OntimeEvent } from 'ontime-types';
import { MILLIS_PER_MINUTE, MILLIS_PER_SECOND, getEventVariance, millisToString } from 'ontime-utils';

import useReport from '../../../common/hooks-query/useReport';
import { getOffsetText } from '../../../common/utils/offset';
import { ExtendedEntry } from '../../../common/utils/rundownMetadata';
import { formatDuration, useTimeUntilExpectedStart } from '../../../common/utils/time';

import style from './EventStatus.module.scss';

export type EventStatusProps = Pick<
  ExtendedEntry<OntimeEvent>,
  'id' | 'timeStart' | 'delay' | 'dayOffset' | 'isPast' | 'totalGap' | 'overlapPush' | 'isLinkedToLoaded'
> & {
  /** whether a show is running */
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
  if (status === 'ontime') return <span title='Finished on time'>0:00</span>;

  return (
    <span className={style[status]} title={`Ran ${status} time by ${millisToString(Math.abs(delta))}`}>
      {getOffsetText(delta)}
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

  if (timeUntil < MILLIS_PER_SECOND) return <span className={style.over}>Due</span>;
  return <span title='Expected time until start'>{formatDuration(timeUntil, timeUntil > 2 * MILLIS_PER_MINUTE)}</span>;
}
