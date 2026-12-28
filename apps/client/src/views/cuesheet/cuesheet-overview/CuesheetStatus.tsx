import { MaybeNumber } from 'ontime-types';
import { ReactNode } from 'react';
import { IoFlag } from 'react-icons/io5';

import TimerProgress from '../../../common/components/timer-progress/TimerProgress';
import { useLoadedRundownAuxData } from '../../../common/hooks-query/useLoadedRundown';
import {
  useGroupTimerOverView,
  useIsOnline,
  useNextFlag,
  useOffsetOverview,
  useTimerEvent,
  useTimerProgress,
} from '../../../common/hooks/useSocket';
import { getOffsetState, getOffsetText } from '../../../common/utils/offset';
import { cx, timerPlaceholder } from '../../../common/utils/styleUtils';
import { formatTime, normaliseWallClock } from '../../../common/utils/time';
import { getEndLabel, getStateLabel, getTimerState } from '../../../common/utils/timerState';
import TimerDigits from '../../../features/control/playback/playback-timer/TimerDigits';
import { formattedTime } from '../../../features/overview/overview.utils';
import { EndTime, PlannedSummary, SummaryValue } from '../../../features/rundown/rundown-header/RundownSummary';
import SuperscriptPeriod from '../../common/superscript-time/SuperscriptPeriod';

import style from './CuesheetStatus.module.scss';

interface CuesheetStatusProps {
  /** the rundown on screen is not the one which plays */
  isBackground: boolean;
}

/** What is running, or the plan of a rundown which cannot run. Its height is the same in both */
export default function CuesheetStatus({ isBackground }: CuesheetStatusProps) {
  const isOnline = useIsOnline();

  return (
    <div className={style.status} data-offline={!isOnline || undefined}>
      {isBackground ? <PlannedStatus /> : <RunningStatus />}
    </div>
  );
}

function RunningStatus() {
  'use memo';
  const timer = useTimerProgress();
  const eventNow = useTimerEvent();

  const state = getTimerState(timer.playback, timer.phase);
  const isWaiting = state === 'waiting';
  const isRunning = !isWaiting && state !== 'stopped' && state !== 'loaded';
  const title = eventNow ? eventNow.title || 'Untitled' : 'Nothing loaded';

  return (
    <>
      <div className={style.line} data-state={state}>
        <TimerDigits time={isWaiting ? timer.secondaryTimer : timer.current} className={style.digits} />
        <div className={style.event}>
          <div className={style.title} title={title}>
            {title}
          </div>
          <div className={style.detail}>
            <span className={style.state}>{getStateLabel(timer.playback, timer.phase)}</span>
            {isRunning ? (
              <DetailTime label={getEndLabel(state, timer.isCountToEnd)} time={timer.expectedFinish} />
            ) : (
              eventNow && (
                // roll waits for the delayed time, which is what the timer counts to
                <DetailTime
                  label={isWaiting ? 'Starts' : 'Planned start'}
                  time={isWaiting ? eventNow.scheduledStart : eventNow.plannedStart}
                />
              )
            )}
          </div>
        </div>
        <div className={style.fields}>
          <Offset isRunning={isRunning} />
          <GroupEnd isRunning={isRunning} />
          <NextFlag isRunning={isRunning} />
          <EndTime />
        </div>
      </div>
      <TimerProgress hasZones={!isWaiting} />
    </>
  );
}

function DetailTime({ label, time }: { label: string; time: MaybeNumber }) {
  return (
    <span className={style.detailTime}>
      {label} <WallClock time={time} />
    </span>
  );
}

function WallClock({ time }: { time: MaybeNumber }) {
  return <SuperscriptPeriod time={time === null ? timerPlaceholder : formatTime(normaliseWallClock(time))} />;
}

interface RunningFieldProps {
  /** expected times and the offset only count while an event runs */
  isRunning: boolean;
}

function Offset({ isRunning }: RunningFieldProps) {
  const { offset } = useOffsetOverview();
  const value = isRunning ? offset : null;
  const state = getOffsetState(value);
  const label = state === 'over' ? 'Over' : state === 'under' ? 'Under' : 'Over / under';

  return (
    <SummaryValue
      label={label}
      value={<span className={cx([state && style[state]])}>{value === 0 ? '0:00' : getOffsetText(value)}</span>}
      testId='offset'
    />
  );
}

function GroupEnd({ isRunning }: RunningFieldProps) {
  const { title, timeToEnd } = useGroupTimerOverView();
  const time = isRunning ? timeToEnd : null;

  return (
    <SummaryValue
      label={<NamedLabel name={title === null ? 'Group' : title || 'Untitled'}>ends in</NamedLabel>}
      value={time !== null && time <= 0 ? 'Due' : formattedTime(time)}
      title={title ? `${title}, time to its expected end` : undefined}
      testId='group-end'
    />
  );
}

function NextFlag({ isRunning }: RunningFieldProps) {
  const { id, title, plannedStart, expectedStart } = useNextFlag();
  const isExpected = isRunning && expectedStart !== null;

  return (
    <SummaryValue
      label={
        <NamedLabel icon={<IoFlag className={style.flag} />} name={id === null ? 'Next flag' : title || 'Untitled'}>
          {id !== null && (isExpected ? 'expected' : 'planned')}
        </NamedLabel>
      }
      value={<WallClock time={isExpected ? expectedStart : plannedStart} />}
      title={title ? `Next flag: ${title}` : undefined}
      testId='next-flag'
    />
  );
}

/** A label with a name the user chose: a long one is cut, not what follows it */
function NamedLabel({ icon, name, children }: { icon?: ReactNode; name: string; children: ReactNode }) {
  return (
    <span className={style.namedLabel}>
      {icon}
      <span className={style.name}>{name}</span>
      {children && <span>{children}</span>}
    </span>
  );
}

/** The plan of the rundown on screen, and what runs meanwhile in the loaded one */
function PlannedStatus() {
  return (
    <>
      <div className={style.line}>
        <div className={style.plan}>
          <PlannedSummary />
        </div>
        <LoadedRundown />
      </div>
      <div className={style.noProgress} />
    </>
  );
}

function LoadedRundown() {
  const { data: loadedRundown } = useLoadedRundownAuxData();
  const timer = useTimerProgress();
  const eventNow = useTimerEvent();

  const state = getTimerState(timer.playback, timer.phase);
  const label = getStateLabel(timer.playback, timer.phase).toLowerCase();
  const title = [loadedRundown.title.trim(), eventNow?.title].filter(Boolean).join(', ');

  return (
    <div className={style.loaded} data-state={state} data-testid='loaded-rundown'>
      <div className={style.detail}>Loaded rundown, {label}</div>
      <div className={style.loadedEvent}>
        <span className={style.name} title={title}>
          {title}
        </span>
        <span className={style.loadedTime}>
          {formattedTime(state === 'waiting' ? timer.secondaryTimer : timer.current)}
        </span>
      </div>
    </div>
  );
}
