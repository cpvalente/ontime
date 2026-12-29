import { IoPencil } from 'react-icons/io5';

import Button from '../../common/components/buttons/Button';
import { useLoadedRundown } from '../../common/hooks-query/useLoadedRundown';
import useReport from '../../common/hooks-query/useReport';
import { useFadeOutOnInactivity } from '../../common/hooks/useFadeOutOnInactivity';
import { useExpectedScheduleData, useIsLive } from '../../common/hooks/useSocket';
import { cx } from '../../common/utils/styleUtils';
import { useTranslation } from '../../translation/TranslationProvider';
import SuperscriptTime from '../common/superscript-time/SuperscriptTime';
import TranslatedTimeSpan from '../common/time-span/TranslatedTimeSpan';
import { getMainText, getPropertyValue } from '../common/viewUtils';
import { useCountdownOptions } from './countdown.options';
import { CountdownEvent, CountdownTarget, extendEventData, useSubscriptionDisplayData } from './countdown.utils';
import { ScheduleTime } from './CountdownSubscriptions';

import './SingleEventCountdown.scss';

interface SingleEventCountdownProps {
  subscribedEvent: CountdownTarget;
  goToEditMode: () => void;
}

export default function SingleEventCountdown({ subscribedEvent, goToEditMode }: SingleEventCountdownProps) {
  const { getLocalizedString } = useTranslation();
  const { mainSource, secondarySource, showExpected, canChoose } = useCountdownOptions();
  const showFab = useFadeOutOnInactivity(true);
  const { data: rundown } = useLoadedRundown();
  const { data: reportData } = useReport();
  const isShowLive = useIsLive();
  const isLive = isShowLive && subscribedEvent.isLoaded && !subscribedEvent.skip;

  const { offset, currentDay, scheduleShift } = useExpectedScheduleData();
  const countdownEvent = extendEventData(subscribedEvent, currentDay, scheduleShift, offset, reportData, isShowLive);
  const titleTmp = getMainText(subscribedEvent, mainSource);
  const title = titleTmp?.length ? titleTmp : ' '; // insert utf-8 empty space to avoid the line collapsing;
  // while a group is live, surface the running event's title as the secondary line
  const liveTitle = subscribedEvent.isGroup && subscribedEvent.liveEntry ? subscribedEvent.liveEntry.title : undefined;
  const secondaryData = liveTitle ?? getPropertyValue(subscribedEvent, secondarySource, rundown.entries);

  return (
    <div className='single-container' data-testid='countdown-event'>
      <SubscriptionStatus event={countdownEvent} />
      <div
        className={cx([
          'event__title',
          subscribedEvent.skip && 'event__title--skipped',
          isLive && 'event__title--live',
        ])}
        style={{ borderColor: countdownEvent.colour }}
      >
        {!subscribedEvent.skip && <ScheduleTime event={countdownEvent} showExpected={showExpected} />}
        {title}
        {secondaryData && <div className='secondary'>{secondaryData}</div>}
      </div>
      {canChoose && (
        <div className={cx(['fab-container', !showFab && 'fab-container--hidden'])}>
          <Button variant='primary' size='large' onClick={goToEditMode}>
            <IoPencil /> {getLocalizedString('countdown.edit')}
          </Button>
        </div>
      )}
    </div>
  );
}

interface SubscriptionStatusProps {
  event: CountdownEvent;
}

function SubscriptionStatus({ event }: SubscriptionStatusProps) {
  const { status, statusDisplay, timeDisplay, timeLabel } = useSubscriptionDisplayData(event);

  if (status === 'skipped') {
    return <div className='event__status'>{statusDisplay}</div>;
  }

  return (
    <>
      <div className='event__status'>{statusDisplay}</div>
      {status === 'done' ? (
        <SuperscriptTime className='event__timer' time={timeDisplay} />
      ) : (
        <div className='event__timer'>
          <TranslatedTimeSpan text={timeDisplay} label={timeLabel} />
        </div>
      )}
    </>
  );
}
