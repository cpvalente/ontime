import { OntimeEvent } from 'ontime-types';
import { CSSProperties } from 'react';

import { ExtendedEntry } from '../../common/utils/rundownMetadata';
import { cx } from '../../common/utils/styleUtils';
import { formatScheduleTime } from '../../common/utils/time';
import { useTranslation } from '../../translation/TranslationProvider';
import EventTimes from '../common/event-times/EventTimes';
import TimeUntil from '../common/time-until/TimeUntil';
import { CSSPosition, Lane, getBlockSize, getPlannedTimes, laneToStyle } from './timeline.utils';

import style from './Timeline.module.scss';

export type ProgressStatus = 'done' | 'loaded' | 'live' | 'future';

const timeClassNames = { replaced: style.replaced, delay: style.delay, over: '', under: '' };

interface TimelineEntryProps {
  event: ExtendedEntry<OntimeEvent>;
  title: string;
  status: ProgressStatus;
  position: CSSPosition;
  lane: Lane;
  isSmall: boolean;
  hideTimeUntil: boolean;
}

export function TimelineEntry({ event, title, status, position, lane, isSmall, hideTimeUntil }: TimelineEntryProps) {
  const formattedStart = formatScheduleTime(event.timeStart);
  const { size, hasTimes } = getBlockSize(position.width, title, {
    isSmall,
    isLongTime: formattedStart.length > 5,
    isDelayed: event.delay !== 0,
  });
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
      title={`${formattedStart} ${title}`}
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
