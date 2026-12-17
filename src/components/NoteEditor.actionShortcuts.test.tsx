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

describe('NoteEditor note action shortcuts', () => {
  const scrollToDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTo');
  const rangeRectsDescriptor = Object.getOwnPropertyDescriptor(Range.prototype, 'getClientRects');
  const rangeRectDescriptor = Object.getOwnPropertyDescriptor(Range.prototype, 'getBoundingClientRect');
  let root: ReturnType<typeof createRoot>;
  let container: HTMLDivElement;
  const note: Note = {
    id: 'n1', title: 'Nota', content: '<p>Cuerpo</p>', preview: '', folder_id: null, pinned: 0,
    created_at: '2026-01-01', updated_at: '2026-01-01',
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    Object.defineProperty(Element.prototype, 'scrollTo', { configurable: true, value: vi.fn() });
    Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: () => [] });
    Object.defineProperty(Range.prototype, 'getBoundingClientRect', { configurable: true, value: () => new DOMRect(0, 0, 0, 0) });
    vi.stubGlobal('cyberNotesAPI', { setUnsavedChanges: vi.fn(), saveNote: vi.fn().mockResolvedValue(note) });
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
    if (rangeRectDescriptor) Object.defineProperty(Range.prototype, 'getBoundingClientRect', rangeRectDescriptor);
    else delete (Range.prototype as Partial<Range>).getBoundingClientRect;
  });

  it('runs note action shortcuts while the editor has focus and leaves claimed chords to the editor', async () => {
    const onAutoUnlockCapsLockChange = vi.fn();
    const props: ComponentProps<typeof NoteEditor> = {
      language: 'es', note, onSave: vi.fn(), onCreateNote: vi.fn(),
      layoutMode: 1, onToggleLayout: vi.fn(), showFloatingToolbar: false,
      autoUnlockCapsLock: false, onAutoUnlockCapsLockChange,
    };
    await act(async () => root.render(<NoteEditor {...props} />));
    await act(async () => { vi.advanceTimersByTime(0); });
    const editorDom = container.querySelector<HTMLElement>('.ProseMirror')!;
    expect(editorDom).not.toBeNull();
    editorDom.focus();
    await act(async () => {
      editorDom.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', altKey: true, bubbles: true, cancelable: true }));
    });
    expect(container.querySelector('textarea[readonly]')).not.toBeNull();

    await act(async () => {
      editorDom.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', altKey: true, bubbles: true, cancelable: true }));
    });
    expect(onAutoUnlockCapsLockChange).not.toHaveBeenCalled();
  });
});
