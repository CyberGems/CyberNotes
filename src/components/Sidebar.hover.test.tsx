// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Sidebar from './Sidebar';

vi.mock('../utils/audio', () => ({ playSynthSound: vi.fn() }));
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('sidebar row hover animation', () => {
  let root: ReturnType<typeof createRoot>;
  let container: HTMLDivElement;
  let sidebarProps: ComponentProps<typeof Sidebar>;

  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.stubGlobal('cyberNotesAPI', {
      getOpenStickyNotes: vi.fn().mockResolvedValue([]), onStickyListChanged: () => () => {},
      openStickyNote: vi.fn().mockResolvedValue(true),
      reportRendererError: vi.fn().mockResolvedValue(true),
      getSetting: vi.fn().mockResolvedValue('false'), onSettingChanged: () => () => {},
      setSetting: vi.fn().mockResolvedValue(true),
      getSettings: vi.fn().mockResolvedValue({}),
    });
    const noop = vi.fn();
    const notes = [{ id: 'n0', title: 'Note 0', content: '', preview: '', folder_id: null, pinned: 0, created_at: '2026-01-01', updated_at: '2026-01-01' }];
    const folders = [{ id: 'folder', name: 'Destination', icon: 'folder', color: '#6c63e6', sort_order: 0, created_at: '2026-01-01' }];
    sidebarProps = { language: 'es', folders, selectedFolderId: null, noteCount: notes.length, trashCount: 0, allNotes: notes, stickyNoteIds: [],
      onSelectNote: noop, onSelectFolder: noop, onCreateFolder: noop, onUpdateFolder: noop, onDeleteFolder: noop, onOpenSettings: noop, onLock: noop,
      searchQuery: '', onSearch: noop, onMoveNote: noop, onTogglePin: noop, onDeleteNotes: vi.fn().mockResolvedValue([]), onToggleRail: noop,
      getAvailableColors: () => ({ all: ['#6c63e6'], available: ['#6c63e6'], usedColors: new Set() }) };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('does not use a CSS transition on all properties that fights the hover tween', async () => {
    await act(async () => root.render(<Sidebar {...sidebarProps} />));
    const labels = ['Todas las notas', 'Favoritos', 'Notas flotantes', 'Sin carpeta', 'Papelera', 'Destination'];
    for (const label of labels) {
      const row = Array.from(container.querySelectorAll<HTMLButtonElement>('button'))
        .find(button => button.textContent?.includes(label));
      expect(row, `row ${label}`).toBeDefined();
      expect(row!.style.transition, `row ${label}`).not.toContain('all');
      expect(row!.style.transition, `row ${label}`).toContain('border-color');
    }
  });
});
