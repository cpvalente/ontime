import { useQuery } from '@tanstack/react-query';
import type { TranslationObject } from 'ontime-types';
import { MILLIS_PER_HOUR } from 'ontime-utils';

import { getUserTranslation } from '../../common/api/assets';
import { TRANSLATION } from '../../common/api/constants';

const noTranslations: TranslationObject = {};

/** The texts of the custom language of the loaded project */
export function useCustomTranslation() {
  const { data, status } = useQuery({
    queryKey: TRANSLATION,
    queryFn: ({ signal }) => getUserTranslation({ signal }),
    placeholderData: (previousData, _previousQuery) => previousData,
    staleTime: MILLIS_PER_HOUR,
  });
  return { data: data ?? noTranslations, status };
}
