import { MaybeString, OntimeView, TimerType } from 'ontime-types';
import { useMemo } from 'react';

import { FitText } from '../../common/components/fit-text/FitText';
import MultiPartProgressBar from '../../common/components/multi-part-progress-bar/MultiPartProgressBar';
import TitleCard from '../../common/components/title-card/TitleCard';
import ViewLogo from '../../common/components/view-logo/ViewLogo';
import ViewParamsEditor from '../../common/components/view-params-editor/ViewParamsEditor';
import { useFadeOutOnInactivity } from '../../common/hooks/useFadeOutOnInactivity';
import { useTimerSocket } from '../../common/hooks/useSocket';
import { useWindowTitle } from '../../common/hooks/useWindowTitle';
import { useAutoTickingClock } from '../../common/stores/clockStore';
import { cx } from '../../common/utils/styleUtils';
import { formatTime, getDefaultFormat } from '../../common/utils/time';
import { useTranslation } from '../../translation/TranslationProvider';
import ViewLoadError from '../common/load-error/ViewLoadError';
import Loader from '../common/loader/Loader';
import SuperscriptTime from '../common/superscript-time/SuperscriptTime';
import { getFormattedTimer, getTimerByType } from '../common/viewUtils';
import { getTimerOptions, useTimerOptions } from './timer.options';
import {
  getCardData,
  getCurrentAux,
  getEstimatedFontSize,
  getIsPlaying,
  getSecondaryDisplay,
  getSecondaryTimerDisplay,
  getShowClock,
  getShowMessage,
  getShowModifiers,
  getShowProgressBar,
  getTimerSpots,
  getTotalTime,
} from './timer.utils';
import { TimerData, useTimerData } from './useTimerData';
import { useTimerSound } from './useTimerSound';
import { useViewTimers } from './useViewTimers';

import './Timer.scss';

export default function TimerLoader() {
  const { data, status } = useTimerData();

  useWindowTitle('Timer');

  if (status === 'pending') {
    return <Loader />;
  }

  if (status === 'error') {
    return <ViewLoadError />;
  }

  return <Timer {...data} />;
}

