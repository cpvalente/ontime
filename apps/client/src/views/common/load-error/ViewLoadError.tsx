import { Query, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useTranslation } from '../../../translation/TranslationProvider';
import ViewMessage from '../view-message/ViewMessage';

const autoRetryInterval = 5000;
const isFailed = (query: Query) => query.state.status === 'error';

/**
 * Shown when a view could not fetch its data
 * keeps retrying in the background so the view recovers on its own once the server is reachable
 */
export default function ViewLoadError() {
  const queryClient = useQueryClient();
  const { getLocalizedString } = useTranslation();

  useEffect(() => {
    const interval = setInterval(() => {
      queryClient.refetchQueries({ type: 'active', predicate: isFailed }, { cancelRefetch: false });
    }, autoRetryInterval);
    return () => clearInterval(interval);
  }, [queryClient]);

  return (
    <ViewMessage
      title={getLocalizedString('common.data_error')}
      description={getLocalizedString('common.data_error_hint')}
    />
  );
}
