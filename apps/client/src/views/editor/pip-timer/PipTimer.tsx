import { TimerType } from 'ontime-types';

import { FitText } from '../../../common/components/fit-text/FitText';
import MultiPartProgressBar from '../../../common/components/multi-part-progress-bar/MultiPartProgressBar';
import { useTimerSocket } from '../../../common/hooks/useSocket';
import { useAutoTickingClock } from '../../../common/stores/clockStore';
import { cx } from '../../../common/utils/styleUtils';
import { getFormattedTimer, getTimerByType } from '../../common/viewUtils';
import {
  getCurrentAux,
  getEstimatedFontSize,
  getIsPlaying,
  getSecondaryDisplay,
  getSecondaryTimerDisplay,
  getShowMessage,
  getShowModifiers,
  getShowProgressBar,
  getTimerSpots,
  getTotalTime,
  resolveViewTimers,
} from '../../timer/timer.utils';

import './PipTimer.scss';

interface PipTimerProps {
  /** sized by its container instead of the window */
  inline?: boolean;
}

export function PipTimer({ inline }: PipTimerProps) {
  const {
    eventNow,
    message,
    time,
    timerTypeNow,
    countToEndNow,
    groupTimer,
    groupTimerType,
    groupTitle,
    groupId,
    auxTimer,
  } = useTimerSocket();
  const clock = useAutoTickingClock();

  const viewTimers = resolveViewTimers(
    { time, timerType: timerTypeNow, countToEnd: countToEndNow },
    { time: groupTimer, timerType: groupTimerType },
    message.timer,
  );
  const mainTimer = viewTimers.main;

  // gather modifiers
  const showOverlay = getShowMessage(message.timer);
  const { showFinished, showWarning, showDanger } = getShowModifiers(
    mainTimer.timerType,
    mainTimer.countToEnd,
    mainTimer.time.phase,
    false,
    '',
    false,
  );
  const isPlaying = getIsPlaying(mainTimer.time.playback);
  const subduePaused = !isPlaying && mainTimer.timerType !== TimerType.Clock;
  const showProgressBar = getShowProgressBar(mainTimer.timerType);

  // gather timer data
  const totalTime = getTotalTime(mainTimer.time.duration, mainTimer.time.addedTime);
  const stageTimer = getTimerByType(false, mainTimer.timerType, clock, mainTimer.time);
  const display = getFormattedTimer(stageTimer, mainTimer.timerType, 'min', {
    removeSeconds: false,
    removeLeadingZero: true,
  });

  const currentAux = getCurrentAux(message, auxTimer);

  const secondaryContent = viewTimers.secondary
    ? getSecondaryTimerDisplay(viewTimers.secondary, 'min', false, true, false)
    : getSecondaryDisplay(message, currentAux, 'min', false, true, false);
  const spots = getTimerSpots(
    display,
    secondaryContent,
    viewTimers.swap,
    message.timer.secondarySource === 'secondary',
  );

  // fitted text is capped at the size the timer would have in its place
  const timerFontSize = getEstimatedFontSize(spots.fitMain ? display : spots.main, spots.secondary);
  const userStyles = {
    '--timer-font-size': timerFontSize,
  };

  return (
    <div
      className={cx([
        'pip-timer',
        inline && 'pip-timer--inline',
        showFinished && 'pip-timer--finished',
        message.timer.blackout && 'pip-timer--blackout',
      ])}
      style={userStyles}
    >
      {message.timer.blackout && <div className='blackout-label'>Blackout</div>}
      <div className={cx(['message-overlay', showOverlay && 'message-overlay--active'])}>
        <FitText mode='multi' min={12} max={256} className={cx(['message', message.timer.blink && 'blink'])}>
          {message.timer.text}
        </FitText>
        <div className='hidden-timer'>Timer {display}</div>
      </div>

      <div
        className={cx([
          'timer-container',
          spots.fitMain && 'timer-container--fit',
          message.timer.blink && !showOverlay && 'blink',
        ])}
      >
        {spots.fitMain ? (
          <FitText mode='multi' min={6} max={512} maxRatio={timerFontSize / 100} className='timer timer--fit'>
            <span className='timer__text'>{spots.main}</span>
          </FitText>
        ) : (
          <div
            className={cx([
              'timer',
              !spots.isSwapped && subduePaused && 'timer--paused',
              !spots.isSwapped && showFinished && 'timer--finished',
            ])}
            data-type={spots.isSwapped ? undefined : mainTimer.timerType}
            data-phase={!spots.isSwapped && (showWarning || showDanger) ? mainTimer.time.phase : undefined}
          >
            {mainTimer.isGroup && !spots.isSwapped && groupTitle && <div className='timer__label'>{groupTitle}</div>}
            {spots.main}
          </div>
        )}
        <div
          className={cx(['secondary', !spots.secondary && 'secondary--hidden', spots.fitMain && 'secondary--compact'])}
        >
          <FitText mode='multi' min={6} max={256}>
            {spots.secondary}
          </FitText>
        </div>
      </div>

      {showProgressBar && (
        <MultiPartProgressBar
          className={cx(['progress-container', !isPlaying && 'progress-container--paused'])}
          now={mainTimer.time.current}
          complete={totalTime}
          eventId={mainTimer.isGroup ? groupId : eventNow?.id}
          warning={mainTimer.time.timeWarning}
          danger={mainTimer.time.timeDanger}
          hideOvertime={!showFinished}
        />
      )}
    </div>
  );
}
