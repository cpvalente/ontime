import { CustomFields, OntimeEvent } from 'ontime-types';

import {
  getMainTextOption,
  getSecondaryTextOption,
  hidePast,
  getTimeOption,
  getTimeOptionsFromParams,
  TimeOptions,
} from '../../common/components/view-params-editor/common.options';
import { OptionTitle } from '../../common/components/view-params-editor/constants';
import { ViewOption } from '../../common/components/view-params-editor/viewParams.types';
import { useOptionsFromParams } from '../../common/hooks/useOptionsFromParams';
import { isStringBoolean } from '../common/viewUtils';

export const getTimelineOptions = (timeFormat: string, customFields: CustomFields): ViewOption[] => {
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
        hidePast,
        {
          id: 'fixedSize',
          title: 'Fit to screen',
          description: 'Shows all the events at once, without scrolling',
          type: 'boolean',
          defaultValue: false,
        },
        {
          id: 'hideTimeUntil',
          title: 'Hide time until events',
          description: 'Shows only the planned times in the timeline',
          type: 'boolean',
          defaultValue: false,
        },
      ],
    },
  ];
};

type TimelineOptions = {
  mainSource: keyof OntimeEvent | null;
  secondarySource: keyof OntimeEvent | null | 'none';
  hidePast: boolean;
  fixedSize: boolean;
  hideTimeUntil: boolean;
} & TimeOptions;

/**
 * Utility extract the view options from URL Params
 * the names and fallback are manually matched with getTimelineOptions
 */
function getOptionsFromParams(searchParams: URLSearchParams, defaultValues?: URLSearchParams): TimelineOptions {
  // Helper to get value from either source, prioritizing defaultValues
  const getValue = (key: string) => defaultValues?.get(key) ?? searchParams.get(key);

  return {
    mainSource: getValue('main') as keyof OntimeEvent | null,
    secondarySource: getValue('secondary-src') as keyof OntimeEvent | null,
    hidePast: isStringBoolean(getValue('hidePast')),
    fixedSize: isStringBoolean(getValue('fixedSize')),
    hideTimeUntil: isStringBoolean(getValue('hideTimeUntil')),
    timeformat: getTimeOptionsFromParams(searchParams, defaultValues),
  };
}

/**
 * Hook exposes the timeline view options
 */
export function useTimelineOptions(): TimelineOptions {
  return useOptionsFromParams(getOptionsFromParams);
}
