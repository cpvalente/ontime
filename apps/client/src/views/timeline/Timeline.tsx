import { useViewportSize } from '@mantine/hooks';
import { OntimeEvent } from 'ontime-types';
import { memo, useEffect, useMemo } from 'react';

import FollowButton from '../../common/components/follow-button/FollowButton';
import { useIsLive } from '../../common/hooks/useSocket';
import { getEventStatus } from '../../common/utils/eventStatus';
import { ExtendedEntry } from '../../common/utils/rundownMetadata';
import { cx } from '../../common/utils/styleUtils';
import { formatScheduleTime } from '../../common/utils/time';
import { getMainText } from '../common/viewUtils';
import { useTimelineOptions } from './timeline.options';
import {
  calculateTimelineLayout,
  getBlockSize,
  getFollowSpace,
  getGroupBands,
  getLanes,
  getSchedule,
  getTimelineEvents,
} from './timeline.utils';
import { TimelineEntry } from './TimelineEntry';
import TimelineGroup from './TimelineGroup';
import TimelineProgress from './TimelineProgress';
import { useFollowPosition } from './useFollowPosition';

import style from './Timeline.module.scss';

/** Below this, in either direction, the texts have to be small */
const smallScreen = 500;

const scrollKeys = ['ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End'];

interface TimelineProps {
  rundown: ExtendedEntry<OntimeEvent>[];
}

export default memo(Timeline);
function Timeline({ rundown }: TimelineProps) {
  const { width: screenWidth, height: screenHeight } = useViewportSize();
  const isSmall = Math.min(screenWidth, screenHeight) < smallScreen;
  const { mainSource, hidePast, fixedSize } = useTimelineOptions();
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

  const statuses = timelineEvents.map(({ event }) => getEventStatus({ ...event, isLive }));

  const blockSizes = timelineEvents.map(({ event }, index) =>
    getBlockSize(positions[index].width, getMainText(event, mainSource) ?? '', {
      isSmall,
      isLongTime: formatScheduleTime(event.timeStart).length > 5,
      isDelayed: event.delay !== 0,
    }),
  );

  // the live event, or its closest neighbour if the live event is not drawn
  const neighbourIndex = statuses.findIndex((status) => status !== 'done');
  const followedIndex = neighbourIndex === -1 ? timelineEvents.length - 1 : neighbourIndex;
  const followedLeft = positions[followedIndex]?.left ?? 0;
  const followedEvent = timelineEvents[followedIndex]?.event;
  const isProgressShown = statuses[followedIndex] === 'live';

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
      onWheel={(event) => {
        // the timeline only scrolls sideways, which a mouse does with shift
        if (event.deltaX !== 0 || event.shiftKey) handleUserScroll();
      }}
      onTouchMove={handleUserScroll}
      onKeyDown={(event) => {
        if (scrollKeys.includes(event.key)) handleUserScroll();
      }}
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
            status={statuses[index]}
            blockSize={blockSizes[index]}
            position={positions[index]}
            lane={lanes[index]}
          />
        ))}
        {isProgressShown && (
          <TimelineProgress
            eventId={followedEvent.id}
            position={positions[followedIndex]}
            lane={lanes[followedIndex]}
            totalWidth={totalWidth}
            isTextUpright={['medium', 'full'].includes(blockSizes[followedIndex].size)}
            onMove={followPosition}
          />
        )}
      </div>
      {!fixedSize && <FollowButton isVisible={isPaused} onClickHandler={follow} />}
    </div>
  );
}
