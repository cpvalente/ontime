import { isPlaybackActive } from 'ontime-utils';
import { ReactNode, useState } from 'react';

import { usePlayback } from '../../hooks/useSocket';
import ConfirmDialog from './ConfirmDialog';

interface StopTimerRequest {
  title: string;
  confirmLabel: string;
  /** what is about to happen, the dialog adds that the timer stops */
  body: ReactNode;
  action: () => void;
}

/**
 * Loading a project or a rundown stops the timer, so it asks first while one is running
 */
export function useStopTimerConfirm() {
  const isTimerActive = isPlaybackActive(usePlayback());
  const [request, setRequest] = useState<StopTimerRequest | null>(null);

  const confirmStop = (newRequest: StopTimerRequest) => {
    if (isTimerActive) {
      setRequest(newRequest);
    } else {
      newRequest.action();
    }
  };

  const stopTimerDialog = request && (
    <ConfirmDialog
      isOpen
      title={request.title}
      confirmLabel={request.confirmLabel}
      variant='primary'
      onClose={() => setRequest(null)}
      onConfirm={() => {
        setRequest(null);
        request.action();
      }}
    >
      {request.body} The running timer will stop.
    </ConfirmDialog>
  );

  return { confirmStop, stopTimerDialog };
}
