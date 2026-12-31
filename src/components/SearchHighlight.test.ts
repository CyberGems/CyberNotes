// Static guard for the suite search-field highlight pattern.
//
// Every search surface shares one visual contract: the border leans toward
// the accent, the surface lifts a step, the icon and caret take the accent and
// a 2px underline opens from the centre while focused. Clear buttons keep
// focus in the field. Behavior (hover, focus underline, focus retention) is
// exercised against the running Electron app; this test keeps the shared
// rules in src/index.css and every search surface wired to them.
import { describe, expect, it } from 'vitest';
import sidebar from './Sidebar.tsx?raw';
import noteList from './NoteList.tsx?raw';
import settingsModal from './SettingsModal.tsx?raw';
import characterMapModal from './CharacterMapModal.tsx?raw';
import emojiPickerModal from './EmojiPickerModal.tsx?raw';
import shortcutsModal from './ShortcutsModal.tsx?raw';
import noteEditor from './NoteEditor.tsx?raw';
import lockScreen from './LockScreen.tsx?raw';

// Vitest stubs CSS imports, even with ?raw, and the Electron renderer plugin
// aliases `node:fs`; the builtin module reaches the real stylesheet instead.
const nodeFs = (process as unknown as {
  getBuiltinModule: (id: string) => { readFileSync(path: URL, encoding: 'utf8'): string };
}).getBuiltinModule('node:fs');
const css = nodeFs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');

const surfaces: Array<{ name: string; source: string; fields: number; icons?: number; clear: RegExp | null }> = [
  {
    name: 'Sidebar (expanded search + rail popover)',
    source: sidebar,
    fields: 2,
    clear: /className="btn-icon"\s+onMouseDown=\{e => e\.preventDefault\(\)\}\s+onClick=\{\(\) => onSearch\(''\)\}/,
  },
  {
    name: 'NoteList (single-column search)',
    source: noteList,
    fields: 1,
    clear: /className="btn-icon"\s+onMouseDown=\{e => e\.preventDefault\(\)\}\s+onClick=\{\(\) => onSearch\?\.\(''\)\}/,
  },
  {
    name: 'SettingsModal',
    source: settingsModal,
    fields: 1,
    clear: /className="settings-header-close"\s+onMouseDown=\{event => event\.preventDefault\(\)\}/,
  },
  {
    name: 'CharacterMapModal',
    source: characterMapModal,
    fields: 1,
    clear: /className="character-map-clear-search" onMouseDown=\{event => event\.preventDefault\(\)\}/,
  },
  {
    name: 'EmojiPickerModal',
    source: emojiPickerModal,
    fields: 1,
    clear: /className="character-map-clear-search" onMouseDown=\{event => event\.preventDefault\(\)\}/,
  },
  {
    name: 'ShortcutsModal',
    source: shortcutsModal,
    fields: 1,
    clear: /className="shortcuts-clear" onMouseDown=\{event => event\.preventDefault\(\)\}/,
  },
  {
    name: 'NoteEditor (find in note)',
    source: noteEditor,
    fields: 1,
    clear: null,
  },
  {
    name: 'LockScreen (unlock and recovery fields)',
    source: lockScreen,
    fields: 4,
    icons: 0,
    clear: null,
  },
];

function count(haystack: string, needle: RegExp): number {
  return (haystack.match(needle) ?? []).length;
}

describe('search field highlight pattern', () => {
  it('defines the shared field, focus and underline rules once in index.css', () => {
    expect(css).toMatch(/\.search-field\s*\{[^}]*position:\s*relative;/);
    expect(css).toMatch(/\.search-field\s*\{[^}]*min-inline-size:\s*min\(140px, 100%\);/);
    expect(css).toMatch(/\.search-field\s*\{[^}]*--search-accent:\s*var\(--accent\);/);
    expect(css).toMatch(/\.search-field:hover\s*\{[^}]*border-color:\s*color-mix\(in srgb, var\(--search-accent\)/);
    expect(css).toMatch(/\.search-field:focus-within\s*\{[^}]*box-shadow:\s*inset 0 1px 0 color-mix\(in srgb, var\(--search-accent\)/);
    expect(css).toMatch(/\.search-field:focus-within \.search-icon\s*\{[^}]*color:\s*var\(--search-accent\);/);
    expect(css).toMatch(/\.search-field input\s*\{[^}]*background-color:\s*transparent;[^}]*outline:\s*none;[^}]*caret-color:\s*var\(--search-accent\);/);
    expect(css).toMatch(/\.search-field input:focus-visible\s*\{[^}]*outline:\s*none;/);
    expect(css).toMatch(/\.search-field input::-webkit-search-cancel-button/);

    expect(css).toMatch(/\.search-underline\s*\{[^}]*opacity:\s*0;[^}]*transform:\s*scaleX\(0\);[^}]*transition:\s*opacity 0\.3s ease-out, transform 0\.3s ease-out;/);
    expect(css).toMatch(/\.search-underline\s*\{[^}]*background:\s*linear-gradient\(90deg, transparent, var\(--search-accent\) 14%, var\(--search-accent\) 86%, transparent\);/);
    expect(css).toMatch(/\.search-field:focus-within \.search-underline\s*\{[^}]*opacity:\s*1;[^}]*transform:\s*scaleX\(1\);/);

    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*\.search-field,[^}]*\.search-field \.search-icon,[^}]*\.search-underline\s*\{[^}]*transition:\s*none;/);
  });

  it('replaces the old glow focus rings on the migrated surfaces', () => {
    expect(css).not.toContain('.settings-search:focus-within');
    expect(css).not.toContain('.character-map-search:focus-within');
    expect(css).not.toContain('.shortcuts-search:focus-within');
  });

  it.each(surfaces)('wires every search field in $name to the shared pattern', ({ source, fields, icons, clear }) => {
    expect(count(source, /className="search-field[^"]*"/g)).toBe(fields);
    expect(count(source, /className="search-icon"/g)).toBe(icons ?? fields);
    expect(count(source, /className="search-underline[^"]*"/g)).toBe(fields);
    if (clear) expect(source).toMatch(clear);
  });

  it('keeps the lock screen on the shared field rules instead of local glow or underline copies', () => {
    expect(lockScreen).toContain('className="search-field search-field--input lock-field"');
    expect(lockScreen).toContain('className="search-underline lock-underline"');
    expect(lockScreen).not.toContain('.lock-field:hover');
    expect(lockScreen).not.toContain('.lock-field:focus-within');
    expect(lockScreen).not.toContain('.lock-underline {');
  });

  it('keeps the surface class names and the main search identifiers that tests and shortcuts rely on', () => {
    expect(sidebar).toContain('className="search-field search-field--input sidebar-search"');
    expect(sidebar).toContain('className="search-field search-field--input rail-search"');
    expect(sidebar).toContain('id="cybernotes-search-input"');
    expect(noteList).toContain('className="search-field search-field--input sidebar-search"');
    expect(settingsModal).toContain('className="search-field settings-search"');
    expect(characterMapModal).toContain('className="search-field character-map-search"');
    expect(emojiPickerModal).toContain('className="search-field character-map-search"');
    expect(shortcutsModal).toContain('className="search-field shortcuts-search"');
    expect(noteEditor).toContain('className="search-field note-find-field"');
  });
});
