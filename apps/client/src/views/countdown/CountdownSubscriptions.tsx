import { PropsWithChildren, useCallback, useMemo, useRef } from 'react';
import { IoPencil } from 'react-icons/io5';

import Button from '../../common/components/buttons/Button';
import FollowButton from '../../common/components/follow-button/FollowButton';
import { useLoadedRundown } from '../../common/hooks-query/useLoadedRundown';
import useReport from '../../common/hooks-query/useReport';
import { useFadeOutOnInactivity } from '../../common/hooks/useFadeOutOnInactivity';
import { useFollowLoaded } from '../../common/hooks/useFollowLoaded';
import { useExpectedScheduleData, useIsLive, useSelectedEventId } from '../../common/hooks/useSocket';
import { getEventStatus } from '../../common/utils/eventStatus';
import { cx } from '../../common/utils/styleUtils';
import { useTranslation } from '../../translation/TranslationProvider';
import EventTimes from '../common/event-times/EventTimes';
import { getGroupColours } from '../common/group-colours/groupColours';
import SuperscriptTime from '../common/superscript-time/SuperscriptTime';
import TranslatedTimeSpan from '../common/time-span/TranslatedTimeSpan';
import { getMainText, getPropertyValue } from '../common/viewUtils';
import { useCountdownOptions } from './countdown.options';
import {
  CountdownEvent,
  CountdownTarget,
  extendEventData,
  groupSubscriptionTargets,
  useSubscriptionDisplayData,
} from './countdown.utils';

import './Countdown.scss';

interface CountdownSubscriptionsProps {
  subscribedEvents: CountdownTarget[];
  goToEditMode: () => void;
}

export default function CountdownSubscriptions({ subscribedEvents, goToEditMode }: CountdownSubscriptionsProps) {
  const { getLocalizedString } = useTranslation();
  const { mainSource, secondarySource, showExpected, canChoose } = useCountdownOptions();
  const isShowLive = useIsLive();
  const selectedEventId = useSelectedEventId();
  const showFab = useFadeOutOnInactivity(true);

  const { data: rundown } = useLoadedRundown();
  const { data: reportData } = useReport();
  const { offset, currentDay, scheduleShift } = useExpectedScheduleData();

  const stickyHeaderRef = useRef<HTMLDivElement | null>(null);

  const sections = useMemo(() => groupSubscriptionTargets(subscribedEvents), [subscribedEvents]);

  // Responsive sizing and wrapped titles make the sticky header height variable, so measure it at scroll time.
  const getStickyOffset = useCallback(() => {
    const header = stickyHeaderRef.current;
    // Preserve the gap between the header and running event.
    return header ? header.offsetHeight + 2 : 0;
  }, []);

  const { scrollRef, selectedRef, isPaused, handleUserScroll, follow } = useFollowLoaded({
    selectedEventId,
    getTopOffset: getStickyOffset,
  });

  return (
    <div className='list-container' onWheel={handleUserScroll} onTouchMove={handleUserScroll} ref={scrollRef}>
      {sections.map((section) => {
        const rows = section.group ? [section.group, ...section.events] : section.events;
        // the loaded event anchors the scroll, the group header stays pinned above it
        const anchorId = section.events.find((event) => !event.skip && event.id === selectedEventId)?.id ?? null;

        return (
          <div
            key={section.group?.id ?? rows[0].id}
            className={cx(['sub-section', section.group && 'sub-section--group'])}
            style={section.group ? getGroupColours(section.group.colour) : undefined}
          >
            {rows.map((event) => {
              // while a group is live, surface the running event's title as the secondary line
              const liveTitle = event.isGroup && event.liveEntry && !anchorId ? event.liveEntry.title : undefined;
              const secondaryData = liveTitle ?? getPropertyValue(event, secondarySource, rundown.entries);
              const isGroupedEvent = !event.isGroup && section.group !== null;
              const activeEntryId = event.isGroup ? (event.liveEntry?.id ?? event.targetId) : event.id;
              // a subscribed group is live when any of its children is the selected/running event
              const isLoaded = !event.skip && activeEntryId === selectedEventId;
              const status = getEventStatus({ isPast: event.isPast, isLoaded, isLive: isShowLive });
              // only one row is filled, the group says it is live but leaves the fill to its event
              const isLoadedInRow = event.isGroup === true && anchorId !== null;
              // only ever hand the ref to a single row, sharing it would null it out on the next commit
              const isAnchor = isLoaded && !isLoadedInRow;
              const rowRef = isAnchor ? selectedRef : isLoadedInRow ? stickyHeaderRef : undefined;
              const countdownEvent = extendEventData(event, currentDay, scheduleShift, offset, reportData, isShowLive);
              const displayTitle = getMainText(event, mainSource);

              return (
                <div
                  key={event.id}
                  ref={rowRef}
                  className={cx([
                    'sub',
                    event.skip && 'sub--skipped',
                    status === 'live' && !isLoadedInRow && 'sub--live',
                    status === 'loaded' && 'sub--armed',
                    status === 'done' && 'sub--done',
                    event.isGroup && 'sub--group',
                    isGroupedEvent && 'sub--in-group',
                  ])}
                  data-testid={event.cue}
                >
                  <div className='sub__binder' style={{ '--user-color': event.colour }} />
                  {!event.skip && (
                    <ScheduleTime event={countdownEvent} showExpected={showExpected}>
                      {!event.isGroup && !isGroupedEvent && event.parent && (
                        <GroupName
                          title={getPropertyValue(event, 'parent', rundown.entries)}
                          colour={event.groupColour}
                        />
                      )}
                    </ScheduleTime>
                  )}
                  <SubscriptionStatus event={countdownEvent} hideTimer={isLoadedInRow} />
                  <div className={cx(['sub__title', !displayTitle && 'subdued'])}>{displayTitle}</div>
                  {secondaryData && <div className='sub__secondary'>{secondaryData}</div>}
                </div>
              );
            })}
          </div>
        );
      })}
      {canChoose && (
        <div className={cx(['fab-container', !showFab && 'fab-container--hidden'])}>
          <Button variant='primary' size='large' onClick={goToEditMode}>
            <IoPencil /> {getLocalizedString('countdown.edit')}
          </Button>
        </div>
      )}
      <FollowButton isVisible={isPaused} onClickHandler={follow} />
    </div>
  );
}

