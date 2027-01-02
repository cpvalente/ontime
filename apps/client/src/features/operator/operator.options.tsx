import { CustomFields, EntryId, OntimeEvent } from 'ontime-types';

import {
  getMainTextOption,
  getSecondaryTextOption,
  hidePast,
  getTimeOption,
} from '../../common/components/view-params-editor/common.options';
import { OptionTitle } from '../../common/components/view-params-editor/constants';
import { ViewOption } from '../../common/components/view-params-editor/viewParams.types';
import { makeCustomFieldSelectOptions } from '../../common/components/view-params-editor/viewParams.utils';
import { useOptionsFromParams } from '../../common/hooks/useOptionsFromParams';
import { isStringBoolean } from '../../views/common/viewUtils';

export const getOperatorOptions = (customFields: CustomFields, timeFormat: string): ViewOption[] => {
  const customFieldSelect = makeCustomFieldSelectOptions(customFields);

  return [
    { title: OptionTitle.ClockOptions, collapsible: true, options: [getTimeOption(timeFormat)] },
    {
      title: OptionTitle.DataSources,
      collapsible: true,
      options: [
        getMainTextOption(customFields, [
          { value: 'none', label: 'None' },
          { value: 'title', label: 'Title' },
          { value: 'note', label: 'Note' },
        ]),
        getSecondaryTextOption(customFields),
        {
          id: 'subscribe',
          title: 'Show custom fields',
          description: 'Choose custom fields to show on each event',
          type: 'multi-option',
          values: customFieldSelect,
        },
        {
          id: 'shouldEdit',
          title: 'Edit custom fields',
          description: 'Press and hold an event to edit the custom fields it shows',
          type: 'boolean',
          defaultValue: false,
        },
      ],
    },
    {
      title: OptionTitle.ElementVisibility,
      collapsible: true,
      options: [
        hidePast,
        {
          id: 'showStart',
          title: 'Show start',
          description: 'Shows when an event is expected to start, before the title',
          type: 'boolean',
          defaultValue: false,
        },
      ],
    },
  ];
};

type OperatorOptions = {
  mainSource: keyof OntimeEvent | null;
  secondarySource: keyof OntimeEvent | null;
  subscribe: string[];
  shouldEdit: boolean;
  hidePast: boolean;
  showStart: boolean;
};

/**
 * Utility extract the view options from URL Params
 * the names and fallback are manually matched with timerOptions
 */
function getOptionsFromParams(searchParams: URLSearchParams, defaultValues?: URLSearchParams): OperatorOptions {
  // Helper to get value from either source, prioritizing defaultValues
  const getValue = (key: string) => defaultValues?.get(key) ?? searchParams.get(key);

  // Helper to get array values from either source
  const getArrayValues = (key: string): EntryId[] => {
    if (defaultValues?.has(key)) {
      return defaultValues.getAll(key) as EntryId[];
    }
    return searchParams.getAll(key) as EntryId[];
  };

  // we manually make an object that matches the key above
  return {
    mainSource: getValue('main') as keyof OntimeEvent | null,
    secondarySource: getValue('secondary-src') as keyof OntimeEvent | null,
    subscribe: getArrayValues('subscribe'),
    shouldEdit: isStringBoolean(getValue('shouldEdit')),
    hidePast: isStringBoolean(getValue('hidePast')),
    showStart: isStringBoolean(getValue('showStart')),
  };
}

/**
 * Hook exposes the operator view options
 */
export function useOperatorOptions(): OperatorOptions {
  return useOptionsFromParams(getOptionsFromParams);
}
