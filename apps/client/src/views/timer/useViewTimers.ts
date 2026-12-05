import type { TimerType } from 'ontime-types';

import { useTimerSocket } from '../../common/hooks/useSocket';
import { resolveViewTimers } from './timer.utils';

/**
 * The timers a timer view shows, shared by the Timer view and its PiP preview so the two stay in step
 */
export function useViewTimers(timerTypeOverride?: TimerType) {
  const { eventNow, message, time, timerTypeNow, countToEndNow, groupTimer, groupTimerType, groupId } =
    useTimerSocket();
  return resolveViewTimers(
    { time, timerType: timerTypeNow, countToEnd: countToEndNow, id: eventNow?.id ?? null },
    { timer: groupTimer, timerType: groupTimerType, id: groupId },
    message.timer.secondarySource,
    timerTypeOverride,
  );
}
