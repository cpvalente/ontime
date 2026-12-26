import { OntimeEvent } from 'ontime-types';
import { CSSProperties, ReactNode } from 'react';

import { cx } from '../../../common/utils/styleUtils';
import EventTimes from '../../common/event-times/EventTimes';
import { getPlannedTimes } from '../../common/event-times/eventTimes.utils';

const timeClassNames = {
  replaced: 'section__times--replaced',
  delay: 'section__times--delay',
  over: '',
  under: '',
};

interface TimelineSectionProps {
  category: 'now' | 'next' | 'followedBy';
  event: OntimeEvent | null;
  isLive?: boolean;
  label: string;
  title: string;
  secondary?: string;
  /** the time left, or the time until the event */
  children: ReactNode;
}

export default function TimelineSection({
  category,
  event,
  isLive,
  label,
  title,
  secondary,
  children,
}: TimelineSectionProps) {
  return (
    <div
      className={cx([
        'section',
        category === 'now' && 'section--now',
        event ? 'section--coloured' : 'section--subdue',
        isLive && 'section--live',
      ])}
      style={{ '--user-color': event?.colour || 'transparent' } as CSSProperties}
      data-testid={category}
    >
      <div className='section__times'>
        {event && <EventTimes times={getPlannedTimes(event)} showExpected={false} classNames={timeClassNames} />}
      </div>
      <div className='section__label'>{label}</div>
      <div className='section__title'>{title}</div>
      <div className='section__until'>{children}</div>
      {secondary && <div className='section__secondary'>{secondary}</div>}
    </div>
  );
}
