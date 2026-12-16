import registry from './languages.json';
import en from './locales/en.json';
import es from './locales/es.json';
import de from './locales/de.json';
import fr from './locales/fr.json';
import it from './locales/it.json';
import pt from './locales/pt.json';

/**
 * Single source of truth for the languages the UI can render.
 *
 * `languages.json` is keyed by the shipped codes, so both the runtime and the
 * Node guards read one list, and the `Language` type is derived from it instead
 * of being repeated by hand. Adding a language is one registry entry plus its
 * locale file.
 *
 * `htmlLang` goes to `document.lang`; `intlLocale` drives Intl formatting for
 * numbers, dates and plural rules.
 */
export interface LanguageEntry {
  nativeName: string;
  htmlLang: string;
  intlLocale: string;
}

/** Every language this build ships, derived from the registry. */
export type Language = keyof typeof registry.languages;

/** Registry entry with its code attached. */
export interface LanguageInfo extends LanguageEntry {
  code: Language;
}

/** Language used when the setting is missing, unknown or unsupported. */
export const DEFAULT_LANGUAGE = registry.defaultLanguage as Language;

/** Shipped languages, in registry order. */
export const LANGUAGES: readonly LanguageInfo[] = (Object.keys(registry.languages) as Language[]).map(
  (code) => ({ code, ...registry.languages[code] })
);

/** Shipped codes, in registry order. */
export const LANGUAGE_CODES: readonly Language[] = LANGUAGES.map((language) => language.code);

/** True when the value is one of the shipped language codes. */
export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGE_CODES as readonly string[]).includes(value);
}

/** Picker options for the shipped languages, labelled in their own language. */
export const LANGUAGE_OPTIONS: readonly { value: Language; label: string }[] = LANGUAGES.map(
  (language) => ({ value: language.code, label: language.nativeName })
);

/** Replace `{name}` placeholders in a catalog value. */
export function fill(template: string, values: Record<string, unknown>): string {
  return template.replace(/\{(\w+)\}/g, (match, name) =>
    Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match
  );
}

/** Catalogs keyed by shipped code, so they always match the registry. */
export const TRANSLATIONS = { en, es, de, fr, it, pt } as const;

/** Bare lowercase language subtag, with the region dropped ("es-419" -> "es"). */
export function baseCode(value?: string | null): string {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase().split(/[-_]/)[0];
}

/** True when `value` names a language the UI ships translations for. */
export function isSupportedLanguage(value?: string | null): boolean {
  return (LANGUAGE_CODES as readonly string[]).includes(baseCode(value));
}

/** Shipped bare code for `value`, or '' when it is not one of ours. */
export function normalizeLanguage(value?: string | null): string {
  const base = baseCode(value);
  return (LANGUAGE_CODES as readonly string[]).includes(base) ? base : '';
}

/** Resolve a stored setting into a shipped code, falling back to the default. */
export function resolveLanguage(value?: string | null, systemLanguage?: string | null): Language {
  return (normalizeLanguage(value) || normalizeLanguage(systemLanguage) || DEFAULT_LANGUAGE) as Language;
}

/** Entry for a code, or the default entry when the code is unknown. */
export function languageInfo(value?: string | null): LanguageInfo {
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
