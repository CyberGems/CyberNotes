// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NoteList from './NoteList';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const iso = (year: number, month: number, day: number, hour = 12) => new Date(year, month, day, hour).toISOString();

describe('NoteList date group order', () => {
  let root: ReturnType<typeof createRoot>;
  let container: HTMLDivElement;
  let props: ComponentProps<typeof NoteList>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 16, 12, 0, 0));
    localStorage.clear();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.stubGlobal('cyberNotesAPI', {
      getOpenStickyNotes: vi.fn().mockResolvedValue([]), onStickyListChanged: () => () => {},
      getSetting: vi.fn().mockResolvedValue('true'), onSettingChanged: () => () => {},
      setSetting: vi.fn().mockResolvedValue(true),
      getSettings: vi.fn().mockResolvedValue({
        note_list_view_mode: 'normal', note_list_group_by_date: 'true',
        note_list_collapsed_groups: '[]', note_list_floating_group_ready: 'true',
      }),
    });
    const noop = vi.fn();
    const note = (id: string, title: string, updatedAt: string, pinned: number) => ({
      id, title, content: '', preview: 'Preview', pinned,
      folder_id: null, created_at: updatedAt, updated_at: updatedAt,
    });
    props = {
      language: 'es',
      notes: [
        note('pinned-week', 'Pinned week', iso(2026, 11, 14), 1),
        note('pinned-month', 'Pinned month', iso(2026, 10, 28), 1),
        note('today', 'Today note', iso(2026, 11, 16, 8), 0),
        note('yesterday', 'Yesterday note', iso(2026, 11, 15, 15), 0),
        note('week', 'Week note', iso(2026, 11, 12), 0),
        note('month', 'Month note', iso(2026, 10, 10), 0),
      ],
      folders: [], selectedNoteId: null, onSelectNote: noop, onCreateNote: noop, onRequestCreateFolder: noop,
      onDeleteNote: noop, onDeleteNotes: vi.fn().mockResolvedValue([]), onRestoreNote: noop,
      onRestoreAllTrash: noop, onPurgeNote: noop, onEmptyTrash: noop, trashCount: 0,
      onTogglePin: noop, onMoveNote: vi.fn().mockResolvedValue(undefined), onRenameNote: noop, onDuplicateNote: noop,
      selectedFolder: null, searchQuery: '', onSearch: vi.fn(),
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

  it('orders date groups chronologically even when old pinned notes are listed first', async () => {
    await act(async () => root.render(<NoteList {...props} />));
    const titles = [...container.querySelectorAll('.note-group-title')].map(el => el.textContent?.trim());
    expect(titles).toEqual(['Hoy', 'Ayer', 'Últimos 7 días', 'Últimos 30 días', 'Noviembre']);

    const groups = [...container.querySelectorAll('.note-group')];
    const yesterdayGroup = groups[titles.indexOf('Ayer')];
    expect(yesterdayGroup.querySelector('.note-item[data-note-id="yesterday"]')).not.toBeNull();

    const weekGroup = groups[titles.indexOf('Últimos 7 días')];
    const weekIds = [...weekGroup.querySelectorAll<HTMLElement>('.note-item[data-note-id]')].map(el => el.dataset.noteId);
    expect(weekIds).toEqual(['pinned-week', 'week']);
  });

  it('refreshes date groups when the calendar day rolls over at midnight', async () => {
    vi.setSystemTime(new Date(2026, 11, 16, 23, 59, 50));
    props.notes = [
      {
        id: 'late', title: 'Late note', content: '', preview: 'Preview', pinned: 0,
        folder_id: null, created_at: iso(2026, 11, 16, 20), updated_at: iso(2026, 11, 16, 20),
      },
      {
        id: 'prev', title: 'Prev note', content: '', preview: 'Preview', pinned: 0,
        folder_id: null, created_at: iso(2026, 11, 15, 15), updated_at: iso(2026, 11, 15, 15),
      },
    ];
    await act(async () => root.render(<NoteList {...props} />));
    const titles = () => [...container.querySelectorAll('.note-group-title')].map(el => el.textContent?.trim());
    expect(titles()).toEqual(['Hoy', 'Ayer']);

    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(titles()).toEqual(['Ayer', 'Últimos 7 días']);
  });
});
