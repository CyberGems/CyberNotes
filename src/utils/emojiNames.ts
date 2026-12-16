import emojiNamesJson from '../data/emoji-names.json';
import type { Language } from '../languages';

const NAMES = (emojiNamesJson as { names: Record<string, Record<string, string>> }).names;

/**
 * Display name for an emoji in the UI language. The catalog tuples carry
 * English and Spanish; `emoji-names.json` carries the other shipped languages,
 * with English as the fallback.
 */
export function emojiDisplayName(
  value: string,
  es: string | undefined,
  en: string | undefined,
  language: Language,
): string {
  if (language === 'es') return es ?? NAMES.es?.[value] ?? en ?? value;
  return NAMES[language]?.[value] ?? en ?? value;
}

/** Every language's name for the emoji, for the search index. */
export function emojiSearchNames(value: string): string {
  return Object.values(NAMES)
    .map((names) => names[value])
    .filter(Boolean)
    .join(' ');
}
