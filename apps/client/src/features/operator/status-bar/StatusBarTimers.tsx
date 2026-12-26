import { useTranslation } from '../../../translation/TranslationProvider';
import { ClockOverview, TimerOverview } from '../../overview/composite/TimeElements';

import style from './StatusBar.module.scss';

export default function StatusBarTimers() {
  const { getLocalizedString } = useTranslation();

  return (
    <div className={style.timers}>
      <TimerOverview
        className={style.runningTimer}
        label={getLocalizedString('common.stage_timer')}
        waitingLabel={getLocalizedString('countdown.to_start')}
      />
      <ClockOverview className={style.timeNow} label={getLocalizedString('common.time_now')} shouldFormat />
    </div>
  );
}
