import { PropsWithChildren } from 'react';

import { useIsConnected } from '../../stores/connectionStore';

import style from './ConnectedControls.module.scss';

/** Controls which change the show, disabled while the server cannot hear them */
export default function ConnectedControls({ children }: PropsWithChildren) {
  const isConnected = useIsConnected();

  return (
    <fieldset className={style.controls} disabled={!isConnected}>
      {children}
    </fieldset>
  );
}
