import { ErrorBoundary } from '@sentry/react';
import { PropsWithChildren, ReactNode } from 'react';

import ConnectionIndicator from '../../common/components/connection-indicator/ConnectionIndicator';
import useProjectData from '../../common/hooks-query/useProjectData';
import { useIsOnline } from '../../common/hooks/useSocket';
import { cx } from '../../common/utils/styleUtils';
import { ClockOverview } from './composite/TimeElements';

import style from './OverviewHeader.module.scss';

interface OverviewHeaderProps {
  navElements: ReactNode;
  /** the rundown on screen, under the name of the project */
  rundownTitle: ReactNode;
  /** stays in the centre whatever the sides hold */
  modeSwitch: ReactNode;
  /** phones show their own time */
  hideClockOnPhones?: boolean;
  className?: string;
}

/** The first line of the editor and the cuesheet: what is open, its mode, and the time. Children go before the time */
export default function OverviewHeader({
  navElements,
  rundownTitle,
  modeSwitch,
  hideClockOnPhones,
  className,
  children,
}: PropsWithChildren<OverviewHeaderProps>) {
  const isOnline = useIsOnline();
  const { data: projectData } = useProjectData();
  const projectTitle = projectData.title.trim();

  return (
    <div className={cx([style.overview, className])} data-offline={!isOnline || undefined}>
      <ErrorBoundary>
        <div className={style.left}>
          <ConnectionIndicator />
          <div className={style.nav}>{navElements}</div>
          <div className={style.titles}>
            {projectTitle && (
              <div className={style.project} title={projectTitle}>
                {projectTitle}
              </div>
            )}
            {rundownTitle && <div className={style.rundown}>{rundownTitle}</div>}
          </div>
        </div>
        {modeSwitch}
        <div className={style.right}>
          {children}
          <ClockOverview className={cx([style.clock, hideClockOnPhones && style.notOnPhones])} />
        </div>
      </ErrorBoundary>
    </div>
  );
}
