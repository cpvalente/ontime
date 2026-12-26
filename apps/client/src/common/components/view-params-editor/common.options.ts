import type { CustomFields } from 'ontime-types';

import { languageOptions } from '../../../translation/languages';
import type { SelectOption } from '../select/Select';
import { OptionTitle } from './constants';
import type { ParamField, ViewOption } from './viewParams.types';
import { makeOptionsFromCustomFields } from './viewParams.utils';

/** The TranslationProvider reads it */
export const getLanguageSection = (projectLanguage: string): ViewOption => ({
  title: OptionTitle.Language,
  collapsible: true,
  options: [
    {
      id: 'lang',
      title: 'Language',
      description: 'Stays when you go to another view. Defaults to the value from the Settings',
      type: 'option',
      values: languageOptions,
      defaultValue: projectLanguage,
    },
  ],
});

export const getTimeOption = (timeFormat: string): ParamField => {
  const placeholder = `${timeFormat} (default)`;
  return {
    id: 'timeformat',
    title: 'Time format',
    description: 'How clock times are shown, eg: HH:mm:ss or hh:mm:ss a. Defaults to the value from the Settings',
    type: 'string',
    placeholder,
  };
};

export const hideTimerSeconds: ParamField = {
  id: 'hideTimerSeconds',
  title: 'Hide seconds in timer',
  description: 'Whether to hide seconds in the running timer',
  type: 'boolean',
  defaultValue: false,
};

export const showLeadingZeros: ParamField = {
  id: 'showLeadingZeros',
  title: 'Show leading zeros in timer',
  description: 'Whether to show leading zeros in the running timer',
  type: 'boolean',
  defaultValue: false,
};

/** @param firstOptions what the view offers before the custom fields */
export const getMainTextOption = (
  customFields: CustomFields,
  firstOptions: SelectOption[] = [{ value: 'title', label: 'Title' }],
): ParamField => ({
  id: 'main',
  title: 'Main text',
  description: 'The first line of an event. Shows the title when the chosen field is empty',
  type: 'option',
  values: makeOptionsFromCustomFields(customFields, firstOptions),
  defaultValue: 'title',
});

export const getSecondaryTextOption = (customFields: CustomFields): ParamField => ({
  id: 'secondary-src',
  title: 'Secondary text',
  description: 'The second line of an event',
  type: 'option',
  values: makeOptionsFromCustomFields(customFields, [
    { value: 'none', label: 'None' },
    { value: 'title', label: 'Title' },
    { value: 'note', label: 'Note' },
    { value: 'parent', label: 'Group title' },
  ]),
  defaultValue: 'none',
});

export const hidePast: ParamField = {
  id: 'hidePast',
  title: 'Hide past events',
  description: 'Removes the events which have ended',
  type: 'boolean',
  defaultValue: false,
};

export const showExpected: ParamField = {
  id: 'showExpected',
  title: 'Show expected times',
  description: 'Shows when events will happen if the show is early or late',
  type: 'boolean',
  defaultValue: false,
};

export type TimeOptions = {
  timeformat: string | null;
};

/**
 * Helper to get value of 'timeformat' from either source, prioritizing defaultValues
 */
export function getTimeOptionsFromParams(searchParams: URLSearchParams, defaultValues?: URLSearchParams) {
  return defaultValues?.get('timeformat') ?? searchParams.get('timeformat');
}
