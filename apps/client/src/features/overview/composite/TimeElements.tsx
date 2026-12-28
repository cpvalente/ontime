import { TimerPhase } from 'ontime-types';
import { millisToString } from 'ontime-utils';

import { useTimer } from '../../../common/hooks/useSocket';
import { useAutoTickingClock } from '../../../common/stores/clockStore';
import { timerPlaceholder } from '../../../common/utils/styleUtils';
import { formatTime } from '../../../common/utils/time';
import SuperscriptPeriod from '../../../views/common/superscript-time/SuperscriptPeriod';
import { TimeColumn, WrappedInTimeColumn } from './TimeLayout';

interface ClockOverviewProps {
  className?: string;
  label?: string;
}

export function ClockOverview({ className, label = 'Time now' }: ClockOverviewProps) {
  const clock = useAutoTickingClock();

  return (
    <WrappedInTimeColumn
      label={label}
      className={className}
      render={(clockClasses) => <SuperscriptPeriod className={clockClasses} time={formatTime(clock)} />}
    />
  );
}

interface TimerOverviewProps {
  className?: string;
  label?: string;
  waitingLabel?: string;
}

export function TimerOverview({
  className,
  label = 'Running timer',
  waitingLabel = 'Count to start',
}: TimerOverviewProps) {
  const timer = useTimer();

  const isWaiting = timer.phase === TimerPhase.Pending;
  const title = isWaiting ? waitingLabel : label;
  const display = millisToString(isWaiting ? timer.secondaryTimer : timer.current, { fallback: timerPlaceholder });

  function getTimerState(): 'waiting' | 'muted' | 'active' {
    if (isWaiting) return 'waiting';
    if (timer.current === null) return 'muted';
    return 'active';
  }

  return <TimeColumn label={title} value={display} state={getTimerState()} className={className} />;
}
