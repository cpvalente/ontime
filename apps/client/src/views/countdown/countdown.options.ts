import { CustomFields, EntryId, OntimeEvent } from 'ontime-types';

import {
  getMainTextOption,
  getSecondaryTextOption,
  hidePast,
  showExpected,
  getTimeOption,
  getTimeOptionsFromParams,
  TimeOptions,
} from '../../common/components/view-params-editor/common.options';
import { OptionTitle } from '../../common/components/view-params-editor/constants';
import { ViewOption } from '../../common/components/view-params-editor/viewParams.types';
import { useOptionsFromParams } from '../../common/hooks/useOptionsFromParams';
import { isStringBoolean } from '../common/viewUtils';

export const getCountdownOptions = (
  timeFormat: string,
  customFields: CustomFields,
  persistedSubscriptions: EntryId[],
): ViewOption[] => {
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
      options: [hidePast, showExpected],
    },
    {
      title: OptionTitle.Hidden,
      options: [
        {
          id: 'sub',
          title: 'Event subscription',
          description: 'The events and groups to follow',
          values: persistedSubscriptions,
          type: 'persist',
        },
      ],
    },
  ];
};

type CountdownOptions = {
  subscriptions: EntryId[];
  /** a locked preset has chosen what to show, a selection in the URL would do nothing */
  canChoose: boolean;
  mainSource: keyof OntimeEvent | null;
  secondarySource: keyof OntimeEvent | null;
  showExpected: boolean;
  hidePast: boolean;
} & TimeOptions;

/**
 * Utility extract the view options from URL Params
 * the names and fallback are manually matched with timerOptions
 */
export function getCountdownOptionsFromParams(
  searchParams: URLSearchParams,
  defaultValues?: URLSearchParams,
): CountdownOptions {
  // Helper to get single value from either source, prioritizing defaultValues
  const getValue = (key: string) => defaultValues?.get(key) ?? searchParams.get(key);

  // Helper to get array values from either source
  const getArrayValues = (key: string): EntryId[] => {
    if (defaultValues?.has(key)) {
      return defaultValues.getAll(key) as EntryId[];
    }
    return searchParams.getAll(key) as EntryId[];
  };

  return {
    subscriptions: getArrayValues('sub'),
    canChoose: !defaultValues?.has('sub'),
    mainSource: getValue('main') as keyof OntimeEvent | null,
    secondarySource: getValue('secondary-src') as keyof OntimeEvent | null,
    showExpected: isStringBoolean(getValue('showExpected')),
    hidePast: isStringBoolean(getValue('hidePast')),
    timeformat: getTimeOptionsFromParams(searchParams, defaultValues),
  };
}

/**
 * Hook exposes the countdown view options
 */
export function useCountdownOptions(): CountdownOptions {
  return useOptionsFromParams(getCountdownOptionsFromParams);
}
