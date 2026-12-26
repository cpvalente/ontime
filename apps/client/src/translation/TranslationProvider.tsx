import { type TranslationObject, langEn } from 'ontime-types';
import { PropsWithChildren, createContext, use, useContext, useMemo } from 'react';
import { useSearchParams } from 'react-router';

import { PresetContext } from '../common/context/PresetContext';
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

/**
 * Gives the texts in the language of the view, or in the one of the project
 * A preset keeps its parameters in context, so its view needs a provider of its own
 */
export const TranslationProvider = ({ children }: PropsWithChildren) => {
  const { data: settings } = useSettings();
  const { data: customTexts } = useCustomTranslation();
  const [searchParams] = useSearchParams();
  const maybePreset = use(PresetContext);

  const lang = new URLSearchParams(maybePreset?.search).get('lang') ?? searchParams.get('lang') ?? '';

  const contextValue = useMemo(() => {
    const texts = { ...langEn, ...(getTexts(lang, customTexts) ?? getTexts(settings.language, customTexts)) };
    return { getLocalizedString: (key: TranslationKey) => texts[key] };
  }, [lang, settings.language, customTexts]);

  return <TranslationContext.Provider value={contextValue}>{children}</TranslationContext.Provider>;
};

export const useTranslation = () => useContext(TranslationContext);
