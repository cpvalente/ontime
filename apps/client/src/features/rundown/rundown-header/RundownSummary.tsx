import { MaybeNumber, Playback, isOntimeEvent } from 'ontime-types';
import { dayInMs, isPlaybackActive } from 'ontime-utils';
import { memo, useMemo } from 'react';

import Button from '../../../common/components/buttons/Button';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import useRundown from '../../../common/hooks-query/useRundown';
import {
  clearOffsetReset,
  resetOffset,
  useOffsetOverview,
  useProgressOverview,
  useRundownExpectedEnd,
  useStartTimesOverview,
} from '../../../common/hooks/useSocket';
import { getOffsetState, getOffsetText } from '../../../common/utils/offset';
import { cx, enDash, timerPlaceholder } from '../../../common/utils/styleUtils';
import { formatDuration, formatTime } from '../../../common/utils/time';
import SuperscriptPeriod from '../../../views/common/superscript-time/SuperscriptPeriod';
import { calculateEndAndDaySpan } from '../../overview/overview.utils';
import { getPlannedTimes } from './rundownSummary.utils';

import style from './RundownSummary.module.scss';

interface RundownSummaryProps {
  /** a rundown in its own window has no left side to show over and under */
  showOffset?: boolean;
  /** in the heading of the list, the times stand over their columns */
  inColumns?: boolean;
}

/** The first line of a rundown: values about all of it */
export default memo(RundownSummary);
function RundownSummary({ showOffset, inColumns }: RundownSummaryProps) {
  const { isLoaded } = useRundownScope();

  return (
    <div className={inColumns ? style.columns : style.summary}>
      {isLoaded ? <RunningSummary showOffset={showOffset} /> : <PlannedSummary />}
    </div>
  );
}

function RunningSummary({ showOffset }: Pick<RundownSummaryProps, 'showOffset'>) {
  return (
    <>
      <div className={style.lead}>
        <Progress />
        {showOffset && <Offset />}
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
function PlannedSummary() {
  const { data } = useRundown();
  const { plannedStart, plannedEnd } = useMemo(() => getPlannedTimes(data), [data]);
  const numEvents = useMemo(
    () => data.flatOrder.filter((id) => isOntimeEvent(data.entries[id]) && !data.entries[id].skip).length,
    [data],
  );

  return (
    <>
      <div className={style.lead}>
        <Value label='Events' value={String(numEvents)} />
      </div>
      <div className={style.times}>
        <TimeValue label='Planned start' time={plannedStart} />
        <TimeValue label='Planned end' time={plannedEnd} />
        <Value label='Duration' value={getDurationText(plannedStart, plannedEnd)} />
      </div>
    </>
  );
}

function Progress() {
  const { numEvents, selectedEventIndex } = useProgressOverview();
  const current = selectedEventIndex !== null ? selectedEventIndex + 1 : 0;

  return <Value label='Progress' value={numEvents ? `${current} / ${numEvents}` : enDash} />;
}

function StartTime() {
  const { plannedStart, actualStart } = useStartTimesOverview();

  if (actualStart === null) {
    return <TimeValue label='Planned start' time={plannedStart} />;
  }
  return <TimeValue label='Started' plan={plannedStart} time={actualStart} testId='actual-start-time' />;
}

/** Its own component, the expected end ticks */
function EndTime() {
  const { plannedEnd } = useStartTimesOverview();
  const expectedEnd = useRundownExpectedEnd();

  if (expectedEnd === null) {
    return <TimeValue label='Planned end' time={plannedEnd} />;
  }
  return <TimeValue label='Expected end' plan={plannedEnd} time={expectedEnd} />;
}

function PlannedDuration() {
  const { plannedStart, plannedEnd } = useStartTimesOverview();
  return <Value label='Duration' value={getDurationText(plannedStart, plannedEnd)} />;
}

function Offset() {
  const { offset, playback, isReset } = useOffsetOverview();
  const activeOffset = isPlaybackActive(playback) ? offset : null;
  const canReset = playback === Playback.Play || playback === Playback.Pause;
  const state = getOffsetState(activeOffset);

  return (
    <>
      <div className={cx([style.value, style.offset, state && style[state]])}>
        <span className={style.label}>Over / Under</span>
        <span className={style.number} data-testid='offset'>
          {getOffsetText(activeOffset)}
        </span>
      </div>
      <Button
        variant='subtle'
        size='small'
        aria-label='Reset offset'
        onClick={resetOffset}
        disabled={!canReset || offset === 0}
      >
        Reset
      </Button>
      {isReset && (
        <Button variant='subtle' size='small' onClick={clearOffsetReset}>
          Plan
        </Button>
      )}
    </>
  );
}

function getDurationText(start: MaybeNumber, end: MaybeNumber): string {
  return start === null || end === null ? enDash : formatDuration(end - start);
}

function formatPlan(time: MaybeNumber): string {
  return time === null ? enDash : formatTime(time % dayInMs, { format12: 'h:mm a', format24: 'HH:mm' });
}

function Value({ label, value }: { label: string; value: string }) {
  return (
    <div className={style.value}>
      <span className={style.label}>{label}</span>
      <span className={style.number}>{value}</span>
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
    <div className={style.value} title={planText ? `${label}${planText}` : undefined} data-testid={testId}>
      <span className={style.label}>
        {label}
        {planText && <span className={style.plan}>{planText}</span>}
      </span>
      <span className={style.number}>
        <SuperscriptPeriod time={text} />
        {daySpan > 0 && (
          <span className={style.daySpan} title={`Rundown spans over ${daySpan + 1} days`}>
            +{daySpan}
          </span>
        )}
      </span>
    </div>
  );
}
