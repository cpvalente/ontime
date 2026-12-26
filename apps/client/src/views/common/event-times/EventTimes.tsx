import ClockTime from '../clock-time/ClockTime';
import { EventTimesData, EventTimeState, getEventTimes } from './eventTimes.utils';

interface EventTimesProps {
  times: EventTimesData;
  showExpected?: boolean;
  startOnly?: boolean;
  classNames: Partial<Record<'replaced' | Exclude<EventTimeState, null>, string>>;
}

/** When an event starts and ends, with the time in the plan crossed out if the event moved */
export default function EventTimes({ times, showExpected = false, startOnly, classNames }: EventTimesProps) {
  const { replaced, start, startState, end, endState } = getEventTimes(times, showExpected);

  return (
    <>
      {replaced !== null && <ClockTime value={replaced} className={classNames.replaced} />}
      <ClockTime value={start} className={startState ? classNames[startState] : undefined} />
      {!startOnly && (
        <>
          →
          <ClockTime value={end} className={endState ? classNames[endState] : undefined} />
        </>
      )}
    </>
  );
}
