import { PropsWithChildren, useCallback, useContext } from 'react';

import { isLocalhost } from '../../../externals';
import ViewLoadError from '../../../views/common/load-error/ViewLoadError';
import Loader from '../../../views/common/loader/Loader';
import { AppContext } from '../../context/AppContext';
import PinPage from './PinPage';

interface ProtectRouteProps {
  permission: 'editor' | 'operator';
}

export default function ProtectRoute({ permission, children }: PropsWithChildren<ProtectRouteProps>) {
  const { editorAccess, operatorAccess, validate } = useContext(AppContext);

  const handleValidation = useCallback(
    (pin: string) => {
      return validate(pin, permission);
    },
    [permission, validate],
  );

  const access = permission === 'editor' ? editorAccess : operatorAccess;

  if (isLocalhost || access === 'granted') {
    // eslint-disable-next-line react/jsx-no-useless-fragment -- trying to make typescript happy
    return <>{children}</>;
  }

  if (access === 'pending') {
    return <Loader />;
  }

  if (access === 'error') {
    return <ViewLoadError />;
  }

  return <PinPage permission={permission} handleValidation={handleValidation} />;
}
