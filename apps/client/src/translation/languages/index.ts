import { type TranslationObject, langEn } from 'ontime-types';

import { langDa } from './da';
import { langDe } from './de';
import { langEs } from './es';
import { langFi } from './fi';
import { langFr } from './fr';
import { langIt } from './it';
import { langNl } from './nl';
import { langNo } from './no';
import { langPt } from './pt';
import { langZh } from './zh';

/** The languages Ontime ships, by the code used in the settings and URLs. What one does not have is shown in English */
export const languages: Record<string, { name: string; texts: TranslationObject }> = {
  da: { name: 'Dansk', texts: langDa },
  de: { name: 'Deutsch', texts: langDe },
  en: { name: 'English', texts: langEn },
  es: { name: 'Español', texts: langEs },
  fr: { name: 'Français', texts: langFr },
  it: { name: 'Italiano', texts: langIt },
  nl: { name: 'Nederlands', texts: langNl },
  no: { name: 'Norsk', texts: langNo },
  pt: { name: 'Português', texts: langPt },
  fi: { name: 'Suomi', texts: langFi },
  zh: { name: '中文', texts: langZh },
};

/** The one language a project can write itself */
export const customLanguage = 'custom';

export const builtInLanguageOptions = Object.entries(languages).map(([value, { name }]) => ({ value, label: name }));
export const languageOptions = [...builtInLanguageOptions, { value: customLanguage, label: 'Custom' }];
