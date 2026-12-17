import { describe, expect, it } from 'vitest';
import { SHORTCUT_GROUPS } from './shortcuts';
import { LANGUAGE_CODES, TRANSLATIONS } from './languages';

describe('shortcuts catalog', () => {
  it('has unique chords per group and a translated label in every shipped locale', () => {
    for (const group of SHORTCUT_GROUPS) {
      const chords = group.entries.map(entry => entry.chord);
      expect(new Set(chords).size, `group ${group.id}`).toBe(chords.length);
    }
    for (const code of LANGUAGE_CODES) {
      const copy = TRANSLATIONS[code].shortcuts;
      const items = copy.items as Record<string, string>;
      const groups = copy.groups as Record<string, string>;
      for (const group of SHORTCUT_GROUPS) {
        expect(groups[group.id], `${code}: group ${group.id}`).toBeTruthy();
        for (const entry of group.entries) {
          expect(items[entry.id], `${code}: item ${entry.id}`).toBeTruthy();
        }
      }
    }
  });
});
