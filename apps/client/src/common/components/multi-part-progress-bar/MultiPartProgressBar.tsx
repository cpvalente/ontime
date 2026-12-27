import { MaybeNumber } from 'ontime-types';

import { useAnimatedProgress } from '../../hooks/useAnimatedProgress';
import { getProgress } from '../../utils/getProgress';
import { cx } from '../../utils/styleUtils';

import './MultiPartProgressBar.scss';

interface MultiPartProgressBar {
  now: MaybeNumber;
  complete: MaybeNumber;
  eventId?: string | null;
  warning?: MaybeNumber;
  danger?: MaybeNumber;
  hidden?: boolean;
  hideOvertime?: boolean;
  ignoreCssOverride?: boolean;
  className?: string;
}

export default function MultiPartProgressBar({
  now,
  complete,
  eventId,
  warning,
  danger,
  hidden,
  hideOvertime,
  ignoreCssOverride,
  className = '',
}: MultiPartProgressBar) {
  const percentRemaining = 100 - useAnimatedProgress(now, complete, eventId);
  const dangerWidth = danger ? 100 - getProgress(danger, complete) : 0;
  // a warning which starts after the danger has no part of its own
  const warningWidth = warning ? Math.max(0, 100 - dangerWidth - getProgress(warning, complete)) : 0;
  const isOvertime = now !== null && now < 0;
  const showOvertime = isOvertime && !hideOvertime;

  return (
    <div
      className={cx([
        'multiprogress-bar',
        hidden && 'multiprogress-bar--hidden',
        ignoreCssOverride && 'multiprogress-bar--ignore-css-override',
        className,
      ])}
    >
      {now !== null && (
        <>
          <div className={cx(['multiprogress-bar__bg', showOvertime && 'multiprogress-bar__bg--overtime'])}>
            <div className='multiprogress-bar__bg-normal' />
            <div className='multiprogress-bar__bg-warning' style={{ width: `${warningWidth}%` }} />
            <div
              className={cx(['multiprogress-bar__bg-danger', showOvertime && 'multiprogress-bar__bg-danger--overtime'])}
              style={{ width: `${dangerWidth}%` }}
            />
          </div>
          <div className='multiprogress-bar__indicator'>
            <div className='multiprogress-bar__indicator-bar' style={{ width: `${percentRemaining}%` }} />
          </div>
        </>
      )}
    </div>
  );
}
