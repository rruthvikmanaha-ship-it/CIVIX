import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { AppLanguage, LANGUAGE_OPTIONS, translate, TranslationKey } from '../lib/i18n';

interface I18nContextValue {
  lang: AppLanguage;
  setLang: (next: AppLanguage) => void;
  t: (key: TranslationKey) => string;
}

const STORAGE_KEY = 'civix-lang';
const I18nContext = createContext<I18nContextValue | null>(null);

function getInitialLang(): AppLanguage {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY) as AppLanguage | null;
    if (saved && LANGUAGE_OPTIONS.some((o) => o.code === saved)) return saved;
  } catch {
    // ignore storage read issues
  }
  return 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>(getInitialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore storage write issues
    }
  }, [lang]);

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(next);
  }, []);

  const t = useCallback((key: TranslationKey) => translate(lang, key), [lang]);

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within an I18nProvider');
  return ctx;
}
