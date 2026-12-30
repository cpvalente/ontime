// skipcq: JS-C1003 - sentry does not expose itself as an ES Module.
import * as Sentry from '@sentry/react';
import { Component, ErrorInfo, PropsWithChildren } from 'react';

import { getIsNavigationLocked } from '../../../externals';
import { ConnectionStatus, useConnectionStore } from '../../stores/connectionStore';
import { runtimeStore } from '../../stores/runtime';
import { getConnectionState, getReconnectAttempts } from '../../utils/socket';
import { isLoadError, sendReport } from './errorBoundary.utils';
import ErrorMessage from './ErrorMessage';
import LoadErrorMessage from './LoadErrorMessage';

interface ErrorBoundaryState {
  failure: { error: unknown } | null;
}

export default class ErrorBoundary extends Component<PropsWithChildren, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failure: null };
  reportContent = '';

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { failure: { error } };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    this.reportContent = `${error} ${info.componentStack}`;

    if (useConnectionStore.getState().status !== ConnectionStatus.Connected) {
      return;
    }

    Sentry.withScope((scope) => {
      scope.setExtras({
        error,
        store: runtimeStore.getState(),
        hasSocket: { hasConnected: getConnectionState(), reconnectAttempts: getReconnectAttempts() },
      });
      Sentry.captureException(error);
    });
  }

  render() {
    const { failure } = this.state;
    if (!failure) {
      return this.props.children;
    }

    // whoever is at a locked screen is not the one to report it
    const report = getIsNavigationLocked() ? undefined : () => sendReport(this.reportContent);

    if (isLoadError(failure.error)) {
      return <LoadErrorMessage onReport={report} />;
    }
    return <ErrorMessage onReport={report}>Something went wrong</ErrorMessage>;
  }
}
