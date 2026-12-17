// Static layer of the Keyboard Everywhere pilot (see ../SUITE-KEYBOARD.md).
//
// This is an inventory and drift guard, not behavioral evidence: it proves
// the documented local shortcuts still exist at their dispatch sites, that
// no new same-line two-modifier local chord sneaks in beyond the justified
// exemptions below, and that the main-process global hotkey registration
// wiring is present. Behavior (list navigation, editor formatting, modal
// trap/restore, scope guards) is exercised against the real Electron app
// in scripts/e2e-keyboard.mjs; several surfaces are additionally unit
// tested in jsdom (MainApp.selection, CustomSelect, EmojiPickerModal,
// ImageCaret, ModalActions).
//
// Suite scope rule: local shortcuts use one modifier; two modifiers are
// reserved for system-wide hotkeys, except chords Windows or a platform
// convention fixes for that exact action (anchored below).
import { describe, expect, it } from 'vitest';
import mainApp from './components/MainApp.tsx?raw';
import noteList from './components/NoteList.tsx?raw';
import modalActions from './components/ModalActions.tsx?raw';
import titleBar from './components/TitleBar.tsx?raw';
import sidebar from './components/Sidebar.tsx?raw';
import mainProcess from '../electron/main.ts?raw';

const LOCAL_SHORTCUTS: Array<{ chord: string; scope: string; source: string; anchors: string[] }> = [
  { chord: 'Ctrl+N', scope: 'new note', source: mainApp, anchors: ["if (isCtrlOrCmd && !e.shiftKey && e.key.toLowerCase() === 'n')"] },
  { chord: 'Alt+N', scope: 'recent notes', source: titleBar, anchors: ["event.key.toLowerCase() === 'n'", 'recentButtonRef.current.toggle();'] },
  { chord: 'Alt+B', scope: 'lock application', source: titleBar, anchors: ["if (event.key.toLowerCase() !== 'b') return;", 'onLock();'] },
  { chord: 'Alt+L', scope: 'switch view layout', source: titleBar, anchors: ["event.key.toLowerCase() === 'l'", 'onCycleLayout();'] },
  { chord: 'Alt+I', scope: 'collapse or expand sidebar', source: sidebar, anchors: ["event.key.toLowerCase() === 'i'", 'onToggleRail();'] },
  { chord: 'Alt+O', scope: 'more options menu', source: titleBar, anchors: ["event.key.toLowerCase() === 'o'", 'setMenuOpen(previous => {'] },
  { chord: 'Ctrl+/', scope: 'open shortcuts sheet', source: mainApp, anchors: ["e.key === '/'", 'openShortcuts(false);'] },
  { chord: 'F1', scope: 'about dialog', source: titleBar, anchors: ["if (event.key !== 'F1') return;", 'onOpenAbout();'] },
  { chord: 'Ctrl+,', scope: 'general settings', source: titleBar, anchors: ["event.key !== ','", 'onOpenSettings?.();'] },
  { chord: 'Ctrl+F', scope: 'focus note search', source: mainApp, anchors: ["document.getElementById('cybernotes-search-input')"] },
  { chord: 'Ctrl+D', scope: 'duplicate selected note', source: mainApp, anchors: ['handleDuplicateNote(selectedNoteIdRef.current)'] },
  { chord: 'Alt+Delete', scope: 'delete selected note', source: mainApp, anchors: ['requestDeleteSelectedRef.current?.()'] },
  { chord: 'Alt+P', scope: 'export PDF', source: mainApp, anchors: ['editorExportActionsRef.current?.pdf'] },
  { chord: 'Alt+K', scope: 'export Markdown', source: mainApp, anchors: ['editorExportActionsRef.current?.markdown'] },
  { chord: 'Alt+X', scope: 'export text', source: mainApp, anchors: ['editorExportActionsRef.current?.text'] },
  { chord: 'Alt+W', scope: 'export HTML', source: mainApp, anchors: ['editorExportActionsRef.current?.html'] },
  { chord: 'Ctrl+P', scope: 'print', source: mainApp, anchors: ['editorExportActionsRef.current?.print'] },
  { chord: 'ArrowDown/ArrowUp/Home/End', scope: 'note list navigation', source: noteList, anchors: ["if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) clearSelection();"] },
  { chord: 'Ctrl+A (list)', scope: 'select all visible notes', source: noteList, anchors: ['setSelectedIds(new Set(navigableNotes.map(note => note.id)))'] },
  { chord: 'Escape (list)', scope: 'clear selection and deselect', source: noteList, anchors: ["if (e.key === 'Escape' && selectedIds.size)"] },
  { chord: 'Tab trap', scope: 'shared modal focus trap', source: modalActions, anchors: ['function handleDialogTrapKeyDown', 'trapSubscribers'] },
  { chord: 'Escape/Enter (modals)', scope: 'useModalKeys handler', source: modalActions, anchors: ["if (e.key === 'Escape')", "if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;"] },
];

