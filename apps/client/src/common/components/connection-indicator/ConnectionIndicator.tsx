import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useShallow } from 'zustand/shallow';

import { useTranslation } from '../../../translation/TranslationProvider';
import { ConnectionStatus, useConnectionStore } from '../../stores/connectionStore';
import { cx } from '../../utils/styleUtils';
import ConnectionDot, { ConnectionNotice } from './ConnectionDot';

import style from './ConnectionIndicator.module.scss';

/** how long we confirm a recovery before getting out of the way */
const recoveryNoticeDuration = 2500;

interface ConnectionIndicatorProps {
  container?: HTMLElement;
}

/**
 * Communicates interruptions to the server connection.
 * Interruptions we expect to recover on their own never reach this point, see the connection store.
 */
export default function ConnectionIndicator({ container = document.body }: ConnectionIndicatorProps) {
  const { getLocalizedString } = useTranslation();
  const { status, recoveredAt } = useConnectionStore(
    useShallow((state) => ({ status: state.status, recoveredAt: state.recoveredAt })),
  );
  const [isRecoveryVisible, setIsRecoveryVisible] = useState(false);

  // keep a recovery on screen long enough to be read
  useEffect(() => {
    if (recoveredAt === null) {
      return;
    }

    setIsRecoveryVisible(true);
    const timeout = setTimeout(() => setIsRecoveryVisible(false), recoveryNoticeDuration);
    return () => clearTimeout(timeout);
  }, [recoveredAt]);

  const notice = getNotice(status, isRecoveryVisible);

  if (notice === null) {
    return null;
  }

  // dialogs render in the body, and would cover a sign which stays inside the app
  return createPortal(
    <div className={cx([style.indicator, notice !== 'reconnecting' && style[notice]])} role='status' aria-live='polite'>
      <ConnectionDot notice={notice} />
      {getLocalizedString(`connection.${notice}`)}
    </div>,
    container,
  );
}

function getNotice(status: ConnectionStatus, isRecoveryVisible: boolean): ConnectionNotice | null {
  switch (status) {
    case ConnectionStatus.Reconnecting:
      return 'reconnecting';
    case ConnectionStatus.Disconnected:
      return 'disconnected';
    case ConnectionStatus.Connected:
      return isRecoveryVisible ? 'recovered' : null;
  }
}
