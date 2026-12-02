import { LANGUAGE_CODES, resolveLanguage, type Language } from '../src/languages';

/** True when the stored value names Spanish, without loading the catalog. */
export function isSpanish(value: unknown): boolean {
  return typeof value === 'string' && value.toLowerCase().startsWith('es');
}

/**
 * First shipped language in the user's preference order, or the default.
 *
 * The shipped codes come from the registry, so this helper cannot drift from
 * the languages the renderer can actually show.
 */
export function preferredAppLanguage(languages: readonly string[]): Language {
  for (const language of languages) {
    const base = language.toLowerCase().split(/[-_]/)[0];
    if ((LANGUAGE_CODES as readonly string[]).includes(base)) return resolveLanguage(base);
  }
  return resolveLanguage();
}
