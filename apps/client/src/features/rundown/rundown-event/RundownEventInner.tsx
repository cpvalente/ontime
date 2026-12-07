import { Day, EndAction, Playback, TimeStrategy, TimerType } from 'ontime-types';
import { memo } from 'react';
import {
  IoArrowDown,
  IoArrowUp,
  IoBan,
  IoFlash,
  IoPlay,
  IoPlayForward,
  IoPlaySkipForward,
  IoTime,
} from 'react-icons/io5';
import { LuArrowDownToLine } from 'react-icons/lu';
import { MdOutlineLockClock } from 'react-icons/md';

import Tooltip from '../../../common/components/tooltip/Tooltip';
import { cx } from '../../../common/utils/styleUtils';
import { AppMode } from '../../../ontimeConfig';
import TitleEditor from '../common/TitleEditor';
import { groupTimerHint } from '../rundown.utils';
import TimeInputFlow from '../time-input-flow/TimeInputFlow';
import { useEditorFollowMode } from '../useEditorFollowMode';
import RundownEventChip from './composite/RundownEventChip';
import EventBlockPlayback from './composite/RundownEventPlayback';
import EventBlockProgressBar from './composite/RundownEventProgressBar';

import style from './RundownEvent.module.scss';

interface RundownEventInnerProps {
  eventId: string;
  timeStart: number;
  timeEnd: number;
  duration: number;
  timeStrategy: TimeStrategy;
  linkStart: boolean;
  countToEnd: boolean;
  eventIndex: number;
  endAction: EndAction;
  timerType: TimerType;
  title: string;
  note: string;
  delay: number;
  automationsEnabled?: boolean;
  isNext: boolean;
  skip: boolean;
  loaded: boolean;
  playback?: Playback;
  isRolling: boolean;
  dayOffset: Day;
  isPast: boolean;
  totalGap: number;
  isLinkedToLoaded: boolean;
  hasTriggers: boolean;
  isInTimedGroup: boolean;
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
  isNext,
  skip = false,
  loaded,
  playback,
  isRolling,
  dayOffset,
  isPast,
  totalGap,
  isLinkedToLoaded,
  hasTriggers,
  isInTimedGroup,
}: RundownEventInnerProps) {
  const { editorMode } = useEditorFollowMode();

  const eventIsPlaying = playback === Playback.Play;
  const eventIsPaused = playback === Playback.Pause;
  const automationTooltip = (() => {
    if (!hasTriggers) {
      return 'Event has no triggers';
    }

    if (automationsEnabled !== false) {
      return 'Event has triggers';
    }

    return 'Event has triggers, but automations are disabled';
  })();
  const automationIconClasses = cx([
    style.statusIcon,
    hasTriggers ? (automationsEnabled === false ? style.warning : style.active) : style.disabled,
  ]);

  const playBtnStyles = { _hover: {} };
  if (!skip && eventIsPlaying) {
    playBtnStyles._hover = { bg: '#c05621' }; // $ontime-paused
  } else if (!skip && !eventIsPlaying) {
    playBtnStyles._hover = {};
  }

  return (
    <>
      <div className={cx([style.eventTimers, editorMode === AppMode.Edit && style.editMode])}>
        <TimeInputFlow
          eventId={eventId}
          timeStart={timeStart}
          timeEnd={timeEnd}
          duration={duration}
          delay={delay}
          timeStrategy={timeStrategy}
          linkStart={linkStart}
        />
      </div>
      <div className={style.titleSection}>
        <TitleEditor title={title} entryId={eventId} placeholder='Event title' className={style.eventTitle} />
        {isNext && <span className={style.warningMeta}>UP NEXT</span>}
        {!isNext && countToEnd && <span className={style.warningMeta}>COUNT TO END</span>}
      </div>
      <EventBlockPlayback
        eventId={eventId}
        skip={skip}
        isPlaying={eventIsPlaying}
        isPaused={eventIsPaused}
        disablePlayback={skip || isRolling}
      />
      {!skip && (
        <RundownEventChip
          className={style.chipSection}
          id={eventId}
          timeStart={timeStart}
          delay={delay}
          dayOffset={dayOffset}
          isLinkedToLoaded={isLinkedToLoaded}
          isPast={isPast}
          isLoaded={loaded}
          totalGap={totalGap}
        />
      )}
      <div className={style.statusElements} id='entry-status' data-timertype={timerType}>
        <span className={style.eventNote}>{note}</span>
        <div className={loaded ? style.progressBg : `${style.progressBg} ${style.hidden}`}>
          {/* views only show phases on count down timers, see getShowModifiers() */}
          {loaded && <EventBlockProgressBar showPhases={timerType === TimerType.CountDown || countToEnd} />}
        </div>
        <div className={style.eventStatus} tabIndex={-1}>
          {isInTimedGroup ? (
            <Tooltip text={groupTimerHint} render={<span />}>
              <MdOutlineLockClock className={style.statusIcon} />
            </Tooltip>
          ) : (
            // hidden rather than left out, so the other icons keep their place
            <MdOutlineLockClock className={cx([style.statusIcon, style.placeholder])} />
          )}
          <Tooltip text={`Time type: ${timerType}`} render={<span />}>
            <TimerIcon type={timerType} className={style.statusIcon} />
          </Tooltip>
          <Tooltip text={`End action: ${endAction}`} render={<span />}>
            <EndActionIcon action={endAction} className={style.statusIcon} />
          </Tooltip>
          <Tooltip text={`${countToEnd ? 'Count to End' : 'Count duration'}`} render={<span />}>
            <LuArrowDownToLine
              className={cx([
                style.statusIcon,
                countToEnd ? style.active : style.disabled,
                countToEnd && style.countToEndStatus,
              ])}
            />
          </Tooltip>
          <Tooltip text={automationTooltip} render={<span />}>
            <IoFlash className={automationIconClasses} />
          </Tooltip>
        </div>
      </div>
    </>
  );
}

function EndActionIcon({ action, className }: { action: EndAction; className: string }) {
  const maybeActiveClasses = cx([action !== EndAction.None && style.active, className]);

  if (action === EndAction.LoadNext) {
    return <IoPlaySkipForward className={maybeActiveClasses} />;
  }
  if (action === EndAction.PlayNext) {
    return <IoPlayForward className={maybeActiveClasses} />;
  }
  return <IoPlay className={className} />;
}

function TimerIcon({ type, className }: { type: TimerType; className: string }) {
  if (type === TimerType.CountUp) {
    return <IoArrowUp className={className} />;
  }
  if (type === TimerType.Clock) {
    return <IoTime className={className} />;
  }
  if (type === TimerType.None) {
    return <IoBan className={className} />;
  }
  return <IoArrowDown className={className} />;
}
