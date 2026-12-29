import { PropsWithChildren, createContext, use } from 'react';

import { useExpectedSchedule } from '../hooks/useExpectedSchedule';
import type { ExpectedSchedule } from '../utils/expectedSchedule';

const ExpectedScheduleContext = createContext<ExpectedSchedule | null>(null);

/** Calculates the schedule once for a list, its rows would otherwise each follow the rundown */
export function ExpectedScheduleProvider({ children }: PropsWithChildren) {
  return <ExpectedScheduleContext value={useExpectedSchedule()}>{children}</ExpectedScheduleContext>;
}

export function useProvidedSchedule(): ExpectedSchedule {
  const schedule = use(ExpectedScheduleContext);
  if (schedule === null) {
    throw new Error('useProvidedSchedule() can only be used inside an ExpectedScheduleProvider');
  }
  return schedule;
}
