// skipcq: JS-C1003 - sentry does not expose itself as an ES Module.
import * as Sentry from '@sentry/react';
import { Component, PropsWithChildren } from 'react';

import { ConnectionStatus, useConnectionStore } from '../../stores/connectionStore';
import { runtimeStore } from '../../stores/runtime';
import { getConnectionState, getReconnectAttempts } from '../../utils/socket';
import { isLoadError } from './errorBoundary.utils';
import ErrorMessage from './ErrorMessage';
import LoadErrorMessage from './LoadErrorMessage';

interface ErrorBoundaryState {
  failure: { error: unknown } | null;
}

export default class ErrorBoundary extends Component<PropsWithChildren, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failure: null };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { failure: { error } };
  }

  componentDidCatch(error: unknown) {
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

    return isLoadError(failure.error) ? <LoadErrorMessage /> : <ErrorMessage>Something went wrong</ErrorMessage>;
  }
}
