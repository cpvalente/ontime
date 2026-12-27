import { getTotalTime } from '../../../views/common/viewUtils';
import { useProgressData } from '../../hooks/useSocket';
import { useRuntimeStore } from '../../stores/runtime';
import MultiPartProgressBar from '../multi-part-progress-bar/MultiPartProgressBar';

import style from './TimerProgress.module.scss';

interface TimerProgressProps {
  /** draws when the warning and the danger time start */
  hasZones: boolean;
}

/** How much of the running event has passed, with its added time */
export default function TimerProgress({ hasZones }: TimerProgressProps) {
  const { current, duration, eventId, timeWarning, timeDanger } = useProgressData();
  const addedTime = useRuntimeStore((state) => state.timer.addedTime);

  return (
    <div className={style.track}>
      <MultiPartProgressBar
        now={current}
        complete={getTotalTime(duration, addedTime)}
        eventId={eventId}
        warning={hasZones ? timeWarning : null}
        danger={hasZones ? timeDanger : null}
        className={style.bar}
        ignoreCssOverride
      />
    </div>
  );
}
