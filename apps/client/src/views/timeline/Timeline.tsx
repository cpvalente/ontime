import { useViewportSize } from '@mantine/hooks';
import { OntimeEntry, isOntimeEvent, isPlayableEvent } from 'ontime-types';
import { MILLIS_PER_HOUR, getLastEvent } from 'ontime-utils';
import { memo, useMemo, useRef } from 'react';

import useHorizontalFollowComponent from '../../common/hooks/useHorizontalFollowComponent';
import { useIsLive } from '../../common/hooks/useSocket';
import { ExtendedEntry } from '../../common/utils/rundownMetadata';
import { cx } from '../../common/utils/styleUtils';
import { getMainText } from '../common/viewUtils';
import TimelineMarkers from './timeline-markers/TimelineMarkers';
import { useTimelineOptions } from './timeline.options';
import { calculateTimelineLayout, getEndHour, getStartHour, getTimelineEvents } from './timeline.utils';
import { ProgressStatus, TimelineEntry } from './TimelineEntry';

import style from './Timeline.module.scss';

interface TimelineProps {
  firstStart: number;
  rundown: ExtendedEntry<OntimeEntry>[];
  selectedEventId: string | null;
  totalDuration: number;
}

export default memo(Timeline);
function Timeline({ firstStart, rundown, selectedEventId, totalDuration }: TimelineProps) {
  const { width: screenWidth } = useViewportSize();
  const { mainSource, hidePast, fixedSize } = useTimelineOptions();
  const isLive = useIsLive();
  const selectedRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const { lastEvent } = getLastEvent(rundown);
  const startHour = getStartHour(firstStart);
  const endHour = getEndHour(firstStart + totalDuration + (lastEvent?.countToEnd ? 0 : (lastEvent?.delay ?? 0)));
  const scheduleStart = startHour * MILLIS_PER_HOUR;
  const scheduleEnd = endHour * MILLIS_PER_HOUR;

  // use horizontal follow when scroll is enabled
  useHorizontalFollowComponent({
    followRef: selectedRef,
    scrollRef: scrollContainerRef,
    doFollow: !fixedSize,
    selectedEventId: selectedEventId,
    // No offset when hiding past events to ensure content starts at 0
    leftOffset: hidePast ? 0 : screenWidth / 6,
  });

  const { timelineEvents, positions, totalWidth } = useMemo(() => {
    const timelineEvents = getTimelineEvents(rundown);
    return {
      timelineEvents,
      ...calculateTimelineLayout(timelineEvents, scheduleStart, scheduleEnd, screenWidth, !fixedSize),
    };
  }, [rundown, scheduleStart, scheduleEnd, screenWidth, fixedSize]);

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
  const followedEvent = timelineEvents.find(({ event }) => statusMap[event.id] !== 'done') ?? timelineEvents.at(-1);

  return (
    <div ref={scrollContainerRef} className={cx([style.timelineContainer, !fixedSize && style.scroll])}>
      <div className={style.timeline} style={{ width: totalWidth }}>
        <TimelineMarkers startHour={startHour} endHour={endHour} />
        {timelineEvents.map(({ event }, index) => {
          const position = positions[index];
          const displayTitle = getMainText(event, mainSource) ?? '';

          return (
            <TimelineEntry
              key={event.id}
              ref={event.id === followedEvent?.event.id ? selectedRef : undefined}
              colour={event.colour}
              delay={event.delay ?? 0}
              duration={event.duration}
              hasLink={Boolean(event.linkStart)}
              left={position.left}
              status={statusMap[event.id]}
              start={event.timeStart}
              totalGap={event.totalGap}
              overlapPush={event.overlapPush}
              isLinkedToLoaded={event.isLinkedToLoaded}
              dayOffset={event.dayOffset}
              title={displayTitle}
              cue={event.cue}
              width={position.width}
              groupColour={event.groupColour}
            />
          );
        })}
      </div>
    </div>
  );
}
