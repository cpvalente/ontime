import { OntimeEvent } from 'ontime-types';
import { getDelayedEnd } from 'ontime-utils';

import { useExpectedScheduleData } from '../../../common/hooks/useSocket';
import { getOffsetState } from '../../../common/utils/offset';
import { ExtendedEntry } from '../../../common/utils/rundownMetadata';
import { cx } from '../../../common/utils/styleUtils';
import { formatTime, getExpectedScheduleTimes, normaliseWallClock } from '../../../common/utils/time';
import SuperscriptPeriod from '../superscript-time/SuperscriptPeriod';
import { useScheduleOptions } from './schedule.options';

import './Schedule.scss';

const formatOptions = {
  format12: 'h:mm a',
  format24: 'HH:mm',
};

type ScheduleItemProps = Pick<
  ExtendedEntry<OntimeEvent>,
  | 'timeStart'
  | 'dayOffset'
  | 'delay'
  | 'totalGap'
  | 'overlapPush'
  | 'isLinkedToLoaded'
  | 'isLoaded'
  | 'countToEnd'
  | 'duration'
  | 'colour'
  | 'skip'
  | 'title'
  | 'timeEnd'
  | 'cue'
>;

export default function ScheduleItem({
  timeStart,
  dayOffset,
  delay,
  totalGap,
  overlapPush,
  isLinkedToLoaded,
  isLoaded,
  countToEnd,
  colour,
  duration,
  skip,
  title,
  timeEnd,
  cue,
}: ScheduleItemProps) {
  const { showExpected } = useScheduleOptions();

  return (
    <li className={cx(['entry', skip && 'entry--skip'])} data-testid={cue}>
      <div className='entry-times'>
        {showExpected ? (
          <ExpectedScheduleItem
            timeStart={timeStart}
            dayOffset={dayOffset}
            delay={delay}
            totalGap={totalGap}
            overlapPush={overlapPush}
            isLinkedToLoaded={isLinkedToLoaded}
            isLoaded={isLoaded}
            countToEnd={countToEnd}
            duration={duration}
            colour={colour}
          />
        ) : delay > 0 ? (
          <DelayedScheduleItem
            timeStart={timeStart}
            delay={delay}
            colour={colour}
            timeEnd={timeEnd}
            countToEnd={countToEnd}
          />
        ) : (
          <PlannedScheduleItem timeStart={timeStart} timeEnd={timeEnd} colour={colour} />
        )}
      </div>
      <div className='entry-title'>{title}</div>
    </li>
  );
}

function PlannedScheduleItem({
  timeStart,
  timeEnd,
  colour,
}: Pick<ScheduleItemProps, 'timeStart' | 'timeEnd' | 'colour'>) {
  const start = formatTime(timeStart, formatOptions);
  const end = formatTime(timeEnd, formatOptions);

  return (
    <>
      <span className='entry-colour' style={{ backgroundColor: colour }} />
      <SuperscriptPeriod time={start} />
      →
      <SuperscriptPeriod time={end} />
    </>
  );
}

function DelayedScheduleItem({
  timeStart,
  timeEnd,
  colour,
  delay,
  countToEnd,
}: Pick<ScheduleItemProps, 'timeStart' | 'timeEnd' | 'colour' | 'delay' | 'countToEnd'>) {
  const start = formatTime(timeStart, formatOptions);
  const end = formatTime(timeEnd, formatOptions);
  const delayedStart = formatTime(normaliseWallClock(timeStart + delay), formatOptions);
  const delayedEnd = formatTime(normaliseWallClock(getDelayedEnd({ timeEnd, delay, countToEnd })), formatOptions);

  return (
    <>
      <span className='entry-times--delayed'>
        <span className='entry-colour' style={{ backgroundColor: colour }} />
        <SuperscriptPeriod time={start} />
        →
        <SuperscriptPeriod time={end} />
      </span>
      <span className='entry-times--delay'>
        <SuperscriptPeriod time={delayedStart} />
        →
        <SuperscriptPeriod time={delayedEnd} />
      </span>
    </>
  );
}

function ExpectedScheduleItem({
  timeStart,
  dayOffset,
  delay,
  totalGap,
  overlapPush,
  isLinkedToLoaded,
  isLoaded,
  countToEnd,
  colour,
  duration,
}: Omit<ScheduleItemProps, 'timeEnd' | 'cue' | 'skip' | 'title'>) {
  const expectedStartData = useExpectedScheduleData();
  const { expectedStart, expectedEnd, plannedStart, plannedEnd } = getExpectedScheduleTimes(
    {
      timeStart,
      dayOffset,
      delay,
      totalGap,
      overlapPush,
      isLinkedToLoaded,
      isLoaded,
      countToEnd,
      duration,
    },
    expectedStartData,
  );

  return (
    <>
      <span className='entry-colour' style={{ backgroundColor: colour }} />
      <ExpectedTime expectedTime={expectedStart} plannedTime={plannedStart} />
      →
      <ExpectedTime expectedTime={expectedEnd} plannedTime={plannedEnd} />
    </>
  );
}

interface ExpectedTimeProps {
  expectedTime: number;
  plannedTime: number;
}

function ExpectedTime({ expectedTime, plannedTime }: ExpectedTimeProps) {
  const timeDisplay = formatTime(normaliseWallClock(expectedTime));
  const expectedState = getOffsetState(expectedTime - plannedTime);
  return <SuperscriptPeriod className={`entry-times--${expectedState}`} time={timeDisplay} />;
}
