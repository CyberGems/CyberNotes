import { describe, expect, it } from 'vitest';
// The guard is CommonJS and only runs its checks when invoked as a script, so
// importing it exposes the pure helper without scanning the tree. Vite hands
// back the module.exports object as the default export.
import guard from '../scripts/check-i18n.cjs';

const { inlineLanguageTableProblems } = guard as {
  inlineLanguageTableProblems: (
    source: string,
    locales: string[]
  ) => { name: string; entry: string; missing: string[]; line: number }[];
};

const LOCALES = ['en', 'es', 'de', 'fr', 'it', 'pt'];
const SIX = "en: 'Clock', es: 'Reloj', de: 'Uhr', fr: 'Horloge', it: 'Orologio', pt: 'Relógio'";
const table = (body: string): string => `const TABLE = {\n${body}\n};\n`;
const entry = (name: string, value: string): string => `  ${name}: { ${value} },`;
const problems = (source: string) => inlineLanguageTableProblems(source, LOCALES);

/**
 * CharacterMapModal described 297 characters with an `es`/`en` pair and picked
 * between them with `language === 'es'`, so four shipped languages read English.
 * The rule counts the codes per entry rather than matching a shape: a correct
 * six-language table still writes `en, es` on one line.
 */
describe('inlineLanguageTableProblems', () => {
  it('reports a two-language entry with the codes it lacks', () => {
    const found = problems(table(entry('cybernotes', "es: 'Reloj', en: 'Clock'")));
    expect(found).toHaveLength(1);
    expect(found[0].entry).toBe('cybernotes');
    expect(found[0].missing).toEqual(['de', 'fr', 'it', 'pt']);
  });

  it('accepts a correct six-language table', () => {
    expect(problems(table(entry('cybernotes', SIX)))).toEqual([]);
  });

  it('reports a partial revert even when a sibling entry is complete', () => {
    const source = `${table(entry('a', SIX))}\n${table(entry('b', "en: 'A', es: 'B'"))}`;
    const found = problems(source);
    expect(found).toHaveLength(1);
    expect(found[0].entry).toBe('b');
  });

  it('reports a single shipped code on its own', () => {
    const found = problems(table(entry('x', "en: 'Clock'")));
    expect(found).toHaveLength(1);
    expect(found[0].missing).toEqual(['es', 'de', 'fr', 'it', 'pt']);
  });

  it('ignores a code the app does not ship', () => {
    // `ja` is not in the registry, so this is data or a stray object.
    expect(problems(table(entry('x', "ja: '時計'")))).toEqual([]);
  });

  it('ignores a catalog lookup', () => {
    expect(problems(table(entry('x', 't.apps[slug]')))).toEqual([]);
  });

  it('reads a typed declaration through its annotation', () => {
    const source = `const T: Record<string, Lang> = {\n  x: { en: 'A', es: 'B' },\n};\n`;
    const found = problems(source);
    expect(found).toHaveLength(1);
    expect(found[0].missing).toEqual(['de', 'fr', 'it', 'pt']);
  });

  it('reports lower-case const maps too', () => {
    const source = `const githubStarLabels = {\n  idle: { es: 'Dar una estrella', en: 'Star on GitHub' },\n};\n`;
    const found = problems(source);
    expect(found).toHaveLength(1);
    expect(found[0].name).toBe('githubStarLabels');
    expect(found[0].entry).toBe('idle');
    expect(found[0].missing).toEqual(['de', 'fr', 'it', 'pt']);
  });

  it('reads a nested table through its braces, not its depth', () => {
    expect(problems(`const TABLE = {\n  x: { short: { ${SIX} } },\n};\n`)).toEqual([]);
    const partial = `const TABLE = {\n  x: { short: { en: 'A', es: 'B' } },\n};\n`;
    expect(problems(partial)).toHaveLength(1);
  });
});
