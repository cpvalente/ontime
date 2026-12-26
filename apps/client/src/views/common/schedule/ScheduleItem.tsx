import { OntimeEvent } from 'ontime-types';
import { getExpectedScheduleTimes } from 'ontime-utils';

import { useExpectedScheduleData } from '../../../common/hooks/useSocket';
import { ExtendedEntry } from '../../../common/utils/rundownMetadata';
import { cx } from '../../../common/utils/styleUtils';
import EventTimes from '../event-times/EventTimes';
import { useScheduleOptions } from './schedule.options';

import './Schedule.scss';

type ScheduleItemProps = Pick<
  ExtendedEntry<OntimeEvent>,
  | 'timeStart'
  | 'dayOffset'
  | 'delay'
  | 'totalGap'
  | 'overlapPush'
  | 'isLinkedToLoaded'
  | 'isLoaded'
  | 'countToEnd'
  | 'duration'
  | 'colour'
  | 'skip'
  | 'title'
  | 'cue'
>;

export default function ScheduleItem({
  timeStart,
  dayOffset,
  delay,
  totalGap,
  overlapPush,
  isLinkedToLoaded,
  isLoaded,
  countToEnd,
  colour,
  duration,
  skip,
  title,
  cue,
}: ScheduleItemProps) {
  const { showExpected } = useScheduleOptions();
  const state = useExpectedScheduleData();
  const times = getExpectedScheduleTimes(
    { timeStart, dayOffset, delay, totalGap, overlapPush, isLinkedToLoaded, isLoaded, countToEnd, duration },
    state,
  );

  return (
    <li className={cx(['entry', skip && 'entry--skip'])} data-testid={cue}>
      <div className='entry-times'>
        <span className='entry-colour' style={{ backgroundColor: colour }} />
        <EventTimes
          times={{ ...times, delay, countToEnd }}
          showExpected={showExpected}
          classNames={{
            replaced: 'entry-times--delayed',
            delay: 'entry-times--delay',
            over: 'entry-times--over',
            under: 'entry-times--under',
          }}
        />
      </div>
      <div className='entry-title'>{title}</div>
    </li>
  );
}
