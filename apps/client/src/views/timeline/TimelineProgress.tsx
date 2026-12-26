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
  /** along sideways text, the marker would hide it */
  isTextUpright: boolean;
  onMove: (position: number) => void;
}

/** Fills the live event as it plays, isolated because it renders with the timer */
export default function TimelineProgress({
  eventId,
  position,
  lane,
  totalWidth,
  isTextUpright,
  onMove,
}: TimelineProgressProps) {
  const { current, duration, addedTime } = useTimer();
  const total = getTotalTime(duration, addedTime);
  const progress = useAnimatedProgress(current, total, eventId);
  const isOver = isOvertime(current);

  const end = position.left + position.width;
  // whole pixels, the progress changes every frame and each new position is a layout of the timeline
  const running = Math.round(getRunningPosition({ position, progress, current, total, minOverrun: 14 }));
  // the last event has no space to run into
  const marker = Math.min(running, totalWidth - 8);
  const laneStyle = laneToStyle(lane) as CSSProperties;

  // keep the running event on screen
  useEffect(() => {
    onMove(running);
  }, [running, onMove]);

  return (
    <>
      <div
        className={style.played}
        style={{ ...laneStyle, left: position.left, width: Math.min(running, end - 2) - position.left }}
      />
      {isOver && (
        <div className={style.overrun} style={{ ...laneStyle, left: end - 2, width: Math.max(marker - end + 2, 0) }} />
      )}
      {(isOver || isTextUpright) && (
        <div className={style.marker} style={{ ...laneStyle, left: marker }} data-testid='timeline-marker' />
      )}
    </>
  );
}
