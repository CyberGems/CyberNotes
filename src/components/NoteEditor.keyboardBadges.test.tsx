// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NoteEditor from './NoteEditor';
import type { Note } from '../types';

vi.mock('@tiptap/react', async importOriginal => {
  const original = await importOriginal<typeof import('@tiptap/react')>();
  return { ...original, BubbleMenu: () => null };
});

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('NoteEditor keyboard badges', () => {
  const scrollToDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTo');
  const rangeRectsDescriptor = Object.getOwnPropertyDescriptor(Range.prototype, 'getClientRects');
  let root: ReturnType<typeof createRoot>;
  let container: HTMLDivElement;
  const note: Note = {
    id: 'first', title: 'First note', content: '<p>First body</p>', preview: '',
    folder_id: null, pinned: 0, created_at: '2026-01-01', updated_at: '2026-01-01',
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    Object.defineProperty(Element.prototype, 'scrollTo', { configurable: true, value: vi.fn() });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    if (scrollToDescriptor) Object.defineProperty(Element.prototype, 'scrollTo', scrollToDescriptor);
    else delete (Element.prototype as Partial<Element>).scrollTo;
    if (rangeRectsDescriptor) Object.defineProperty(Range.prototype, 'getClientRects', rangeRectsDescriptor);
    else delete (Range.prototype as Partial<Range>).getClientRects;
  });

  function renderEditor(overrides: Partial<ComponentProps<typeof NoteEditor>> = {}) {
    const props: ComponentProps<typeof NoteEditor> = {
      language: 'es', note, notes: [note], openNoteIds: ['first'],
      onSave: vi.fn(), onCreateNote: vi.fn(), onSelectNote: vi.fn(),
      layoutMode: 1, onToggleLayout: vi.fn(), showFloatingToolbar: false,
      ...overrides,
    };
    return act(async () => root.render(<NoteEditor {...props} />));
  }

  it('toggles INS through the system worker and reflects the returned state', async () => {
    const toggleInsertLock = vi.fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    vi.stubGlobal('cyberNotesAPI', { setUnsavedChanges: vi.fn(), toggleInsertLock });

    await renderEditor();
    const badge = [...container.querySelectorAll<HTMLButtonElement>('.kb-badge')]
      .find(button => button.textContent === 'INS')!;
    expect(badge).toBeTruthy();
    expect(badge.getAttribute('aria-pressed')).toBe('false');

    await act(async () => {
      badge.click();
      await Promise.resolve();
    });
    expect(toggleInsertLock).toHaveBeenCalledTimes(1);
    expect(badge.getAttribute('aria-pressed')).toBe('true');

    await act(async () => {
      badge.click();
      await Promise.resolve();
    });
    expect(toggleInsertLock).toHaveBeenCalledTimes(2);
    expect(badge.getAttribute('aria-pressed')).toBe('false');
  });

  it('falls back to a local toggle when the system worker is unavailable', async () => {
    const toggleInsertLock = vi.fn().mockResolvedValue(null);
    vi.stubGlobal('cyberNotesAPI', { setUnsavedChanges: vi.fn(), toggleInsertLock });

    await renderEditor();
    const badge = [...container.querySelectorAll<HTMLButtonElement>('.kb-badge')]
      .find(button => button.textContent === 'INS')!;

    await act(async () => {
      badge.click();
      await Promise.resolve();
    });
    expect(badge.getAttribute('aria-pressed')).toBe('true');
  });

  it('syncs the INS badge with the system state when returning to the app', async () => {
    const checkInsertLock = vi.fn()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    vi.stubGlobal('cyberNotesAPI', { setUnsavedChanges: vi.fn(), checkInsertLock });

    await renderEditor();
    await act(async () => { await Promise.resolve(); });
    const badge = [...container.querySelectorAll<HTMLButtonElement>('.kb-badge')]
      .find(button => button.textContent === 'INS')!;
    expect(badge.getAttribute('aria-pressed')).toBe('false');

    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await Promise.resolve();
    });
    expect(checkInsertLock).toHaveBeenCalledTimes(2);
    expect(badge.getAttribute('aria-pressed')).toBe('true');
  });

  it('updates the INS badge when the global watcher reports an Insert change', async () => {
    let listener: ((change: { key: string; active: boolean }) => void) | null = null;
    const onLockKeyChanged = vi.fn((callback: (change: { key: string; active: boolean }) => void) => {
      listener = callback;
      return () => {};
    });
    vi.stubGlobal('cyberNotesAPI', { setUnsavedChanges: vi.fn(), checkInsertLock: vi.fn().mockResolvedValue(null), onLockKeyChanged });

    await renderEditor({ capsLockSoundScope: 'global', capsLockSound: 'off' });
    const badge = [...container.querySelectorAll<HTMLButtonElement>('.kb-badge')]
      .find(button => button.textContent === 'INS')!;
    expect(badge.getAttribute('aria-pressed')).toBe('false');

    await act(async () => {
      listener?.({ key: 'insert', active: true });
    });
    expect(badge.getAttribute('aria-pressed')).toBe('true');
  });
});
