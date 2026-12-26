import { useAutoTickingClock } from '../../../common/stores/clockStore';
import { formatTime } from '../../../common/utils/time';
import { useTranslation } from '../../../translation/TranslationProvider';
import SuperscriptTime from '../superscript-time/SuperscriptTime';

interface ViewClockProps {
  className?: string;
}

/** The time now, isolated from its view because it renders every second */
export default function ViewClock({ className = 'time' }: ViewClockProps) {
  const { getLocalizedString } = useTranslation();
  const clock = useAutoTickingClock();

  return (
    <div className='clock-container'>
      <div className='label'>{getLocalizedString('common.time_now')}</div>
      <SuperscriptTime time={formatTime(clock)} className={className} />
    </div>
  );
}
