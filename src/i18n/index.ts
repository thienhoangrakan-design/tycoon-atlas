import { vi, enUS, enGB, fr, it } from './locales-a';
import { es, zh, ja, ko } from './locales-b';
import type { Locale, TranslationDict } from './types';

export * from './types';

export const TRANSLATIONS: Record<Locale, TranslationDict> = {
  vi,
  'en-US': enUS,
  'en-GB': enGB,
  fr,
  it,
  es,
  zh,
  ja,
  ko,
};

export function getDict(locale: Locale): TranslationDict {
  return TRANSLATIONS[locale] ?? vi;
}

export function isVi(locale: Locale): boolean {
  return locale === 'vi';
}
