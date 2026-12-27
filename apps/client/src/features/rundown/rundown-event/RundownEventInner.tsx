import { Day, EntryId, Playback, TimeStrategy, TimerType } from 'ontime-types';
import { memo } from 'react';
import { IoFlash } from 'react-icons/io5';
import { LuArrowRightToLine } from 'react-icons/lu';

import TimerProgress from '../../../common/components/timer-progress/TimerProgress';
import Tooltip from '../../../common/components/tooltip/Tooltip';
import { cx } from '../../../common/utils/styleUtils';
import RowText from '../common/RowText';
import RundownEventChip from './composite/RundownEventChip';
import RundownEventPlayback from './composite/RundownEventPlayback';
import RundownEventState from './composite/RundownEventState';
import RundownEventTimes from './composite/RundownEventTimes';
import { getAutomationsLabel } from './rundownEvent.utils';

import style from './RundownEvent.module.scss';

interface RundownEventInnerProps {
  eventId: EntryId;
  timeStart: number;
  timeEnd: number;
  duration: number;
  timeStrategy: TimeStrategy;
  linkStart: boolean;
  countToEnd: boolean;
  timerType: TimerType;
  title: string;
  note: string;
  delay: number;
  automationsEnabled?: boolean;
  skip: boolean;
  loaded: boolean;
  isEditing: boolean;
  showTimeUntil: boolean;
  playback?: Playback;
  isRolling: boolean;
  dayOffset: Day;
  isPast: boolean;
  totalGap: number;
  overlapPush: number;
  isLinkedToLoaded: boolean;
  triggers: number;
}

export default memo(RundownEventInner);
function RundownEventInner({
  eventId,
  timeStart,
  timeEnd,
  duration,
  timeStrategy,
  linkStart,
  countToEnd,
  timerType,
  title,
  note,
  delay,
  automationsEnabled,
  skip,
  loaded,
  isEditing,
  showTimeUntil,
  playback,
  isRolling,
  dayOffset,
  isPast,
  totalGap,
  overlapPush,
  isLinkedToLoaded,
  triggers,
}: RundownEventInnerProps) {
  const noteText = note.trim();
  const automationsLabel = getAutomationsLabel(triggers, automationsEnabled);

  return (
    <>
      <div className={style.titles} id='entry-status' data-timertype={timerType}>
        <div className={style.titleLine}>
          <RowText
            entryId={eventId}
            field='title'
            value={title}
            emptyLabel='Untitled'
            placeholder='Event title'
            isEditing={isEditing}
            className={style.title}
          />
        </div>
        {(countToEnd || triggers > 0) && (
          <div className={style.settings}>
            {countToEnd && (
              <Tooltip text='Counts to end' render={<span />}>
                <LuArrowRightToLine role='img' aria-label='Counts to end' />
              </Tooltip>
            )}
            {triggers > 0 && (
              <Tooltip
                text={automationsLabel}
                render={<span />}
                className={cx([automationsEnabled === false && style.turnedOff])}
              >
                <IoFlash role='img' aria-label={automationsLabel} />
              </Tooltip>
            )}
          </div>
        )}
        {noteText && <div className={style.note}>{noteText}</div>}
      </div>
      <RundownEventTimes
        eventId={eventId}
        timeStart={timeStart}
        timeEnd={timeEnd}
        duration={duration}
        timeStrategy={timeStrategy}
        linkStart={linkStart}
        delay={delay}
        isEditing={isEditing}
      />
      {showTimeUntil && (
        <div className={cx([style.state, style.timeUntil])}>
          {!skip && !loaded && (
            <RundownEventChip
              id={eventId}
              timeStart={timeStart}
              delay={delay}
              dayOffset={dayOffset}
              isLinkedToLoaded={isLinkedToLoaded}
              isPast={isPast}
              totalGap={totalGap}
              overlapPush={overlapPush}
            />
          )}
        </div>
      )}
      <div className={style.state}>
        {playback && <RundownEventState playback={playback} />}
        <RundownEventPlayback
          eventId={eventId}
          skip={skip}
          isPlaying={playback === Playback.Play}
          isPaused={playback === Playback.Pause}
          disablePlayback={skip || isRolling}
        />
      </div>
      {loaded && (
        <div className={style.progress}>
          {/* views only show phases on count down timers, see getShowModifiers() */}
          <TimerProgress hasZones={timerType === TimerType.CountDown || countToEnd} />
        </div>
      )}
    </>
  );
}
