// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Sidebar from './Sidebar';

vi.mock('../utils/audio', () => ({ playSynthSound: vi.fn() }));
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('sidebar footer layout', () => {
  let root: ReturnType<typeof createRoot>;
  let container: HTMLDivElement;
  let props: ComponentProps<typeof Sidebar>;

  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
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
    props = {
      language: 'es', folders, selectedFolderId: null, noteCount: notes.length, trashCount: 0, allNotes: notes, stickyNoteIds: [],
      onSelectNote: noop, onSelectFolder: noop, onCreateFolder: noop, onUpdateFolder: noop, onDeleteFolder: noop,
      searchQuery: '', onSearch: noop, onMoveNote: noop, onTogglePin: noop, onDeleteNotes: vi.fn().mockResolvedValue([]), onToggleRail: noop,
      getAvailableColors: () => ({ all: ['#6c63e6'], available: ['#6c63e6'], usedColors: new Set() }),
    };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.querySelectorAll('[role="tooltip"]').forEach(el => el.remove());
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('anchors the new folder button and the collapse toggle to the footer', async () => {
    await act(async () => root.render(<Sidebar {...props} />));
    const footer = container.querySelector<HTMLElement>('[data-sidebar-footer]')!;
    const scroll = container.querySelector<HTMLElement>('[data-sidebar-scroll]')!;
    expect(footer).not.toBeNull();
    expect(scroll.contains(footer)).toBe(false);

    const newFolder = [...footer.querySelectorAll<HTMLButtonElement>('button')]
      .find(button => button.textContent?.includes('Nueva carpeta'));
    expect(newFolder).toBeDefined();
    expect(scroll.textContent).not.toContain('Nueva carpeta');

    const collapse = footer.querySelector<HTMLButtonElement>('button[aria-label^="Colapsar columna izquierda"]');
    expect(collapse).not.toBeNull();
    expect(container.querySelector('button[aria-label^="Colapsar columna izquierda"]')).toBe(collapse);
    expect(collapse!.getAttribute('aria-label')).toBe('Colapsar columna izquierda (Alt+I)');
    expect(newFolder!.previousElementSibling?.contains(collapse) || collapse!.parentElement === newFolder!.parentElement).toBe(true);
    expect(footer.style.padding).toBe('8px');

    const labels = [...container.querySelectorAll<HTMLButtonElement>('button')].map(button => button.textContent?.trim());
    expect(labels).not.toContain('Recientes');
    expect(labels).not.toContain('Bloquear');
  });

  it('keeps the expand toggle and new folder in the collapsed rail footer', async () => {
    await act(async () => root.render(<Sidebar {...props} rail />));
    const footer = container.querySelector<HTMLElement>('[data-sidebar-footer]')!;
    const expand = footer.querySelector<HTMLButtonElement>('button[aria-label^="Expandir columna izquierda"]');
    const newFolder = footer.querySelector<HTMLButtonElement>('button[aria-label="Nueva carpeta"]');
    expect(expand).not.toBeNull();
    expect(newFolder).not.toBeNull();
    expect(expand!.style.width).toBe('34px');
    expect(expand!.style.height).toBe('34px');
    expect(footer.textContent).not.toContain('Recientes');
    expect(footer.textContent).not.toContain('Bloquear');
  });

  it('opens and focuses the rail search when Ctrl+F asks for it', async () => {
    vi.useFakeTimers();
    try {
      await act(async () => root.render(<Sidebar {...props} rail />));
      await act(async () => { window.dispatchEvent(new Event('cybernotes:focus-search')); });
      await act(async () => { await vi.advanceTimersByTimeAsync(40); });
      const input = document.querySelector<HTMLInputElement>('#cybernotes-search-input');
      expect(input).not.toBeNull();
      expect(document.activeElement).toBe(input);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps each footer button identity across rail changes without morphing size', async () => {
    await act(async () => root.render(<Sidebar {...props} rail />));
    const railFooter = container.querySelector<HTMLElement>('[data-sidebar-footer]')!;
    const railToggle = railFooter.querySelector<HTMLButtonElement>('button[aria-label^="Expandir columna izquierda"]')!;
    const railNewFolder = railFooter.querySelector<HTMLButtonElement>('button[aria-label="Nueva carpeta"]')!;
    expect(railNewFolder.style.transition).not.toContain('all');
    expect(railToggle.style.transition).not.toContain('all');

    await act(async () => root.render(<Sidebar {...props} rail={false} />));
    const expandedFooter = container.querySelector<HTMLElement>('[data-sidebar-footer]')!;
    const expandedToggle = expandedFooter.querySelector<HTMLButtonElement>('button[aria-label^="Colapsar columna izquierda"]')!;
    const expandedNewFolder = [...expandedFooter.querySelectorAll<HTMLButtonElement>('button')]
      .find(button => button.textContent?.includes('Nueva carpeta'))!;
    expect(expandedToggle).toBe(railToggle);
    expect(expandedNewFolder).toBe(railNewFolder);
    expect(expandedNewFolder.style.transition).not.toContain('all');
    expect(expandedToggle.style.transition).not.toContain('all');
  });
});
