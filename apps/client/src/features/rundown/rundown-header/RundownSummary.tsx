import { MaybeNumber, isOntimeEvent } from 'ontime-types';
import { dayInMs } from 'ontime-utils';
import { ReactNode, memo, useMemo } from 'react';

import { useRundownScope } from '../../../common/context/RundownScopeContext';
import useRundown from '../../../common/hooks-query/useRundown';
import { useProgressOverview, useRundownExpectedEnd, useStartTimesOverview } from '../../../common/hooks/useSocket';
import { enDash, timerPlaceholder } from '../../../common/utils/styleUtils';
import { formatDuration, formatTime } from '../../../common/utils/time';
import SuperscriptPeriod from '../../../views/common/superscript-time/SuperscriptPeriod';
import { calculateEndAndDaySpan } from '../../overview/overview.utils';
import { getPlannedTimes } from './rundownSummary.utils';

import style from './RundownSummary.module.scss';

interface RundownSummaryProps {
  /** in the heading of the list, the times stand over their columns */
  inColumns?: boolean;
}

/** The first line of a rundown: values about all of it */
export default memo(RundownSummary);
function RundownSummary({ inColumns }: RundownSummaryProps) {
  const { isLoaded } = useRundownScope();

  return (
    <div className={inColumns ? style.columns : style.summary}>
      {isLoaded ? <RunningSummary /> : <PlannedSummary />}
    </div>
  );
}

function RunningSummary() {
  return (
    <>
      <div className={style.lead}>
        <Progress />
      </div>
      <div className={style.times}>
        <StartTime />
        <EndTime />
        <PlannedDuration />
      </div>
    </>
  );
}

/** A rundown which is not loaded has only its plan */
export function PlannedSummary() {
  const { data } = useRundown();
  const { plannedStart, plannedEnd } = useMemo(() => getPlannedTimes(data), [data]);
  const numEvents = useMemo(
    () => data.flatOrder.filter((id) => isOntimeEvent(data.entries[id]) && !data.entries[id].skip).length,
    [data],
  );

  return (
    <>
      <div className={style.lead}>
        <SummaryValue label='Events' value={String(numEvents)} />
      </div>
      <div className={style.times}>
        <TimeValue label='Planned start' time={plannedStart} />
        <TimeValue label='Planned end' time={plannedEnd} />
        <SummaryValue label='Duration' value={getDurationText(plannedStart, plannedEnd)} />
      </div>
    </>
  );
}

function Progress() {
  const { numEvents, selectedEventIndex } = useProgressOverview();
  const current = selectedEventIndex !== null ? selectedEventIndex + 1 : 0;

  return <SummaryValue label='Progress' value={numEvents ? `${current} / ${numEvents}` : enDash} />;
}

function StartTime() {
  const { plannedStart, actualStart } = useStartTimesOverview();

  if (actualStart === null) {
    return <TimeValue label='Planned start' time={plannedStart} />;
  }
  return <TimeValue label='Started' plan={plannedStart} time={actualStart} testId='actual-start-time' />;
}

/** Its own component, the expected end ticks */
export function EndTime() {
  const { plannedEnd } = useStartTimesOverview();
  const expectedEnd = useRundownExpectedEnd();

  if (expectedEnd === null) {
    return <TimeValue label='Planned end' time={plannedEnd} />;
  }
  return <TimeValue label='Expected end' plan={plannedEnd} time={expectedEnd} />;
}

function PlannedDuration() {
  const { plannedStart, plannedEnd } = useStartTimesOverview();
  return <SummaryValue label='Duration' value={getDurationText(plannedStart, plannedEnd)} />;
}

function getDurationText(start: MaybeNumber, end: MaybeNumber): string {
  return start === null || end === null ? enDash : formatDuration(end - start);
}

function formatPlan(time: MaybeNumber): string {
  return time === null ? enDash : formatTime(time % dayInMs, { format12: 'h:mm a', format24: 'HH:mm' });
}

interface SummaryValueProps {
  label: ReactNode;
  value: ReactNode;
  title?: string;
  testId?: string;
}

/** A value with its label over it, as in the heading of a rundown */
export function SummaryValue({ label, value, title, testId }: SummaryValueProps) {
  return (
    <div className={style.value} title={title}>
      <span className={style.label}>{label}</span>
      <span className={style.number} data-testid={testId}>
        {value}
      </span>
    </div>
  );
}

interface TimeValueProps {
  label: string;
  time: MaybeNumber;
  /** what the time was planned to be, once it is something else */
  plan?: MaybeNumber;
  testId?: string;
}

function TimeValue({ label, time, plan, testId }: TimeValueProps) {
  const [timeOfDay, daySpan] = calculateEndAndDaySpan(time);
  const text =
    timeOfDay === null ? timerPlaceholder : formatTime(timeOfDay, { format12: 'hh:mm:ss a', format24: 'HH:mm:ss' });
  const planText = plan === undefined ? null : `, plan ${formatPlan(plan)}`;

  return (
    <SummaryValue
      title={planText ? `${label}${planText}` : undefined}
      testId={testId}
      label={
        <>
          {label}
          {planText && <span className={style.plan}>{planText}</span>}
        </>
      }
      value={
        <>
          <SuperscriptPeriod time={text} />
          {daySpan > 0 && (
            <span className={style.daySpan} title={`Rundown spans over ${daySpan + 1} days`}>
              +{daySpan}
            </span>
          )}
        </>
      }
    />
  );
}
