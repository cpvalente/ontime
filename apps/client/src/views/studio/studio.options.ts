import { CustomFields, OntimeEvent } from 'ontime-types';

import {
  getMainTextOption,
  getSecondaryTextOption,
  getTimeOption,
  getTimeOptionsFromParams,
  TimeOptions,
} from '../../common/components/view-params-editor/common.options';
import { OptionTitle } from '../../common/components/view-params-editor/constants';
import { ViewOption } from '../../common/components/view-params-editor/viewParams.types';
import { useOptionsFromParams } from '../../common/hooks/useOptionsFromParams';
import { isStringBoolean } from '../common/viewUtils';

export const getStudioOptions = (timeFormat: string, customFields: CustomFields): ViewOption[] => {
  return [
    { title: OptionTitle.ClockOptions, collapsible: true, options: [getTimeOption(timeFormat)] },
    {
      title: OptionTitle.DataSources,
      collapsible: true,
      options: [getMainTextOption(customFields), getSecondaryTextOption(customFields)],
    },
    {
      title: OptionTitle.ElementVisibility,
      collapsible: true,
      options: [
        {
          id: 'hideCards',
          title: 'Show only the clock',
          description: 'Hides the cards with the timers and the messages',
          type: 'boolean',
          defaultValue: false,
        },
      ],
    },
  ];
};

type StudioOptions = {
  mainSource: keyof OntimeEvent | null;
  secondarySource: keyof OntimeEvent | null | 'none';
  hideCards: boolean;
} & TimeOptions;

/**
 * Utility extract the view options from URL Params
 * the names and fallback are manually matched with getStudioOptions
 */
function getOptionsFromParams(searchParams: URLSearchParams, defaultValues?: URLSearchParams): StudioOptions {
  // Helper to get value from either source, prioritizing defaultValues
  const getValue = (key: string) => defaultValues?.get(key) ?? searchParams.get(key);

  return {
    mainSource: getValue('main') as keyof OntimeEvent | null,
    secondarySource: getValue('secondary-src') as keyof OntimeEvent | null,
    hideCards: isStringBoolean(getValue('hideCards')),
    timeformat: getTimeOptionsFromParams(searchParams, defaultValues),
  };
}

/**
 * Hook exposes the backstage view options
 */
export function useStudioOptions(): StudioOptions {
  return useOptionsFromParams(getOptionsFromParams);
}
