import { OntimeEvent } from 'ontime-types';

import { ExtendedEntry } from '../../../common/utils/rundownMetadata';
import { cx } from '../../../common/utils/styleUtils';
import EventTimes from '../event-times/EventTimes';
import { getPlannedTimes } from '../event-times/eventTimes.utils';
import ExpectedEventTimes from '../event-times/ExpectedEventTimes';
import { useScheduleOptions } from './schedule.options';

import './Schedule.scss';

type ScheduleItemProps = Pick<
  ExtendedEntry<OntimeEvent>,
  | 'timeStart'
  | 'timeEnd'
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

const timeClassNames = {
  planned: 'entry-times--planned',
  delay: 'entry-times--delay',
  over: 'entry-times--over',
  under: 'entry-times--under',
};

export default function ScheduleItem({ colour, skip, title, cue, ...event }: ScheduleItemProps) {
  const { showExpected } = useScheduleOptions();

  return (
    <li className={cx(['entry', skip && 'entry--skip'])} data-testid={cue}>
      <div className='entry-times'>
        <span className='entry-colour' style={{ backgroundColor: colour }} />
        {showExpected && !skip ? (
          <ExpectedEventTimes event={event} status='future' classNames={timeClassNames} />
        ) : (
          <EventTimes times={getPlannedTimes(event)} classNames={timeClassNames} />
        )}
      </div>
      <div className='entry-title'>{title}</div>
    </li>
  );
}
