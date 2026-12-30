import { useIsConnected } from '../../stores/connectionStore';
import ConnectionDot from '../connection-indicator/ConnectionDot';
import ErrorMessage from './ErrorMessage';
import { useLoadErrorRecovery } from './useLoadErrorRecovery';

interface LoadErrorMessageProps {
  onReport?: () => void;
}

/** For code or styles which did not load: without a connection there is nothing to report, only to wait for */
export default function LoadErrorMessage({ onReport }: LoadErrorMessageProps) {
  useLoadErrorRecovery();
  const isConnected = useIsConnected();

  if (isConnected) {
    return <ErrorMessage onReport={onReport}>Could not load</ErrorMessage>;
  }

  return (
    <ErrorMessage>
      <ConnectionDot notice='reconnecting' />
      Waiting for the connection
    </ErrorMessage>
  );
}
