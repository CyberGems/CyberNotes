import { describe, expect, it } from 'vitest';
import { preferredAppLanguage } from './lang';

describe('preferred app language', () => {
  it.each([
    [['es-CR', 'en-US'], 'es'],
    [['EN-us', 'es-ES'], 'en'],
    [['de-DE', 'it-IT'], 'de'],
    [['pt-BR', 'en-US'], 'pt'],
    [['it-IT', 'de-DE'], 'it'],
    [['ja-JP', 'ko-KR'], 'en'],
    [[], 'en'],
  ] as const)('uses the first shipped language from %s', (languages, expected) => {
    expect(preferredAppLanguage(languages)).toBe(expected);
  });

  it('skips a language the app does not ship', () => {
    // Japanese is not in the registry, so the next shipped code wins.
    expect(preferredAppLanguage(['ja-JP', 'fr-FR'])).toBe('fr');
  });
});
