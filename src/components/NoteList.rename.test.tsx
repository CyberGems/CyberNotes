// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NoteList from './NoteList';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('NoteList rename dialog', () => {
  let root: ReturnType<typeof createRoot>;
  let container: HTMLDivElement;
  let props: ComponentProps<typeof NoteList>;
  let list: HTMLDivElement;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.stubGlobal('cyberNotesAPI', {
      getOpenStickyNotes: vi.fn().mockResolvedValue([]), onStickyListChanged: () => () => {},
      getSetting: vi.fn().mockResolvedValue('false'), onSettingChanged: () => () => {},
      setSetting: vi.fn().mockResolvedValue(true),
      getSettings: vi.fn().mockImplementation(async () => ({
        note_list_view_mode: 'normal', note_list_group_by_date: 'false',
        note_list_collapsed_groups: '[]', note_list_floating_group_ready: 'true',
      })),
    });
    const noop = vi.fn();
    props = {
      language: 'es', notes: [{
        id: 'n0', title: 'Original', content: '', preview: 'Preview', pinned: 0,
        folder_id: null, created_at: '2026-10-29T12:00:00.000Z', updated_at: '2026-10-29T12:00:00.000Z',
      }], folders: [], selectedNoteId: 'n0', onSelectNote: noop, onCreateNote: noop, onRequestCreateFolder: noop,
      onDeleteNote: noop, onDeleteNotes: vi.fn().mockResolvedValue([]), onRestoreNote: noop,
      onRestoreAllTrash: noop, onPurgeNote: noop, onEmptyTrash: noop, trashCount: 0,
      onTogglePin: noop, onMoveNote: vi.fn().mockResolvedValue(undefined), onRenameNote: vi.fn(),
      onDuplicateNote: noop, selectedFolder: null, searchQuery: '', onSearch: vi.fn(),
    };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.querySelectorAll('[role="tooltip"]').forEach(el => el.remove());
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  async function openRename() {
    await act(async () => root.render(<NoteList {...props} />));
    list = container.querySelector<HTMLDivElement>('[data-notelist-container]')!;
    const card = list.querySelector<HTMLElement>('.note-item[data-note-id="n0"]')!;
    await act(async () => {
      card.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 180, clientY: 220 }));
    });
    const renameItem = [...document.body.querySelectorAll<HTMLButtonElement>('button')]
      .find(button => button.textContent?.trim() === 'Renombrar')!;
    expect(renameItem).toBeTruthy();
    await act(async () => {
      window.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      renameItem.click();
    });
    const input = document.querySelector<HTMLInputElement>('[data-leave-guard="modal"] input')!;
    expect(input).not.toBeNull();
    expect(document.activeElement).toBe(input);
    return input;
  }

  it('closes with the pointer and returns focus to the list without a tooltip', async () => {
    await openRename();
    const cancel = document.querySelector<HTMLButtonElement>('[data-leave-guard="modal"] .modal-action-btn.is-cancel')!;
    await act(async () => {
      window.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      window.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      cancel.click();
      vi.advanceTimersByTime(300);
    });
    expect(document.querySelector('[data-leave-guard="modal"]')).toBeNull();
    expect(document.activeElement).toBe(list);
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });

  it('saves on Enter and returns focus to the list', async () => {
    const input = await openRename();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(input, 'Renamed');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      vi.advanceTimersByTime(300);
    });
    expect(props.onRenameNote).toHaveBeenCalledWith('n0', 'Renamed');
    expect(document.querySelector('[data-leave-guard="modal"]')).toBeNull();
    expect(document.activeElement).toBe(list);
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });
});
