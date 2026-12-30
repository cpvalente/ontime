import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';

import { useClientPath } from '../../hooks/useClientPath';
import { useClientStore } from '../../stores/clientStore';
import { ConnectionStatus, useConnectionStore } from '../../stores/connectionStore';
import { recoverInterface } from './errorBoundary.utils';

/**
 * Gets a screen out of a failure to load its code or styles, without someone having to visit it.
 * It reloads the page since the browser, React.lazy and Vite can all hold on to a failed request.
 */
export function useLoadErrorRecovery() {
  // the router is unmounted by the failure, this keeps the screen listening to remote redirects
  useClientPath();

  const location = useLocation();
  const [failedLocation] = useState(location);

  // reload once the server is back
  useEffect(() => {
    const stopStatus = useConnectionStore.subscribe((state, previous) => {
      if (state.status === ConnectionStatus.Connected && previous.status !== ConnectionStatus.Connected) {
        recoverInterface();
      }
    });
    // an interruption too brief to report still gives us a new id
    const stopClient = useClientStore.subscribe((state, previous) => {
      // the first connection of a page is not a recovery: if the file is missing, every reload would get here again
      if (previous.id !== '' && state.id !== previous.id) {
        recoverInterface();
      }
    });
    return () => {
      stopStatus();
      stopClient();
    };
  }, []);

  // reload at the new location
  useEffect(() => {
    if (location !== failedLocation) {
      recoverInterface();
    }
  }, [location, failedLocation]);
}
