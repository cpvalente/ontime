import { TimerType } from 'ontime-types';

import { useMessagePreview } from '../../../common/hooks/useSocket';

const timerTypeLabel: Record<TimerType, string> = {
  [TimerType.CountDown]: 'Count down',
  [TimerType.CountUp]: 'Count up',
  [TimerType.Clock]: 'Clock',
  [TimerType.None]: 'No timer',
};

/** The type of timer the screens show, in words */
export default function TimerPreviewType() {
  const { countToEnd, timerType } = useMessagePreview();

  if (!timerType) return null;

  return (
    <span>
      {timerTypeLabel[timerType]}
      {countToEnd && ' to end'}
    </span>
  );
}
