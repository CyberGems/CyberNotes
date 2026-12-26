// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MainApp from './MainApp';
import { toNoteMeta } from '../utils/notes';
import type { Note } from '../types';

vi.mock('./TitleBar', () => ({ default: () => null }));
vi.mock('./SettingsModal', () => ({
  SETTINGS_TABS: ['general', 'appearance', 'floating', 'lockKeys', 'security', 'maintenance', 'stats'],
  default: (props: { onClose: () => void; initialTab?: string }) => (
    <div role="dialog" aria-modal="true" data-tab={props.initialTab}>
      <button type="button" className="mock-settings-close" onClick={props.onClose}>close</button>
    </div>
  ),
}));
vi.mock('./AboutModal', () => ({ default: () => null }));
vi.mock('./UpdaterBanner', () => ({ default: () => null }));
vi.mock('../utils/audio', () => ({ playSynthSound: vi.fn() }));
vi.mock('@tiptap/react', async importOriginal => {
  const original = await importOriginal<typeof import('@tiptap/react')>();
  return { ...original, BubbleMenu: () => null };
});
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('settings opened from outside the window', () => {
  const scrollToDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTo');
  const clientRectsDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'getClientRects');
  const rangeRectsDescriptor = Object.getOwnPropertyDescriptor(Range.prototype, 'getClientRects');
  const rangeRectDescriptor = Object.getOwnPropertyDescriptor(Range.prototype, 'getBoundingClientRect');
  let root: ReturnType<typeof createRoot>;
  let host: HTMLDivElement;
  let openSettings: ((tab?: string, focus?: string) => void) | null;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    openSettings = null;
    const note: Note = {
      id: 'n1', title: 'Nota', content: '<p>Cuerpo</p>', preview: 'Cuerpo', pinned: 0,
      folder_id: null, created_at: '2026-01-01', updated_at: '2026-01-02',
    };
    const settings: Record<string, string> = {
      note_list_group_by_date: 'false', note_list_floating_group_ready: 'true',
      show_floating_toolbar: 'false', autosave_enabled: 'true',
    };
    vi.stubGlobal('innerWidth', 1400);
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    Object.defineProperty(Element.prototype, 'scrollTo', { configurable: true, value: vi.fn() });
    Object.defineProperty(Element.prototype, 'getClientRects', { configurable: true, value: () => [] });
    Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: () => [] });
    Object.defineProperty(Range.prototype, 'getBoundingClientRect', { configurable: true, value: () => new DOMRect(0, 0, 0, 0) });
    const api = {
      getFolders: vi.fn().mockResolvedValue([]),
      getAllNotes: vi.fn().mockResolvedValue([toNoteMeta(note)]),
      getNotesByFolder: vi.fn().mockResolvedValue([toNoteMeta(note)]),
      getNoteById: vi.fn().mockResolvedValue(note),
      getDrafts: vi.fn().mockResolvedValue([]), getTrashCount: vi.fn().mockResolvedValue(0), getTrashNotes: vi.fn().mockResolvedValue([]),
      getOpenStickyNotes: vi.fn().mockResolvedValue([]),
      getSetting: vi.fn().mockImplementation(async (key: string) => settings[key] ?? null),
      getSettings: vi.fn().mockImplementation(async () => settings),
      setSetting: vi.fn().mockResolvedValue(true),
      saveNote: vi.fn().mockImplementation(async (value: Note) => value),
      searchNotes: vi.fn().mockResolvedValue([]), searchTrashNotes: vi.fn().mockResolvedValue([]),
      saveDraft: vi.fn().mockResolvedValue(true), deleteDraft: vi.fn().mockResolvedValue(true),
      reportRendererError: vi.fn().mockResolvedValue(true),
      onOpenSettings: vi.fn((callback: (tab?: string, focus?: string) => void) => {
        openSettings = callback;
        return () => {};
      }),
    };
    vi.stubGlobal('cyberNotesAPI', new Proxy(api, {
      get(target, key) {
        if (key in target) return target[key as keyof typeof target];
        if (String(key).startsWith('on')) return () => () => {};
        return vi.fn().mockResolvedValue(true);
      },
    }));
    host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear();
    if (scrollToDescriptor) Object.defineProperty(Element.prototype, 'scrollTo', scrollToDescriptor);
    else delete (Element.prototype as Partial<Element>).scrollTo;
    if (clientRectsDescriptor) Object.defineProperty(Element.prototype, 'getClientRects', clientRectsDescriptor);
    else delete (Element.prototype as Partial<Element>).getClientRects;
    if (rangeRectsDescriptor) Object.defineProperty(Range.prototype, 'getClientRects', rangeRectsDescriptor);
    else delete (Range.prototype as Partial<Range>).getClientRects;
    if (rangeRectDescriptor) Object.defineProperty(Range.prototype, 'getBoundingClientRect', rangeRectDescriptor);
    else delete (Range.prototype as Partial<Range>).getBoundingClientRect;
  });

  it('returns focus to the editor after closing Settings opened from the toast gear', async () => {
    const noop = () => {};
    await act(async () => root.render(<MainApp language="es" onLanguageChange={noop} currentTheme="cyber-dark" onThemeChange={noop}
      colorIntensity={1} onIntensityChange={noop} onLock={noop} autoLockMinutes={0} onAutoLockChange={noop} />));
    const card = host.querySelector<HTMLElement>('[data-notelist-container] .note-item[data-note-id="n1"]')!;
    await act(async () => { card.click(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    const editorDom = host.querySelector<HTMLElement>('.ProseMirror')!;
    expect(editorDom).not.toBeNull();
    (document.activeElement as HTMLElement | null)?.blur();

    await act(async () => {
      openSettings?.('lockKeys', 'caps-lock-toast');
      await vi.advanceTimersByTimeAsync(20);
    });
    expect(host.querySelector('[role="dialog"][aria-modal="true"]')).not.toBeNull();

    const close = host.querySelector<HTMLButtonElement>('.mock-settings-close')!;
    await act(async () => {
      close.click();
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(host.querySelector('[role="dialog"][aria-modal="true"]')).toBeNull();
    expect(document.activeElement).toBe(editorDom);
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });

  it('opens Settings on the floating and stats tabs and ignores unknown tab ids', async () => {
    const noop = () => {};
    await act(async () => root.render(<MainApp language="es" onLanguageChange={noop} currentTheme="cyber-dark" onThemeChange={noop}
      colorIntensity={1} onIntensityChange={noop} onLock={noop} autoLockMinutes={0} onAutoLockChange={noop} />));
    for (const tab of ['floating', 'stats'] as const) {
      await act(async () => {
        openSettings?.(tab);
        await vi.advanceTimersByTimeAsync(20);
      });
      expect(host.querySelector('[role="dialog"]')?.getAttribute('data-tab')).toBe(tab);
    }
    await act(async () => {
      openSettings?.('not-a-tab');
      await vi.advanceTimersByTimeAsync(20);
    });
    expect(host.querySelector('[role="dialog"]')?.getAttribute('data-tab')).toBe('stats');
  });
});
