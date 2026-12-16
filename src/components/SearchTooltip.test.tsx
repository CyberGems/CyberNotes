// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NoteList from './NoteList';
import Sidebar from './Sidebar';

vi.mock('../utils/audio', () => ({ playSynthSound: vi.fn() }));
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('search bar tooltip', () => {
  let root: ReturnType<typeof createRoot>;
  let container: HTMLDivElement;
  let sidebarProps: ComponentProps<typeof Sidebar>;
  let listProps: ComponentProps<typeof NoteList>;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
    vi.stubGlobal('cyberNotesAPI', {
      getOpenStickyNotes: vi.fn().mockResolvedValue([]), onStickyListChanged: () => () => {},
      openStickyNote: vi.fn().mockResolvedValue(true),
      reportRendererError: vi.fn().mockResolvedValue(true),
      getSetting: vi.fn().mockResolvedValue('false'), onSettingChanged: () => () => {},
      setSetting: vi.fn().mockResolvedValue(true),
      getSettings: vi.fn().mockImplementation(async () => ({
        note_list_view_mode: 'normal', note_list_group_by_date: 'false',
        note_list_collapsed_groups: '[]', note_list_floating_group_ready: 'true',
      })),
    });
    const noop = vi.fn();
    const notes = [{ id: 'n0', title: 'Note 0', content: '', preview: '', folder_id: null, pinned: 0, created_at: '2026-01-01', updated_at: '2026-01-01' }];
    const folders: ComponentProps<typeof Sidebar>['folders'] = [];
    sidebarProps = {
      language: 'es', folders, selectedFolderId: null, noteCount: notes.length, trashCount: 0, allNotes: notes, stickyNoteIds: [],
      onSelectNote: noop, onSelectFolder: noop, onCreateFolder: noop, onUpdateFolder: noop, onDeleteFolder: noop, onOpenSettings: noop, onLock: noop,
      searchQuery: '', onSearch: noop, onMoveNote: noop, onTogglePin: noop, onDeleteNotes: vi.fn().mockResolvedValue([]), onToggleRail: noop,
      getAvailableColors: () => ({ all: [], available: [], usedColors: new Set() }),
    };
    listProps = {
      language: 'es', notes, folders, selectedNoteId: 'n0', onSelectNote: noop, onCreateNote: noop, onRequestCreateFolder: noop,
      onDeleteNote: noop, onDeleteNotes: vi.fn().mockResolvedValue([]), onRestoreNote: noop, onRestoreAllTrash: noop, onPurgeNote: noop,
      onEmptyTrash: noop, trashCount: 0, onTogglePin: noop, onMoveNote: noop, onRenameNote: noop, onDuplicateNote: noop,
      selectedFolder: null, searchQuery: '', singleColumn: true,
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

  async function hover(element: HTMLElement) {
    await act(async () => {
      element.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      vi.advanceTimersByTime(300);
    });
    return document.querySelector<HTMLElement>('[role="tooltip"]');
  }

  async function unhover(element: HTMLElement) {
    await act(async () => {
      element.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    });
  }

  it('shows the focus shortcut until the sidebar search bar is focused or dirty', async () => {
    await act(async () => root.render(<Sidebar {...sidebarProps} />));
    const input = container.querySelector<HTMLInputElement>('#cybernotes-search-input')!;

    let tip = await hover(input);
    expect(tip?.textContent).toContain('Ctrl+F');
    expect(tip?.textContent).not.toContain('Esc');
    await unhover(input);

    await act(async () => {
      input.focus();
      vi.advanceTimersByTime(300);
    });
    tip = document.querySelector<HTMLElement>('[role="tooltip"]');
    expect(tip?.textContent).toContain('Esc');
    expect(tip?.textContent).not.toContain('Ctrl+F');

    await act(async () => { input.blur(); });
    expect(document.querySelector('[role="tooltip"]')).toBeNull();

    sidebarProps = { ...sidebarProps, searchQuery: 'nota' };
    await act(async () => root.render(<Sidebar {...sidebarProps} />));
    tip = await hover(input);
    expect(tip?.textContent).toContain('Esc');
    expect(tip?.textContent).not.toContain('Ctrl+F');
  });

  it('shows the focus shortcut until the single-column note list search bar is focused or dirty', async () => {
    await act(async () => root.render(<NoteList {...listProps} />));
    const input = container.querySelector<HTMLInputElement>('input[type="text"]')!;

    let tip = await hover(input);
    expect(tip?.textContent).toContain('Ctrl+F');
    expect(tip?.textContent).not.toContain('Esc');
    await unhover(input);

    await act(async () => {
      input.focus();
      vi.advanceTimersByTime(300);
    });
    tip = document.querySelector<HTMLElement>('[role="tooltip"]');
    expect(tip?.textContent).toContain('Esc');
    expect(tip?.textContent).not.toContain('Ctrl+F');

    await act(async () => { input.blur(); });
    listProps = { ...listProps, searchQuery: 'nota' };
    await act(async () => root.render(<NoteList {...listProps} />));
    tip = await hover(input);
    expect(tip?.textContent).toContain('Esc');
    expect(tip?.textContent).not.toContain('Ctrl+F');
  });

  it('closes the rail search popup back to its button without opening the tooltip', async () => {
    await act(async () => root.render(<Sidebar {...sidebarProps} rail />));
    const searchButton = container.querySelector<HTMLButtonElement>('button[aria-label="Buscar notas..."]')!;
    expect(searchButton).not.toBeNull();
    await act(async () => {
      searchButton.click();
    });
    await act(async () => {
      vi.advanceTimersByTime(40);
    });
    const input = document.querySelector<HTMLInputElement>('[data-rail-search] input')!;
    expect(input).not.toBeNull();
    expect(document.activeElement).toBe(input);

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      vi.advanceTimersByTime(300);
    });
    expect(document.querySelector('[data-rail-search]')).toBeNull();
    expect(document.activeElement).toBe(searchButton);
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });
});