interface GroupNameProps {
  title?: string;
  colour?: string;
}

/** An event which is not under its group says which one it belongs to */
function GroupName({ title, colour }: GroupNameProps) {
  if (!title) return null;
  return (
    <span className='sub__group' style={getGroupColours(colour ?? '')}>
      {title}
    </span>
  );
}

type ScheduleTimeProps = {
  event: CountdownEvent;
  showExpected: boolean;
};
export function ScheduleTime({ event, showExpected, children }: PropsWithChildren<ScheduleTimeProps>) {
  const isLive = useIsLive() && event.isLoaded;

  return (
    <div className='sub__schedule'>
      {children}
      <EventTimes
        times={event}
        showExpected={showExpected}
        hidePlanned={isLive}
        classNames={{
          planned: 'sub__schedule--planned',
          delay: 'sub__schedule--delayed',
          over: 'sub__schedule--over',
          under: 'sub__schedule--under',
        }}
      />
    </div>
  );
}

interface SubscriptionStatusProps {
  event: CountdownEvent;
  hideTimer: boolean;
}

function SubscriptionStatus({ event, hideTimer }: SubscriptionStatusProps) {
  const { status, statusDisplay, timeDisplay, timeLabel } = useSubscriptionDisplayData(event);

  if (status === 'skipped' || hideTimer) {
    return <div className='sub__status'>{statusDisplay}</div>;
  }

  return (
    <>
      <div className='sub__status'>{statusDisplay}</div>
      {status === 'done' ? (
        <SuperscriptTime className='sub__timer' time={timeDisplay} />
      ) : (
        <div className='sub__timer'>
          <TranslatedTimeSpan text={timeDisplay} label={timeLabel} />
        </div>
      )}
    </>
  );
}
