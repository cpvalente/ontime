import { PropsWithChildren, useCallback, useContext } from 'react';

import { isLocalhost } from '../../../externals';
import { useTranslation } from '../../../translation/TranslationProvider';
import Loader from '../../../views/common/loader/Loader';
import { AppContext } from '../../context/AppContext';
import EmptyPage from '../state/EmptyPage';
import PinPage from './PinPage';

interface ProtectRouteProps {
  permission: 'editor' | 'operator';
}

export default function ProtectRoute({ permission, children }: PropsWithChildren<ProtectRouteProps>) {
  const { editorAccess, operatorAccess, validate } = useContext(AppContext);
  const { getLocalizedString } = useTranslation();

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
    return <EmptyPage variant='error' text={getLocalizedString('common.data_error')} />;
  }

  return <PinPage permission={permission} handleValidation={handleValidation} />;
}
