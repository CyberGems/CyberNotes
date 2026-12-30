// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MainApp from './MainApp';
import './ShortcutsModal';
import { toNoteMeta } from '../utils/notes';
import type { Note } from '../types';

vi.mock('./TitleBar', () => ({
  default: (props: { onOpenShortcuts?: () => void; onOpenAbout?: () => void; onOpenSettings?: () => void }) => (
    <>
      <button type="button" data-testid="open-shortcuts" onClick={() => props.onOpenShortcuts?.()}>shortcuts</button>
      <button type="button" data-testid="open-about" onClick={() => props.onOpenAbout?.()}>about</button>
      <button type="button" data-testid="open-settings" onClick={() => props.onOpenSettings?.()}>settings</button>
    </>
  ),
}));
vi.mock('./AboutModal', () => ({
  default: (props: { onClose: () => void; onOpenShortcuts?: () => void }) => (
    <div role="dialog" aria-modal="true" aria-label="about-mock">
      <button type="button" data-testid="about-shortcuts" onClick={() => props.onOpenShortcuts?.()}>shortcuts</button>
      <button type="button" data-testid="about-close" onClick={() => props.onClose()}>close</button>
    </div>
  ),
}));
vi.mock('./SettingsModal', () => ({
  default: (props: { onOpenShortcuts?: (tab: 'general') => void }) => (
    <div role="dialog" aria-modal="true" aria-label="settings-mock">
      <button type="button" data-testid="settings-shortcuts" onClick={() => props.onOpenShortcuts?.('general')}>shortcuts</button>
    </div>
  ),
}));
vi.mock('./UpdaterBanner', () => ({ default: () => null }));
vi.mock('../utils/audio', () => ({ playSynthSound: vi.fn() }));
vi.mock('@tiptap/react', async importOriginal => {
  const original = await importOriginal<typeof import('@tiptap/react')>();
  return { ...original, BubbleMenu: () => null };
});
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('shortcuts sheet wiring', () => {
  const scrollToDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTo');
  const clientRectsDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'getClientRects');
  const rangeRectsDescriptor = Object.getOwnPropertyDescriptor(Range.prototype, 'getClientRects');
  const rangeRectDescriptor = Object.getOwnPropertyDescriptor(Range.prototype, 'getBoundingClientRect');
  let root: ReturnType<typeof createRoot>;
  let host: HTMLDivElement;
  let openShortcutsFromTray: (() => void) | undefined;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    openShortcutsFromTray = undefined;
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
      onOpenShortcuts: vi.fn((callback: () => void) => {
        openShortcutsFromTray = callback;
        return () => { openShortcutsFromTray = undefined; };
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

  it('opens the sheet from the title bar and returns to About when it was opened from there', async () => {
    const noop = () => {};
    await act(async () => root.render(<MainApp language="es" onLanguageChange={noop} currentTheme="cyber-dark" onThemeChange={noop}
      colorIntensity={1} onIntensityChange={noop} onLock={noop} autoLockMinutes={0} onAutoLockChange={noop} />));
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    const shortcutsDialog = () => host.querySelector('[role="dialog"][aria-label="Atajos de teclado"]');
    const aboutDialog = () => host.querySelector('[role="dialog"][aria-label="about-mock"]');
    const settleLazy = async () => {
      await act(async () => { await Promise.resolve(); await Promise.resolve(); await vi.advanceTimersByTimeAsync(0); });
    };

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', ctrlKey: true }));
    });
    await settleLazy();
    expect(shortcutsDialog()).not.toBeNull();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', ctrlKey: true }));
      await vi.advanceTimersByTimeAsync(20);
    });
    expect(shortcutsDialog()).toBeNull();

    await act(async () => { host.querySelector<HTMLButtonElement>('[data-testid="open-shortcuts"]')!.click(); });
    await settleLazy();
    expect(shortcutsDialog()).not.toBeNull();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await vi.advanceTimersByTimeAsync(20);
    });
    expect(shortcutsDialog()).toBeNull();

    await act(async () => { host.querySelector<HTMLButtonElement>('[data-testid="open-about"]')!.click(); });
    await settleLazy();
    expect(aboutDialog()).not.toBeNull();
    await act(async () => { host.querySelector<HTMLButtonElement>('[data-testid="about-shortcuts"]')!.click(); });
    await settleLazy();
    expect(aboutDialog()).toBeNull();
    expect(shortcutsDialog()).not.toBeNull();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await vi.advanceTimersByTimeAsync(20);
    });
    expect(shortcutsDialog()).toBeNull();
    expect(aboutDialog()).not.toBeNull();
  });

  it('opens the sheet from Settings and returns to Settings when it closes', async () => {
    const noop = () => {};
    await act(async () => root.render(<MainApp language="es" onLanguageChange={noop} currentTheme="cyber-dark" onThemeChange={noop}
      colorIntensity={1} onIntensityChange={noop} onLock={noop} autoLockMinutes={0} onAutoLockChange={noop} />));
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    const settingsDialog = () => host.querySelector('[role="dialog"][aria-label="settings-mock"]');
    const shortcutsDialog = () => host.querySelector('[role="dialog"][aria-label="Atajos de teclado"]');
    const settleLazy = async () => {
      await act(async () => { await Promise.resolve(); await Promise.resolve(); await vi.advanceTimersByTimeAsync(0); });
    };

    await act(async () => { host.querySelector<HTMLButtonElement>('[data-testid="open-settings"]')!.click(); });
    await settleLazy();
    expect(settingsDialog()).not.toBeNull();
    await act(async () => { host.querySelector<HTMLButtonElement>('[data-testid="settings-shortcuts"]')!.click(); });
    await settleLazy();
    expect(settingsDialog()).toBeNull();
    expect(shortcutsDialog()).not.toBeNull();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await vi.advanceTimersByTimeAsync(20);
    });
    expect(shortcutsDialog()).toBeNull();
    expect(settingsDialog()).not.toBeNull();
  });

  it('opens the sheet from the tray action and closes another open modal first', async () => {
    const noop = () => {};
    await act(async () => root.render(<MainApp language="es" onLanguageChange={noop} currentTheme="cyber-dark" onThemeChange={noop}
      colorIntensity={1} onIntensityChange={noop} onLock={noop} autoLockMinutes={0} onAutoLockChange={noop} />));
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    const settingsDialog = () => host.querySelector('[role="dialog"][aria-label="settings-mock"]');
    const shortcutsDialog = () => host.querySelector('[role="dialog"][aria-label="Atajos de teclado"]');
    const settleLazy = async () => {
      await act(async () => { await Promise.resolve(); await Promise.resolve(); await vi.advanceTimersByTimeAsync(0); });
    };

    await act(async () => { host.querySelector<HTMLButtonElement>('[data-testid="open-settings"]')!.click(); });
    await settleLazy();
    expect(settingsDialog()).not.toBeNull();
    expect(openShortcutsFromTray).toBeTypeOf('function');
    await act(async () => { openShortcutsFromTray!(); });
    await settleLazy();
    expect(settingsDialog()).toBeNull();
    expect(shortcutsDialog()).not.toBeNull();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await vi.advanceTimersByTimeAsync(20);
    });
    expect(shortcutsDialog()).toBeNull();
    expect(settingsDialog()).toBeNull();
  });
});
