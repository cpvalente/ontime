import { CSSProperties, useEffect } from 'react';

import { useAnimatedProgress } from '../../common/hooks/useAnimatedProgress';
import { useTimer } from '../../common/hooks/useSocket';
import { getTotalTime, isOvertime } from '../common/viewUtils';
import { CSSPosition, Lane, getRunningPosition, laneToStyle } from './timeline.utils';

import style from './Timeline.module.scss';

interface TimelineProgressProps {
  eventId: string;
  position: CSSPosition;
  lane: Lane;
  totalWidth: number;
  isSmall: boolean;
  onMove: (position: number) => void;
}

/** Fills the live event as it plays, isolated because it renders with the timer */
export default function TimelineProgress({
  eventId,
  position,
  lane,
  totalWidth,
  isSmall,
  onMove,
}: TimelineProgressProps) {
  const { current, duration, addedTime } = useTimer();
  const total = getTotalTime(duration, addedTime);
  const progress = useAnimatedProgress(current, total, eventId);
  const isOver = isOvertime(current);

  const end = position.left + position.width;
  const running = getRunningPosition({ position, progress, current, total, minOverrun: isSmall ? 8 : 14 });
  // the last event has no space to run into
  const marker = Math.min(running, totalWidth - (isSmall ? 5 : 8));
  // a block with its text sideways has no space for the marker
  const isMarkerShown = isOver || position.width >= (isSmall ? 40 : 72);
  const laneStyle = laneToStyle(lane) as CSSProperties;

  // follow the running event by the pixel, instead of every frame
  const followed = Math.round(running);
  useEffect(() => {
    onMove(followed);
  }, [followed, onMove]);

  return (
    <>
      <div
        className={style.played}
        style={{ ...laneStyle, left: position.left, width: Math.min(running, end - 2) - position.left }}
      />
      {isOver && (
        <div className={style.overrun} style={{ ...laneStyle, left: end - 2, width: Math.max(marker - end + 2, 0) }} />
      )}
      {isMarkerShown && (
        <div className={style.marker} style={{ ...laneStyle, left: marker }} data-testid='timeline-marker' />
      )}
    </>
  );
}
