// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import type { Editor } from '@tiptap/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NoteEditor from './NoteEditor';

vi.mock('@tiptap/react', async importOriginal => {
  const original = await importOriginal<typeof import('@tiptap/react')>();
  return { ...original, BubbleMenu: () => null };
});

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Hydration is keyed by note id on purpose. Re-running it when the note
// content or the draft cache changes would reset the editor mid-edit.
describe('NoteEditor hydration keying', () => {
  let root: ReturnType<typeof createRoot>;
  let container: HTMLDivElement;
  let editor: Editor;
  let scrollToDescriptor: PropertyDescriptor | undefined;

  const note = (id: string, content: string) => ({
    id, title: id, content, preview: '', folder_id: null, pinned: 0,
    created_at: '2026-01-01', updated_at: '2026-01-01',
  });
  const props = (): ComponentProps<typeof NoteEditor> => ({
    language: 'es',
    note: note('note-a', '<p>Alpha</p>'),
    onSave: vi.fn(), onCreateNote: vi.fn(), layoutMode: 1, onToggleLayout: vi.fn(),
    showLineCounter: false, showFloatingToolbar: false, showMinimap: false,
  });

  beforeEach(async () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    scrollToDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTo');
    Object.defineProperty(Element.prototype, 'scrollTo', { configurable: true, value: vi.fn() });
    vi.stubGlobal('cyberNotesAPI', {
      setUnsavedChanges: vi.fn(),
      onContextMenuData: () => () => {},
      setSetting: vi.fn().mockResolvedValue(true),
      getSetting: vi.fn().mockResolvedValue(null),
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    if (scrollToDescriptor) Object.defineProperty(Element.prototype, 'scrollTo', scrollToDescriptor);
    else Reflect.deleteProperty(Element.prototype, 'scrollTo');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function render(next: ComponentProps<typeof NoteEditor>) {
    await act(async () => root.render(<NoteEditor {...next} />));
    const dom = container.querySelector<HTMLElement>('.tiptap')!;
    editor = (dom as HTMLElement & { editor: Editor }).editor;
  }

  it('keeps a local edit when the same note changes, and hydrates a different note', async () => {
    const base = props();
    await render(base);
    expect(editor.getText()).toContain('Alpha');

    await act(async () => { editor.commands.insertContent(' edited'); });
    const edited = editor.getHTML();

    // The parent re-renders with new content for the same id: no re-hydration.
    await act(async () => root.render(<NoteEditor {...base} note={note('note-a', '<p>Alpha changed upstream</p>')} />));
    expect(editor.getHTML()).toBe(edited);

    // A different id does hydrate.
    await act(async () => root.render(<NoteEditor {...base} note={note('note-b', '<p>Beta</p>')} />));
    expect(editor.getText()).toContain('Beta');
  });

  it('flushes the pending edit when switching notes before the autosave debounce', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const base = { ...props(), autosaveEnabled: true, onSave };
    await render(base);

    // Edit, then switch immediately: the 500 ms debounce has not fired yet.
    await act(async () => { editor.commands.insertContent(' edited'); });
    const editedHtml = editor.getHTML();
    await act(async () => {
      await root.render(<NoteEditor {...base} note={note('note-b', '<p>Beta</p>')} />);
    });
    await act(async () => { await Promise.resolve(); });

    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0][0];
    expect(saved.id).toBe('note-a');
    expect(saved.content).toBe(editedHtml);
    expect(editor.getText()).toContain('Beta');
  });
});
