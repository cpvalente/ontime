import type { EntryId, MaybeNumber } from 'ontime-types';

import { useProvidedSchedule } from '../context/ExpectedScheduleContext';
import { useClock } from './useSocket';

/** null for an event which is not expected any more, because it is over or skipped */
export function useTimeUntilExpectedStart(id: EntryId): MaybeNumber {
  const expected = useProvidedSchedule().times.get(id);
  const clock = useClock();
  return expected === undefined ? null : expected.start - clock;
}