function Timer({ customFields, projectData, isMirrored, settings, entries }: TimerData) {
  const { eventNext, eventNow, message, time, auxTimer } = useTimerSocket();
  const clock = useAutoTickingClock();
  const {
    hideClock,
    hideCards,
    hideProgress,
    hideMessage,
    hideSecondary,
    hideLogo,
    hideTimerSeconds,
    removeLeadingZeros,
    mainSource,
    secondarySource,
    timerType,
    freezeOvertime,
    freezeMessage,
    hidePhase,
    endSound,
    font,
    keyColour,
    timerColour,
    timeformat,
  } = useTimerOptions();

  const { getLocalizedString } = useTranslation();
  const localisedMinutes = getLocalizedString('common.minutes');

  const viewTimers = useViewTimers(timerType);
  const mainTimer = viewTimers.main;
  // the timer in the main spot gives every cue: sound, end message and colours
  const showSoundPrompt = useTimerSound(mainTimer.time.phase, endSound);

  // gather modifiers
  const viewTimerType = timerType ?? mainTimer.timerType;
  const showOverlay = getShowMessage(message.timer);
  const { showEndMessage, showFinished, showWarning, showDanger } = getShowModifiers(
    viewTimerType,
    mainTimer.countToEnd,
    mainTimer.time.phase,
    freezeOvertime,
    freezeMessage,
    hidePhase,
  );
  const isPlaying = getIsPlaying(mainTimer.time.playback);
  const showClock = !hideClock && getShowClock(viewTimerType);
  const showProgressBar = !hideProgress && getShowProgressBar(viewTimerType);

  // gather card data
  const { showNow, nowMain, nowSecondary, showNext, nextMain, nextSecondary } = getCardData(
    eventNow,
    eventNext,
    mainSource,
    secondarySource,
    time.playback,
    time.phase,
    entries,
  );

  // gather timer data
  const totalTime = getTotalTime(mainTimer.time.duration, mainTimer.time.addedTime);
  const stageTimer = getTimerByType(freezeOvertime, mainTimer.timerType, clock, mainTimer.time, timerType);
  const display = getFormattedTimer(stageTimer, viewTimerType, localisedMinutes, {
    removeSeconds: hideTimerSeconds,
    removeLeadingZero: removeLeadingZeros,
    clockFormat: timeformat,
  });

  const currentAux = getCurrentAux(message, auxTimer);

  const secondaryContent = viewTimers.secondary
    ? getSecondaryTimerDisplay(
        viewTimers.secondary,
        localisedMinutes,
        hideTimerSeconds,
        removeLeadingZeros,
        hideSecondary,
        freezeOvertime,
      )
    : getSecondaryDisplay(message, currentAux, localisedMinutes, hideTimerSeconds, removeLeadingZeros, hideSecondary);

  const spots = getTimerSpots(
    display,
    secondaryContent,
    message.timer.swap && !showEndMessage,
    message.timer.secondarySource === 'secondary',
  );

  // gather presentation styles
  // fitted text is capped at the size the timer would have in its place
  const timerFontSize = getEstimatedFontSize(spots.fitMain ? display : spots.main, spots.secondary);
  const subduePaused = !isPlaying && viewTimerType !== TimerType.Clock;
  const userStyles = {
    ...(keyColour && { '--timer-bg': keyColour }),
    ...(timerColour && { '--timer-colour': timerColour }),
    ...(font && { '--timer-font': font }),
  };

  // gather option data
  const defaultFormat = getDefaultFormat(settings?.timeFormat);
  const timerOptions = useMemo(() => getTimerOptions(defaultFormat, customFields), [customFields, defaultFormat]);

  return (
    <div
      data-testid='timer-view'
      className={cx(['stage-timer', isMirrored && 'mirror', showFinished && 'stage-timer--finished'])}
      style={userStyles}
    >
      {!hideLogo && projectData?.logo && <ViewLogo name={projectData.logo} className='logo' />}

      <ViewParamsEditor target={OntimeView.Timer} viewOptions={timerOptions} />

      {showSoundPrompt && <SoundPermissionPrompt />}

      <div className={cx(['blackout', message.timer.blackout && 'blackout--active'])} />

      {!hideMessage && (
        <div className={cx(['message-overlay', showOverlay && 'message-overlay--active'])}>
          <FitText mode='multi' min={32} max={256} className={cx(['message', message.timer.blink && 'blink'])}>
            {message.timer.text}
          </FitText>
        </div>
      )}

      {showClock && <TimerAutoTickingClock clockFormat={timeformat} />}

      <div
        className={cx([
          'timer-container',
          spots.fitMain && 'timer-container--fit',
          message.timer.blink && !showOverlay && 'blink',
        ])}
      >
        {showEndMessage ? (
          <FitText mode='multi' min={64} max={256} className='end-message'>
            {freezeMessage}
          </FitText>
        ) : spots.fitMain ? (
          <FitText mode='multi' min={16} max={512} maxRatio={timerFontSize / 100} className='timer timer--fit'>
            <span className='timer__text'>{spots.main}</span>
          </FitText>
        ) : (
          <div
            className={cx([
              'timer',
              !spots.isSwapped && subduePaused && 'timer--paused',
              !spots.isSwapped && showFinished && 'timer--finished',
            ])}
            style={{ fontSize: `${timerFontSize}vw` }}
            data-type={spots.isSwapped ? undefined : viewTimerType}
            data-phase={!spots.isSwapped && (showWarning || showDanger) ? mainTimer.time.phase : undefined}
          >
            {spots.main}
          </div>
        )}
        <div
          className={cx(['secondary', !spots.secondary && 'secondary--hidden', spots.fitMain && 'secondary--compact'])}
        >
          <FitText mode='multi' min={16} max={256}>
            {spots.secondary}
          </FitText>
        </div>
      </div>

      {showProgressBar && (
        <MultiPartProgressBar
          className={cx(['progress-container', !isPlaying && 'progress-container--paused'])}
          now={mainTimer.time.current}
          complete={totalTime}
          eventId={mainTimer.id ?? undefined}
          warning={mainTimer.time.timeWarning}
          danger={mainTimer.time.timeDanger}
          hideOvertime={!showFinished}
        />
      )}

      {!hideCards && (
        <>
          {showNow && <TitleCard className='event now' label='now' title={nowMain} secondary={nowSecondary} />}
          {showNext && <TitleCard className='event next' label='next' title={nextMain} secondary={nextSecondary} />}
        </>
      )}
    </div>
  );
}

function TimerAutoTickingClock({ clockFormat }: { clockFormat: MaybeString }) {
  const autoTickingClock = useAutoTickingClock();
  const formattedClock = formatTime(autoTickingClock, { override: clockFormat });
  const { getLocalizedString } = useTranslation();

  return (
    <div className='clock-container'>
      <div className='label'>{getLocalizedString('common.time_now')}</div>
      <SuperscriptTime time={formattedClock} className='clock' />
    </div>
  );
}

function SoundPermissionPrompt() {
  const isUserActive = useFadeOutOnInactivity(true);

  return (
    <div className={cx(['sound-prompt', !isUserActive && 'sound-prompt--hidden'])} aria-live='polite'>
      Interact with the page (click/tap or press any key) to enable sound
    </div>
  );
}
