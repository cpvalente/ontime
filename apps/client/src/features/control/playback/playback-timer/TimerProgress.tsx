import { MaybeNumber } from 'ontime-types';

import { useAnimatedProgress } from '../../../../common/hooks/useAnimatedProgress';
import { useProgressData } from '../../../../common/hooks/useSocket';
import { useRuntimeStore } from '../../../../common/stores/runtime';
import { getProgress } from '../../../../common/utils/getProgress';
import { getTotalTime } from '../../../../views/timer/timer.utils';

import style from './TimerProgress.module.scss';

interface TimerProgressProps {
  hasZones: boolean;
}

export default function TimerProgress({ hasZones }: TimerProgressProps) {
  const { current, duration, eventId, timeWarning, timeDanger } = useProgressData();
  const addedTime = useRuntimeStore((state) => state.timer.addedTime);
  const total = getTotalTime(duration, addedTime);
  const progress = useAnimatedProgress(current, total, eventId);
  // without a warning or danger time, the zone is empty
  const getZoneStart = (timeLeft: MaybeNumber) => (timeLeft === null ? 100 : getProgress(timeLeft, total));
  const showZones = hasZones && eventId !== null;

  return (
    <div className={style.track}>
      {showZones && (
        <>
          <div className={style.warning} style={{ left: `${getZoneStart(timeWarning)}%` }} />
          <div className={style.danger} style={{ left: `${getZoneStart(timeDanger)}%` }} />
        </>
      )}
      <div className={style.elapsed} style={{ width: `${progress}%` }} />
    </div>
  );
}
