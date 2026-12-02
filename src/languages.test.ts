import { describe, it, expect } from 'vitest';
import registry from './languages.json';
import en from './locales/en.json';
import es from './locales/es.json';
import de from './locales/de.json';
import fr from './locales/fr.json';
import itCatalog from './locales/it.json';
import pt from './locales/pt.json';

/**
 * The catalogs are assembled in `src/languages.ts`; importing them through the
 * module would drag the whole registry into this check, so the catalogs are
 * read directly. When a locale is added it joins this map and the
 * parity assertion below covers it without another edit.
 */
const CATALOGS: Record<string, unknown> = { en, es, de, fr, it: itCatalog, pt };
const SHIPPED = Object.keys(registry.languages);

function keysOf(obj: unknown, prefix = ''): string[] {
  if (typeof obj !== 'object' || obj === null) return [prefix];
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
    keysOf(v, prefix ? `${prefix}.${k}` : k),
  );
}

describe('TRANSLATIONS parity', () => {
  it('checks every shipped locale', () => {
    expect(Object.keys(CATALOGS).sort()).toEqual([...SHIPPED].sort());
  });

  it('every locale shares exactly the same keys as English', () => {
    const en = new Set(keysOf(CATALOGS.en));
    for (const code of SHIPPED) {
      const other = new Set(keysOf(CATALOGS[code]));
      const missing = [...en].filter((k) => !other.has(k));
      const extra = [...other].filter((k) => !en.has(k));
      expect({ code, missing, extra }).toEqual({ code, missing: [], extra: [] });
    }
  });
});
