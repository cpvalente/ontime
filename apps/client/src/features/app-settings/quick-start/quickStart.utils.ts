import type { QuickStartData, Settings } from 'ontime-types';

import { builtInLanguageOptions } from '../../../translation/languages';

const quickStartDefaults: QuickStartData = {
  project: {
    title: '',
  },
  settings: {
    timeFormat: '24',
    language: 'en',
  },
  rundown: {
    title: '',
  },
};

/**
 * A new project starts with the time format and language of the loaded one, which are likely right for the user
 * Custom texts belong to the project they were written in, so that language is not carried over
 */
export function getQuickStartDefaults({
  timeFormat,
  language,
}: Pick<Settings, 'timeFormat' | 'language'>): QuickStartData {
  const isBuiltIn = builtInLanguageOptions.some(({ value }) => value === language);
  return {
    ...quickStartDefaults,
    settings: { timeFormat, language: isBuiltIn ? language : quickStartDefaults.settings.language },
  };
}
