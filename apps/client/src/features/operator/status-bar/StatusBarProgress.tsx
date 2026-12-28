import MultiPartProgressBar from '../../../common/components/multi-part-progress-bar/MultiPartProgressBar';
import { useProgressData } from '../../../common/hooks/useSocket';
import { useRuntimeStore } from '../../../common/stores/runtime';
import { getTotalTime } from '../../../views/common/viewUtils';

import styles from './StatusBar.module.scss';

export default function StatusBarProgress() {
  const { current, duration, eventId, timeWarning, timeDanger } = useProgressData();
  const addedTime = useRuntimeStore((state) => state.timer.addedTime);

  return (
    <MultiPartProgressBar
      now={current}
      complete={getTotalTime(duration, addedTime)}
      eventId={eventId}
      warning={timeWarning}
      danger={timeDanger}
      className={styles.progressOverride}
      ignoreCssOverride
    />
  );
}
