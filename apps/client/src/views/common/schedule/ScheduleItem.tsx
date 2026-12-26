import { OntimeEvent } from 'ontime-types';
import { getExpectedScheduleTimes } from 'ontime-utils';

import { useExpectedScheduleData } from '../../../common/hooks/useSocket';
import { ExtendedEntry } from '../../../common/utils/rundownMetadata';
import { cx } from '../../../common/utils/styleUtils';
import EventTimes from '../event-times/EventTimes';
import { getPlannedTimes } from '../event-times/eventTimes.utils';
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
  replaced: 'entry-times--delayed',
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
        {showExpected ? (
          <ExpectedTimes event={event} />
        ) : (
          <EventTimes times={getPlannedTimes(event)} classNames={timeClassNames} />
        )}
      </div>
      <div className='entry-title'>{title}</div>
    </li>
  );
}

/** Isolated because it renders with the offset, which moves every second in overtime and while paused */
function ExpectedTimes({ event }: { event: Omit<ScheduleItemProps, 'colour' | 'skip' | 'title' | 'cue'> }) {
  const state = useExpectedScheduleData();
  const times = { ...getExpectedScheduleTimes(event, state), delay: event.delay, countToEnd: event.countToEnd };

  return <EventTimes times={times} showExpected classNames={timeClassNames} />;
}
