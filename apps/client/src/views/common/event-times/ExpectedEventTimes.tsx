import { ComponentProps } from 'react';

import { useProvidedSchedule } from '../../../common/context/ExpectedScheduleContext';
import { EventStatus } from '../../../common/utils/eventStatus';
import EventTimes from './EventTimes';
import { ScheduledEvent, getExpectedTimes } from './eventTimes.utils';

interface ExpectedEventTimesProps extends Omit<ComponentProps<typeof EventTimes>, 'times' | 'showExpected'> {
  event: ScheduledEvent;
  status: EventStatus;
}

/** Isolated because it renders with the offset, which moves every second in overtime and while paused */
export default function ExpectedEventTimes({ event, status, ...elementProps }: ExpectedEventTimesProps) {
  const schedule = useProvidedSchedule();
  return <EventTimes {...elementProps} times={getExpectedTimes(event, schedule, status)} showExpected />;
}