const scannedSources = import.meta.glob(
  ['./**/*.ts', './**/*.tsx', '../electron/**/*.ts'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

describe('keyboard inventory', () => {
  it('every documented local shortcut still exists at its dispatch site', () => {
    const missing: string[] = [];
    for (const shortcut of LOCAL_SHORTCUTS) {
      for (const anchor of shortcut.anchors) {
        if (!shortcut.source.includes(anchor)) {
          missing.push(`${shortcut.chord} (${shortcut.scope}): missing anchor ${JSON.stringify(anchor)}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('exempt two-modifier chords stay exactly the anchored conventions', () => {
    // Ctrl+Shift+N new folder: the platform convention fixes this chord.
    expect(mainApp).toContain("if (isCtrlOrCmd && e.shiftKey && e.key.toLowerCase() === 'n')");
  });

  it('no same-line two-modifier local chord beyond negated guards and exemptions', () => {
    const exemptions: Array<{ file: string; snippet: string; reason: string }> = [
      { file: 'useNoteMarquee.ts', snippet: 'additive: event.ctrlKey || event.metaKey || event.shiftKey', reason: 'marquee additive-selection logic, not a chord binding' },
      { file: 'imageCaret.ts', snippet: 'event.button !== 0 || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey', reason: 'pointer guard, not a binding' },
      { file: 'NoteEditor.tsx', snippet: "if (e.key !== 'F3' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;", reason: 'bare-key guard, not a binding' },
      { file: 'NoteEditor.tsx', snippet: 'if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;', reason: 'bare-key guard, not a binding' },
      { file: 'NoteList.tsx', snippet: 'if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;', reason: 'bare-key guard, not a binding' },
      { file: 'TitleBar.tsx', snippet: 'if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;', reason: 'bare-key guard, not a binding' },
    ];
    const violations: string[] = [];
    for (const [relative, source] of Object.entries(scannedSources)) {
      if (/\.test\./.test(relative)) continue;
      const parts = relative.split('/');
      const base = parts[parts.length - 1] ?? relative;
      source.split(/\r?\n/).forEach((line, index) => {
        const normalized = line.replace(/!(e|event)\.(shiftKey|ctrlKey|metaKey|altKey)/g, '');
        if (!/shiftKey/.test(normalized) || !/(ctrlKey|metaKey)/.test(normalized)) return;
        const exempt = exemptions.some((entry) => entry.file === base && line.includes(entry.snippet));
        if (!exempt) violations.push(`${relative}:${index + 1}: ${line.trim()}`);
      });
    }
    expect(violations).toEqual([]);
  });

  it('modal focus capture and restore stay wired in ModalActions', () => {
    for (const anchor of ['savedFocusRef.current = active instanceof HTMLElement', 'restoreFocusWithoutTooltip(saved)', 'initialDialogFocusTarget(dialog)?.focus()', 'useLayoutEffect(() => {']) {
      expect(modalActions).toContain(anchor);
    }
  });

  it('global window and sticky hotkeys register and unregister in the main process', () => {
    expect(mainProcess).toContain('globalShortcut.register(mainAcc');
    expect(mainProcess).toContain('globalShortcut.register(stickyAcc');
    expect(mainProcess).toContain('globalShortcut.unregisterAll()');
  });
});
