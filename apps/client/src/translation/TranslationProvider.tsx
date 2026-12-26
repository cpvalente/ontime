import { type TranslationObject, langEn } from 'ontime-types';
import { PropsWithChildren, createContext, useContext, useMemo } from 'react';

import { useCustomTranslation } from '../common/hooks-query/useCustomTranslation';
import useSettings from '../common/hooks-query/useSettings';
import { customLanguage, languages } from './languages';

export type TranslationKey = keyof typeof langEn;

interface TranslationContextValue {
  getLocalizedString: (key: TranslationKey) => string;
}

const TranslationContext = createContext<TranslationContextValue>({
  getLocalizedString: (key) => langEn[key],
});

/** The texts of a language, or undefined when there is no such language */
function getTexts(language: string, customTexts: TranslationObject): TranslationObject | undefined {
  if (language === customLanguage) return customTexts;
  return Object.hasOwn(languages, language) ? languages[language].texts : undefined;
}

/** Gives the texts in the language of the project */
export const TranslationProvider = ({ children }: PropsWithChildren) => {
  const { data: settings } = useSettings();
  const { data: customTexts } = useCustomTranslation();

  const contextValue = useMemo(() => {
    const texts = { ...langEn, ...getTexts(settings.language, customTexts) };
    return { getLocalizedString: (key: TranslationKey) => texts[key] };
  }, [settings.language, customTexts]);

  return <TranslationContext.Provider value={contextValue}>{children}</TranslationContext.Provider>;
};

export const useTranslation = () => useContext(TranslationContext);
