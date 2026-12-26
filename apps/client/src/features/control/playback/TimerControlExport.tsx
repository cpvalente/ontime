import { memo } from 'react';

import ErrorBoundary from '../../../common/components/error-boundary/ErrorBoundary';
import ViewNavigationMenu from '../../../common/components/navigation-menu/ViewNavigationMenu';
import ProtectRoute from '../../../common/components/protect-route/ProtectRoute';
import { getIsNavigationLocked } from '../../../externals';
import AuxTimers from './aux-timer/AuxTimers';
import PlaybackControl from './PlaybackControl';

import style from './TimerControlExport.module.scss';

export default memo(TimerControlExport);
function TimerControlExport() {
  const isExtracted = window.location.pathname.includes('/timercontrol');

  if (!isExtracted) {
    return (
      <div className={style.embedded} data-testid='panel-timer-control'>
        <ErrorBoundary>
          <PlaybackControl />
        </ErrorBoundary>
      </div>
    );
  }

  return (
    <ProtectRoute permission='editor'>
      <div className={style.extracted} data-testid='panel-timer-control'>
        <ViewNavigationMenu suppressSettings isNavigationLocked={getIsNavigationLocked()} />
        <ErrorBoundary>
          <PlaybackControl />
          <AuxTimers />
        </ErrorBoundary>
      </div>
    </ProtectRoute>
  );
}
