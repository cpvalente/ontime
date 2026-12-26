import { Day, EndAction, EntryId, Playback, TimeStrategy, TimerType } from 'ontime-types';
import { memo } from 'react';

import Tooltip from '../../../common/components/tooltip/Tooltip';
import RowText from '../common/RowText';
import RundownEventChip from './composite/RundownEventChip';
import RundownEventPlayback from './composite/RundownEventPlayback';
import RundownEventProgressBar from './composite/RundownEventProgressBar';
import RundownEventState from './composite/RundownEventState';
import RundownEventTimes from './composite/RundownEventTimes';
import { getEventSettings, isOverMidnight } from './rundownEvent.utils';

import style from './RundownEvent.module.scss';

interface RundownEventInnerProps {
  eventId: EntryId;
  timeStart: number;
  timeEnd: number;
  duration: number;
  timeStrategy: TimeStrategy;
  linkStart: boolean;
  countToEnd: boolean;
  endAction: EndAction;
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
  endAction,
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
  const settings = getEventSettings({
    skip,
    timeStart,
    duration,
    countToEnd,
    endAction,
    timerType,
    triggers,
    automationsEnabled,
  });

  return (
    <>
      <div className={style.titles}>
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
        <div className={style.secondLine} id='entry-status' data-timertype={timerType}>
          <span className={style.note}>{note}</span>
          {settings.length > 0 && (
            <Tooltip text={settings.join(', ')} render={<span />} className={style.settings}>
              <span data-testid={isOverMidnight({ timeStart, duration }) ? 'event-warning' : undefined}>
                {settings[0]}
              </span>
              {settings.length > 1 && `, +${settings.length - 1}`}
            </Tooltip>
          )}
        </div>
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
        <div className={style.state}>
          {!skip && (
            <RundownEventChip
              id={eventId}
              timeStart={timeStart}
              delay={delay}
              dayOffset={dayOffset}
              isLinkedToLoaded={isLinkedToLoaded}
              isPast={isPast}
              isLoaded={loaded}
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
          <RundownEventProgressBar showPhases={timerType === TimerType.CountDown || countToEnd} />
        </div>
      )}
    </>
  );
}
