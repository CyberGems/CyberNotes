/**
 * Single source for the in-app keyboard shortcuts sheet. The sheet groups and
 * renders these entries, and every entry id maps to a translated label under
 * `shortcuts.items` in the six shipped catalogs. Chords follow the suite
 * spelling (Ctrl, Alt, Shift, Win) so they match the tooltips and the checker.
 */
export type ShortcutGroupId = 'general' | 'view' | 'note' | 'list' | 'export' | 'editor' | 'global';

/** Defaults for the global window shortcuts, which the user can change in Settings. */
export const GLOBAL_SHORTCUT_DEFAULTS = {
  toggleWindow: 'Alt+Shift+N',
  toggleSticky: 'Alt+Shift+F',
} as const;

export type GlobalShortcutId = keyof typeof GLOBAL_SHORTCUT_DEFAULTS;

export function isGlobalShortcutId(id: string): id is GlobalShortcutId {
  return id in GLOBAL_SHORTCUT_DEFAULTS;
}

/** Settings keys that store each global shortcut and its legacy enabled flag. */
export const GLOBAL_SHORTCUT_SETTINGS: Record<GlobalShortcutId, { valueKey: string; enabledKey: string }> = {
  toggleWindow: { valueKey: 'toggle_hotkey', enabledKey: 'toggle_hotkey_enabled' },
  toggleSticky: { valueKey: 'sticky_toggle_hotkey', enabledKey: 'sticky_toggle_hotkey_enabled' },
};

export interface ShortcutEntry {
  id: string;
  chord: string;
}

export interface ShortcutGroup {
  id: ShortcutGroupId;
  entries: ShortcutEntry[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    id: 'general',
    entries: [
      { id: 'newNote', chord: 'Ctrl+N' },
      { id: 'newFolder', chord: 'Ctrl+Shift+N' },
      { id: 'search', chord: 'Ctrl+F' },
      { id: 'recent', chord: 'Alt+N' },
      { id: 'lock', chord: 'Alt+B' },
      { id: 'settings', chord: 'Ctrl+,' },
      { id: 'about', chord: 'F1' },
      { id: 'openShortcuts', chord: 'Ctrl+/' },
    ],
  },
  {
    id: 'view',
    entries: [
      { id: 'switchLayout', chord: 'Alt+L' },
      { id: 'toggleSidebar', chord: 'Alt+I' },
      { id: 'moreMenu', chord: 'Alt+O' },
    ],
  },
  {
    id: 'note',
    entries: [
      { id: 'save', chord: 'Ctrl+S' },
      { id: 'duplicate', chord: 'Ctrl+D' },
      { id: 'favorite', chord: 'Alt+S' },
      { id: 'sticky', chord: 'Alt+A' },
      { id: 'raw', chord: 'Alt+H' },
      { id: 'history', chord: 'Alt+R' },
      { id: 'delete', chord: 'Alt+Delete' },
    ],
  },
  {
    id: 'list',
    entries: [
      { id: 'listPrevious', chord: '↑' },
      { id: 'listNext', chord: '↓' },
      { id: 'listOpen', chord: 'Enter' },
      { id: 'listSelectAll', chord: 'Ctrl+A' },
      { id: 'listDelete', chord: 'Delete' },
      { id: 'listClear', chord: 'Escape' },
    ],
  },
  {
    id: 'export',
    entries: [
      { id: 'exportPdf', chord: 'Alt+P' },
      { id: 'exportMarkdown', chord: 'Alt+K' },
      { id: 'exportText', chord: 'Alt+X' },
      { id: 'exportHtml', chord: 'Alt+W' },
      { id: 'print', chord: 'Ctrl+P' },
    ],
  },
  {
    id: 'editor',
    entries: [
      { id: 'emoji', chord: 'Alt+E' },
      { id: 'characterMap', chord: 'Alt+M' },
      { id: 'bold', chord: 'Ctrl+B' },
      { id: 'italic', chord: 'Ctrl+I' },
      { id: 'underline', chord: 'Ctrl+U' },
      { id: 'selectAll', chord: 'Ctrl+A' },
      { id: 'undo', chord: 'Ctrl+Z' },
      { id: 'redo', chord: 'Ctrl+Y' },
      { id: 'indent', chord: 'Tab' },
      { id: 'changeCase', chord: 'Shift+F3' },
      { id: 'link', chord: 'Ctrl+K' },
      { id: 'table', chord: 'Ctrl+T' },
    ],
  },
  {
    id: 'global',
    entries: [
      { id: 'toggleWindow', chord: GLOBAL_SHORTCUT_DEFAULTS.toggleWindow },
      { id: 'toggleSticky', chord: GLOBAL_SHORTCUT_DEFAULTS.toggleSticky },
    ],
  },
];
