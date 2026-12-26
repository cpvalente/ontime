import { useViewportSize } from '@mantine/hooks';
import { OntimeEntry, isOntimeEvent, isPlayableEvent } from 'ontime-types';
import { memo, useEffect, useMemo } from 'react';

import FollowButton from '../../common/components/follow-button/FollowButton';
import { useIsLive } from '../../common/hooks/useSocket';
import { ExtendedEntry } from '../../common/utils/rundownMetadata';
import { cx } from '../../common/utils/styleUtils';
import { getMainText } from '../common/viewUtils';
import { useTimelineOptions } from './timeline.options';
import {
  calculateTimelineLayout,
  getFollowSpace,
  getGroupBands,
  getLanes,
  getSchedule,
  getTimelineEvents,
} from './timeline.utils';
import { ProgressStatus, TimelineEntry } from './TimelineEntry';
import TimelineGroup from './TimelineGroup';
import TimelineProgress from './TimelineProgress';
import { useFollowPosition } from './useFollowPosition';

import style from './Timeline.module.scss';

/** Below this, in either direction, the texts have to be small */
const smallScreen = 500;

interface TimelineProps {
  rundown: ExtendedEntry<OntimeEntry>[];
  selectedEventId: string | null;
}

export default memo(Timeline);
function Timeline({ rundown, selectedEventId }: TimelineProps) {
  const { width: screenWidth, height: screenHeight } = useViewportSize();
  const isSmall = Math.min(screenWidth, screenHeight) < smallScreen;
  const { mainSource, hidePast, fixedSize, hideTimeUntil } = useTimelineOptions();
  const isLive = useIsLive();

  const { timelineEvents, positions, totalWidth, lanes, groupBands } = useMemo(() => {
    const timelineEvents = getTimelineEvents(rundown);
    const { start, end } = getSchedule(timelineEvents);
    const layout = calculateTimelineLayout(timelineEvents, start, end, screenWidth, !fixedSize, isSmall ? 40 : 48);
    return {
      timelineEvents,
      lanes: getLanes(timelineEvents),
      groupBands: getGroupBands(timelineEvents, layout.positions),
      ...layout,
    };
  }, [rundown, screenWidth, fixedSize, isSmall]);

  const { scrollRef, isPaused, followPosition, follow, pause, handleUserScroll } = useFollowPosition({
    isEnabled: !fixedSize,
    leadingSpace: getFollowSpace(screenWidth, hidePast, isSmall),
  });

  // Pre-calculate event statuses, from the full rundown since the live event may not be drawn
  let currentStatus: ProgressStatus = selectedEventId ? 'done' : 'future';
  const statusMap: Record<string, ProgressStatus> = {};
  // events before the loaded one are over, also while it waits to start
  rundown.forEach((event) => {
    if (isOntimeEvent(event) && isPlayableEvent(event)) {
      if (currentStatus === 'live' || currentStatus === 'loaded') {
        currentStatus = 'future';
      }
      if (event.id === selectedEventId) {
        currentStatus = isLive ? 'live' : 'loaded';
      }
      statusMap[event.id] = currentStatus;
    }
  });

  // the live event, or its closest neighbour if the live event is not drawn
  const neighbourIndex = timelineEvents.findIndex(({ event }) => statusMap[event.id] !== 'done');
  const followedIndex = neighbourIndex === -1 ? timelineEvents.length - 1 : neighbourIndex;
  const followedLeft = positions[followedIndex]?.left ?? 0;
  const followedEvent = timelineEvents[followedIndex]?.event;
  const isProgressShown = followedEvent !== undefined && statusMap[followedEvent.id] === 'live';

  // without progress to follow, we stay at the start of the event
  useEffect(() => {
    if (!isProgressShown) {
      followPosition(followedLeft);
    }
  }, [isProgressShown, followedLeft, followPosition]);

  return (
    <div
      ref={scrollRef}
      className={cx([style.timelineContainer, !fixedSize && style.scroll])}
      onWheel={handleUserScroll}
      onTouchMove={handleUserScroll}
      onMouseDown={(event) => {
        // the timeline covers its container, so this can only be the scrollbar
        if (event.target === event.currentTarget) pause();
      }}
    >
      <div
        className={cx([style.timeline, isSmall && style.small, groupBands.length > 0 && style.hasGroups])}
        style={{ width: totalWidth }}
      >
        {groupBands.map((band) => (
          <TimelineGroup key={`${band.id}-${band.left}`} {...band} />
        ))}
        {timelineEvents.map(({ event }, index) => (
          <TimelineEntry
            key={event.id}
            event={event}
            title={getMainText(event, mainSource) ?? ''}
            status={statusMap[event.id]}
            position={positions[index]}
            lane={lanes[index]}
            isSmall={isSmall}
            hideTimeUntil={hideTimeUntil}
          />
        ))}
        {isProgressShown && (
          <TimelineProgress
            eventId={followedEvent.id}
            position={positions[followedIndex]}
            lane={lanes[followedIndex]}
            totalWidth={totalWidth}
            isSmall={isSmall}
            onMove={followPosition}
          />
        )}
      </div>
      {!fixedSize && <FollowButton isVisible={isPaused} onClickHandler={follow} />}
    </div>
  );
}
