import { PropsWithChildren } from 'react';

import useSettings from '../../common/hooks-query/useSettings';
import { cx } from '../../common/utils/styleUtils';
import RundownSummary from './rundown-header/RundownSummary';

import style from './RundownColumns.module.scss';

interface RundownColumnsProps {
  showSummary?: boolean;
  className?: string;
}

/** The list and the table both show the summary through this, so it stays in place when switching between them */
export default function RundownColumns({ showSummary, className, children }: PropsWithChildren<RundownColumnsProps>) {
  const { timeFormat } = useSettings().data;
  const isExtracted = window.location.pathname.includes('/rundown');

  return (
    <div className={style.scrollX}>
      <div
        className={cx([
          style.columns,
          timeFormat === '12' && style.twelveHour,
          isExtracted && style.timeUntil,
          className,
        ])}
      >
        {showSummary && (
          <div className={style.heading}>
            <RundownSummary inColumns />
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
