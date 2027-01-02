import { getExpectedSchedule, getUpcomingEvents } from 'ontime-utils';
import { useMemo } from 'react';

import { useLoadedRundown } from '../hooks-query/useLoadedRundown';
import type { ExpectedSchedule } from '../utils/expectedSchedule';
import { useExpectedScheduleData } from './useSocket';

/** When the events of the loaded rundown are expected, changes with the offset and not with the clock */
export function useExpectedSchedule(): ExpectedSchedule {
  const {
    data: { entries, flatOrder },
  } = useLoadedRundown();
  const { loadedId, currentDay, playback, absolute, relative } = useExpectedScheduleData();

  return useMemo(() => {
    const upcoming = getUpcomingEvents(entries, flatOrder, loadedId);
    return { currentDay, times: getExpectedSchedule(upcoming, { loadedId, currentDay, playback, absolute, relative }) };
  }, [entries, flatOrder, loadedId, currentDay, playback, absolute, relative]);
}
