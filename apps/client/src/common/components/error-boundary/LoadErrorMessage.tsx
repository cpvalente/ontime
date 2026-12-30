import { useIsConnected } from '../../stores/connectionStore';
import ConnectionDot from '../connection-indicator/ConnectionDot';
import ErrorMessage from './ErrorMessage';
import { useLoadErrorRecovery } from './useLoadErrorRecovery';

/** For code or styles which did not load, which recovers by itself once connected */
export default function LoadErrorMessage() {
  useLoadErrorRecovery();
  const isConnected = useIsConnected();

  if (isConnected) {
    return <ErrorMessage>Could not load</ErrorMessage>;
  }

  return (
    <ErrorMessage>
      <ConnectionDot notice='reconnecting' />
      Waiting for the connection
    </ErrorMessage>
  );
}
