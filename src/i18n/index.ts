// Site strings. English is written by hand; the other languages are
// machine-generated translations and are labeled as such on the site.
import en from './en.json';
import de from './de.json';
import es from './es.json';
import pt from './pt.json';
import fr from './fr.json';

export const LANGS = [
  { code: 'en', label: 'English' },
  { code: 'de', label: 'Deutsch' },
  { code: 'es', label: 'Español' },
  { code: 'pt', label: 'Português' },
  { code: 'fr', label: 'Français' },
] as const;

export type Lang = (typeof LANGS)[number]['code'];
export type StringKey = keyof typeof en;

const STRINGS: Record<Lang, Partial<Record<StringKey, string>>> = { en, de, es, pt, fr };

export function t(lang: Lang, key: StringKey): string {
  return STRINGS[lang]?.[key] || en[key] || key;
}

export function isLang(value: string | undefined): value is Lang {
  return LANGS.some(l => l.code === value);
}

/** Path prefix for a language: English lives at the root */
export function langPrefix(lang: Lang): string {
  return lang === 'en' ? '' : `/${lang}`;
}

/** The same page in another language ("/de/history/" → "/fr/history/") */
export function switchLangPath(pathname: string, target: Lang): string {
  const rest = pathname.replace(/^\/(en|de|es|pt|fr)(?=\/|$)/, '') || '/';
  // The blog is English-only
  if (rest.startsWith('/blog')) return rest;
  return `${langPrefix(target)}${rest === '/' ? '/' : rest}`;
}

export const MACHINE_TRANSLATED: Lang[] = ['de', 'es', 'pt', 'fr'];
