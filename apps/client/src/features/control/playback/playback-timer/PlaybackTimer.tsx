import { MaybeNumber, Playback, RuntimeStore } from 'ontime-types';
import { millisToString } from 'ontime-utils';

import Button from '../../../../common/components/buttons/Button';
import TimerProgress from '../../../../common/components/timer-progress/TimerProgress';
import useReport from '../../../../common/hooks-query/useReport';
import { useTimerProgress } from '../../../../common/hooks/useSocket';
import { useRuntimeStore } from '../../../../common/stores/runtime';
import { getOffsetText } from '../../../../common/utils/offset';
import { cx, enDash } from '../../../../common/utils/styleUtils';
import { formatTime, normaliseWallClock } from '../../../../common/utils/time';
import { getTimerState, TimerState } from '../../../../common/utils/timerState';
import SuperscriptPeriod from '../../../../views/common/superscript-time/SuperscriptPeriod';
import useAppSettingsNavigation from '../../../app-settings/useAppSettingsNavigation';
import ExtractButton from '../../control-section/ExtractButton';

import style from './PlaybackTimer.module.scss';

/** which run it was, the seconds are in the report */
const shortTime = { format12: 'hh:mm a', format24: 'HH:mm' };

const stateLabel: Record<TimerState, string> = {
  playing: 'Playing',
  paused: 'Paused',
  overtime: 'Overtime',
  roll: 'Roll',
  waiting: 'Roll, starts in',
  loaded: 'Loaded',
  stopped: 'Stopped',
};

const selectEventNow = (state: RuntimeStore) =>
  state.eventNow && {
    title: state.eventNow.title,
    scheduledStart: state.eventNow.timeStart + state.eventNow.delay,
    duration: state.eventNow.duration,
  };

/** The running event: what it is, its timer and its times. It keeps its size in every state */
export default function PlaybackTimer() {
  'use memo';
  const timer = useTimerProgress();
  const eventNow = useRuntimeStore(selectEventNow);

  const state = getTimerState(timer.playback, timer.phase);
  const isPausedOvertime = state === 'overtime' && timer.playback === Playback.Pause;
  const isWaiting = state === 'waiting';
  const isIdle = state === 'stopped' || state === 'loaded';
  const isExtracted = window.location.pathname.includes('/timercontrol');
  const title = eventNow ? eventNow.title || 'Untitled' : 'Nothing loaded';

  return (
    <>
      <div className={style.running} data-state={state}>
        <div className={style.heading}>
          <span className={style.title} title={title}>
            {title}
          </span>
          <span className={style.state}>{isPausedOvertime ? 'Overtime, paused' : stateLabel[state]}</span>
          {!isExtracted && <ExtractButton subject='playback' location='timercontrol' />}
        </div>
        <TimerDigits time={isWaiting ? timer.secondaryTimer : timer.current} />
      </div>
      <TimerProgress hasZones={!isWaiting} />
      <div className={style.times}>
        {isWaiting && eventNow ? (
          <>
            <TimeField label='Starts' time={eventNow.scheduledStart} />
            <TimeField label='Scheduled end' time={eventNow.scheduledStart + eventNow.duration} />
          </>
        ) : (
          <>
            <TimeField label='Started' time={isIdle ? null : timer.startedAt} />
            <TimeField
              label={timer.isCountToEnd ? 'Scheduled end' : 'Expected end'}
              time={isIdle ? null : timer.expectedFinish}
            />
          </>
        )}
        <Field label='Added' value={isIdle ? null : timer.addedTime === 0 ? '0:00' : getOffsetText(timer.addedTime)} />
        {state === 'stopped' && <LastRun isExtracted={isExtracted} />}
      </div>
    </>
  );
}

function TimerDigits({ time }: { time: MaybeNumber }) {
  if (time === null) {
    return (
      <div className={cx([style.digits, style.empty])} role='img' aria-label='No timer'>
        <span className={style.sign} />
        <Dashes />:<Dashes />:<Dashes />
      </div>
    );
  }

  // always hours, minutes and seconds, with room for the sign, so the digits never move or change size
  const display = millisToString(time);
  const isNegative = display.startsWith('-');
  return (
    <div className={style.digits}>
      <span className={style.sign}>{isNegative && '-'}</span>
      {isNegative ? display.slice(1) : display}
    </div>
  );
}

/** Two digits without a value, each dash is as wide as the digit it stands for */
function Dashes() {
  return (
    <>
      <span className={style.dash}>{enDash}</span>
      <span className={style.dash}>{enDash}</span>
    </>
  );
}

function TimeField({ label, time }: { label: string; time: MaybeNumber }) {
  return <Field label={label} value={time === null ? null : formatTime(normaliseWallClock(time))} />;
}

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div className={style.field}>
      <span className={style.label}>{label}</span>
      {value === null ? <span className={style.none}>{enDash}</span> : <SuperscriptPeriod time={value} />}
    </div>
  );
}

/** After a run, the empty times make place for its report */
function LastRun({ isExtracted }: { isExtracted: boolean }) {
  const { data, report } = useReport();
  const { setLocation } = useAppSettingsNavigation();
  if (Object.keys(data).length === 0) return null;

  const { actualStart, actualEnd } = report.show;

  return (
    <div className={style.lastRun}>
      <div className={style.field}>
        <span className={style.label}>Last run</span>
        {formatTime(actualStart, shortTime)} {enDash} {formatTime(actualEnd, shortTime)}
      </div>
      {/* the settings open in the editor, not in the window of the timer */}
      {!isExtracted && <Button onClick={() => setLocation('rundown__report')}>View report</Button>}
    </div>
  );
}
