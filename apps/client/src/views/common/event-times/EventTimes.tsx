import { cx } from '../../../common/utils/styleUtils';
import { useTranslation } from '../../../translation/TranslationProvider';
import ClockTime from '../clock-time/ClockTime';
import { EventTimesData, EventTimeState, getEventTimes } from './eventTimes.utils';

import './EventTimes.scss';

interface EventTimesProps {
  times: EventTimesData;
  showExpected?: boolean;
  startOnly?: boolean;
  hidePlanned?: boolean;
  classNames: Partial<Record<'planned' | Exclude<EventTimeState, null>, string>>;
}

/** When an event starts and ends, followed by the time in the plan if the event moved */
export default function EventTimes({
  times,
  showExpected = false,
  startOnly,
  hidePlanned,
  classNames,
}: EventTimesProps) {
  const { planned, start, startState, end, endState } = getEventTimes(times, showExpected);

  return (
    <>
      <ClockTime value={start} className={startState ? classNames[startState] : undefined} />
      {!startOnly && (
        <>
          →
          <ClockTime value={end} className={endState ? classNames[endState] : undefined} />
        </>
      )}
      {planned !== null && !hidePlanned && <PlannedTime value={planned} className={classNames.planned} />}
    </>
  );
}

function PlannedTime({ value, className }: { value: number; className?: string }) {
  const { getLocalizedString } = useTranslation();
  const [before, after] = getLocalizedString('schedule.planned').split('{time}');

  return (
    <span className={cx(['planned-time', className])}>
      {before}
      <ClockTime value={value} />
      {after}
    </span>
  );
}
