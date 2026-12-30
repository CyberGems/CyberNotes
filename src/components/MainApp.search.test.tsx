// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MainApp from './MainApp';
import { toNoteMeta } from '../utils/notes';
import type { Note } from '../types';

vi.mock('./TitleBar', () => ({ default: () => null }));
vi.mock('./SettingsModal', () => ({ default: () => null }));
vi.mock('./AboutModal', () => ({ default: () => null }));
vi.mock('./UpdaterBanner', () => ({ default: () => null }));
vi.mock('../utils/audio', () => ({ playSynthSound: vi.fn() }));
vi.mock('@tiptap/react', async importOriginal => {
  const original = await importOriginal<typeof import('@tiptap/react')>();
  return { ...original, BubbleMenu: () => null };
});
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('searching notes by title', () => {
  const scrollToDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTo');
  let root: ReturnType<typeof createRoot>;
  let host: HTMLDivElement;
  let saved: Map<string, Note>;
  let settings: Record<string, string>;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    saved = new Map<string, Note>([
      ['empty', { id: 'empty', title: 'Mi nota vacía', content: '<p></p>', preview: '', pinned: 0, folder_id: null, created_at: '2026-01-01', updated_at: '2026-01-02' }],
      ['other', { id: 'other', title: 'Otra nota', content: '<p>contenido distinto</p>', preview: 'contenido distinto', pinned: 0, folder_id: null, created_at: '2026-01-01', updated_at: '2026-01-01' }],
    ]);
    settings = { note_list_group_by_date: 'false', note_list_floating_group_ready: 'true', show_floating_toolbar: 'false', autosave_enabled: 'true' };
    vi.stubGlobal('innerWidth', 1400);
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    Object.defineProperty(Element.prototype, 'scrollTo', { configurable: true, value: vi.fn() });
    const search = async (query: string) => {
      const needle = query.toLowerCase();
      return [...saved.values()]
        .filter(note => !note.deleted_at && [note.title, note.preview, note.content].some(value => (value || '').toLowerCase().includes(needle)))
        .map(toNoteMeta);
    };
    const api = {
      getFolders: vi.fn().mockResolvedValue([]),
      getAllNotes: vi.fn().mockImplementation(async () => [...saved.values()].map(toNoteMeta)),
      getNotesByFolder: vi.fn().mockImplementation(async () => [...saved.values()].map(toNoteMeta)),
      getNoteById: vi.fn().mockImplementation(async id => saved.get(id) ?? null),
      getDrafts: vi.fn().mockResolvedValue([]), getTrashCount: vi.fn().mockResolvedValue(0), getTrashNotes: vi.fn().mockResolvedValue([]),
      getOpenStickyNotes: vi.fn().mockResolvedValue([]),
      getSetting: vi.fn().mockImplementation(async key => settings[key] ?? null),
      getSettings: vi.fn().mockImplementation(async () => settings),
      setSetting: vi.fn().mockImplementation(async (key, value) => { settings[key] = value; return true; }),
      saveNote: vi.fn().mockImplementation(async (note: Note) => { const copy = structuredClone(note); saved.set(copy.id, copy); return copy; }),
      searchNotes: vi.fn().mockImplementation(search),
      searchTrashNotes: vi.fn().mockResolvedValue([]),
      deleteNote: vi.fn().mockImplementation(async id => saved.delete(id)),
      saveDraft: vi.fn().mockResolvedValue(true), deleteDraft: vi.fn().mockResolvedValue(true),
      reportRendererError: vi.fn().mockResolvedValue(true),
    };
    vi.stubGlobal('cyberNotesAPI', new Proxy(api, { get(target, key) {
      if (key in target) return target[key as keyof typeof target];
      if (String(key).startsWith('on')) return () => () => {};
      return vi.fn().mockResolvedValue(true);
    } }));
    host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear();
    if (scrollToDescriptor) Object.defineProperty(Element.prototype, 'scrollTo', scrollToDescriptor);
    else delete (Element.prototype as Partial<Element>).scrollTo;
  });

  it('finds an empty note by its title', async () => {
    const noop = () => {};
    await act(async () => root.render(<MainApp language="es" onLanguageChange={noop} currentTheme="cyber-dark" onThemeChange={noop}
      colorIntensity={1} onIntensityChange={noop} onLock={noop} autoLockMinutes={0} onAutoLockChange={noop} />));
    const input = host.querySelector<HTMLInputElement>('#cybernotes-search-input')!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(input, 'Mi nota');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(window.cyberNotesAPI.searchNotes).toHaveBeenCalledWith('Mi nota');
    const ids = [...host.querySelectorAll<HTMLElement>('[data-notelist-container] .note-item')].map(card => card.dataset.noteId);
    expect(ids).toEqual(['empty']);
  });

  it('ignores a stale search response that resolves after a newer query', async () => {
    const noop = () => {};
    const pending = new Map<string, (rows: Note[]) => void>();
    const searchNotes = vi.mocked(window.cyberNotesAPI.searchNotes);
    searchNotes.mockImplementation((query: string) => new Promise<Note[]>(resolve => {
      pending.set(query, resolve);
    }));
    await act(async () => root.render(<MainApp language="es" onLanguageChange={noop} currentTheme="cyber-dark" onThemeChange={noop}
      colorIntensity={1} onIntensityChange={noop} onLock={noop} autoLockMinutes={0} onAutoLockChange={noop} />));
    const input = host.querySelector<HTMLInputElement>('#cybernotes-search-input')!;
    const typeQuery = async (value: string) => {
      await act(async () => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
        setter.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await act(async () => { await vi.advanceTimersByTimeAsync(260); });
    };

    await typeQuery('a');
    expect(searchNotes).toHaveBeenCalledWith('a');
    await typeQuery('ab');
    expect(searchNotes).toHaveBeenCalledWith('ab');

    // The newer query resolves first; the older response arrives afterwards.
    await act(async () => {
      pending.get('ab')!([toNoteMeta(saved.get('other')!)]);
      await Promise.resolve();
    });
    await act(async () => {
      pending.get('a')!([toNoteMeta(saved.get('empty')!)]);
      await Promise.resolve();
    });

    const ids = [...host.querySelectorAll<HTMLElement>('[data-notelist-container] .note-item')].map(card => card.dataset.noteId);
    expect(ids).toEqual(['other']);
  });

  it('persists a title typed on an empty note and finds it by that name', async () => {
    const noop = () => {};
    await act(async () => root.render(<MainApp language="es" onLanguageChange={noop} currentTheme="cyber-dark" onThemeChange={noop}
      colorIntensity={1} onIntensityChange={noop} onLock={noop} autoLockMinutes={0} onAutoLockChange={noop} />));
    const card = host.querySelector<HTMLElement>('[data-notelist-container] .note-item[data-note-id="empty"]')!;
    await act(async () => { card.click(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    const titleInput = host.querySelector<HTMLInputElement>('.title-input')!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(titleInput, 'Nombre nuevo');
      titleInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(900); });
    expect(saved.get('empty')?.title).toBe('Nombre nuevo');
  });
});
