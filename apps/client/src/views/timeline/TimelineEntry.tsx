import { OntimeEvent } from 'ontime-types';
import { CSSProperties } from 'react';

import { EventStatus } from '../../common/utils/eventStatus';
import { ExtendedEntry } from '../../common/utils/rundownMetadata';
import { cx } from '../../common/utils/styleUtils';
import { formatScheduleTime } from '../../common/utils/time';
import { useTranslation } from '../../translation/TranslationProvider';
import EventTimes from '../common/event-times/EventTimes';
import { getPlannedTimes } from '../common/event-times/eventTimes.utils';
import TimeUntil from '../common/time-until/TimeUntil';
import { BlockSize, CSSPosition, Lane, laneToStyle } from './timeline.utils';

import style from './Timeline.module.scss';

const timeClassNames = { replaced: style.replaced, delay: style.delay, over: '', under: '' };

interface TimelineEntryProps {
  event: ExtendedEntry<OntimeEvent>;
  title: string;
  status: EventStatus;
  blockSize: BlockSize;
  position: CSSPosition;
  lane: Lane;
  hideTimeUntil: boolean;
}

export function TimelineEntry({ event, title, status, blockSize, position, lane, hideTimeUntil }: TimelineEntryProps) {
  const { size, hasTimes } = blockSize;
  const isStatusShown = status !== 'done' && !(status === 'future' && hideTimeUntil);

  return (
    <div
      className={cx([style.block, style[size]])}
      style={
        {
          ...laneToStyle(lane),
          '--color': event.colour || undefined,
          left: `${position.left}px`,
          width: `max(${position.width}px - 2px, 1px)`,
        } as CSSProperties
      }
      title={`${formatScheduleTime(event.timeStart + event.delay)} ${title}`}
      data-status={status}
      data-testid={event.cue}
    >
      {size !== 'empty' && (
        <div className={style.content}>
          <div className={style.row}>
            {size !== 'sideways' && (hasTimes || !isStatusShown) && (
              <span className={style.times}>
                <EventTimes
                  times={getPlannedTimes(event)}
                  showExpected={false}
                  startOnly={size !== 'full'}
                  classNames={timeClassNames}
                />
              </span>
            )}
            {isStatusShown && <TimelineEntryStatus event={event} status={status} />}
          </div>
          <div className={style.title}>{title}</div>
        </div>
      )}
    </div>
  );
}

function TimelineEntryStatus({ event, status }: Pick<TimelineEntryProps, 'event' | 'status'>) {
  const { getLocalizedString } = useTranslation();

  if (status === 'future') {
    return <TimeUntil event={event} className={style.status} dueClassName={style.due} />;
  }
  return (
    <span className={style.status}>{getLocalizedString(status === 'live' ? 'timeline.live' : 'countdown.loaded')}</span>
  );
}
