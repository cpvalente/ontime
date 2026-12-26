import { languageOptions } from '../../../translation/languages';
import { OptionTitle } from './constants';
import type { ParamField, ViewOption } from './viewParams.types';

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
    title: 'Clock time format, defaults to value from the Settings',
    description: 'Format for the Time Now field, eg. HH:mm:ss or hh:mm:ss a, see docs for help',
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

export type TimeOptions = {
  timeformat: string | null;
};

/**
 * Helper to get value of 'timeformat' from either source, prioritizing defaultValues
 */
export function getTimeOptionsFromParams(searchParams: URLSearchParams, defaultValues?: URLSearchParams) {
  return defaultValues?.get('timeformat') ?? searchParams.get('timeformat');
}
