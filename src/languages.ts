import registry from './languages.json';
import en from './locales/en.json';
import es from './locales/es.json';

/**
 * Single source of truth for the languages the UI can render.
 *
 * `languages.json` is read by the renderer and by the Node guards, so adding a
 * language is one registry entry plus its locale file. `code` is the bare ISO
 * 639-1 code used as the stored setting value and the locale file name;
 * `intlLocale` drives Intl formatting and `htmlLang` goes to `document.lang`.
 */
export interface LanguageEntry {
  code: string;
  nativeName: string;
  htmlLang: string;
  intlLocale: string;
}

interface Registry {
  defaultLanguage: string;
  languages: LanguageEntry[];
}

const registryData = registry as unknown as Registry;

/** Every language this build ships today. Widened when a locale lands. */
export type Language = 'en' | 'es';

/** Language used when the setting is missing, unknown or unsupported. */
export const DEFAULT_LANGUAGE = registryData.defaultLanguage as Language;

export const LANGUAGES: readonly LanguageEntry[] = registryData.languages;

/** Shipped codes, in registry order. */
export const LANGUAGE_CODES: readonly string[] = LANGUAGES.map((language) => language.code);

/** Replace `{name}` placeholders in a catalog value. */
export function fill(template: string, values: Record<string, unknown>): string {
  return template.replace(/\{(\w+)\}/g, (match, name) =>
    Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match
  );
}

export const TRANSLATIONS = { en, es } as const;

/** Bare lowercase language subtag, with the region dropped ("es-419" -> "es"). */
export function baseCode(value?: string | null): string {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase().split(/[-_]/)[0];
}

/** True when `value` names a language the UI ships translations for. */
export function isSupportedLanguage(value?: string | null): boolean {
  return LANGUAGE_CODES.includes(baseCode(value));
}

/** Shipped bare code for `value`, or '' when it is not one of ours. */
export function normalizeLanguage(value?: string | null): string {
  const base = baseCode(value);
  return LANGUAGE_CODES.includes(base) ? base : '';
}

/** Resolve a stored setting into a shipped code, falling back to the default. */
export function resolveLanguage(value?: string | null, systemLanguage?: string | null): Language {
  return (normalizeLanguage(value) || normalizeLanguage(systemLanguage) || DEFAULT_LANGUAGE) as Language;
}

/** Entry for a code, or the default entry when the code is unknown. */
export function languageInfo(value?: string | null): LanguageEntry {
  return (
    LANGUAGES.find((language) => language.code === normalizeLanguage(value)) ||
    LANGUAGES.find((language) => language.code === DEFAULT_LANGUAGE) ||
    LANGUAGES[0]
  );
}

/** Intl locale for the active language, never undefined. */
export function intlLocale(value?: string | null): string {
  return languageInfo(value).intlLocale;
}
