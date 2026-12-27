import { memo } from 'react';

import ErrorBoundary from '../../../common/components/error-boundary/ErrorBoundary';
import ViewNavigationMenu from '../../../common/components/navigation-menu/ViewNavigationMenu';
import ProtectRoute from '../../../common/components/protect-route/ProtectRoute';
import { getIsNavigationLocked } from '../../../externals';
import PipWindow from '../../../views/editor/pip-timer/PipWindow';
import AuxTimers from '../playback/aux-timer/AuxTimers';
import MessageControl from './MessageControl';

import style from './MessageControlExport.module.scss';

export default memo(MessageControlExport);
function MessageControlExport() {
  const isExtracted = window.location.pathname.includes('/messagecontrol');

  if (!isExtracted) {
    return (
      <div data-testid='panel-messages-control'>
        <ErrorBoundary>
          <MessageControl isExtracted={false} />
          <AuxTimers />
        </ErrorBoundary>
      </div>
    );
  }

  return (
    <ProtectRoute permission='editor'>
      <div className={style.extracted} data-testid='panel-messages-control'>
        <ViewNavigationMenu suppressSettings isNavigationLocked={getIsNavigationLocked()} />
        <ErrorBoundary>
          <MessageControl isExtracted />
        </ErrorBoundary>
        <PipWindow />
      </div>
    </ProtectRoute>
  );
}
