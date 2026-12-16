// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Note } from '../types';
import StickyNoteApp from './StickyNoteApp';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('./GlobalErrorToast', () => ({ default: () => null }));
vi.mock('./Tooltip', () => ({ default: ({ children }: { children: React.ReactNode }) => children }));

const note: Note = {
  id: 'sticky-1',
  folder_id: null,
  title: 'Example title',
  content: '<p>Body</p>',
  preview: 'Body',
  thumb: '',
  pinned: 0,
  created_at: '2026-10-03T00:00:00.000Z',
  updated_at: '2026-10-03T00:00:00.000Z',
  deleted_at: null,
};

describe('floating note footer toolbar', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.parentElement?.classList.contains('sticky-note-footer') ? 160 : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const width = this.hasAttribute('data-sticky-toolbar-unit')
        ? (this.dataset.stickyToolbarId ? 30 : 24)
        : 0;
      return {
        width, height: 24, top: 0, left: 0, right: width, bottom: 24, x: 0, y: 0,
        toJSON: () => ({}),
      } as DOMRect;
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('moves trailing controls into a More menu when the footer is narrow', async () => {
    Object.defineProperty(window, 'cyberNotesAPI', {
      configurable: true,
      value: {
        getSettings: vi.fn().mockResolvedValue({}),
        isSessionLocked: vi.fn().mockResolvedValue(false),
        getStickyConfig: vi.fn().mockResolvedValue({ color: 'cyber-yellow', opacity: 0.7 }),
        getNoteById: vi.fn().mockResolvedValue(note),
        setStickyWindowChrome: vi.fn(),
        onNoteUpdated: () => () => {},
        onNoteDeleted: () => () => {},
        onForceLock: () => () => {},
        onContextMenuData: () => () => {},
      },
    });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    try {
      await act(async () => root.render(<StickyNoteApp noteId={note.id} />));
      const footer = container.querySelector('.sticky-note-footer')!;
      const visibleUnits = footer.querySelectorAll('[data-sticky-toolbar-id]');
      expect(visibleUnits.length).toBe(4);
      expect(Array.from(visibleUnits).map(unit => (unit as HTMLElement).dataset.stickyToolbarId)).toEqual([
        'undo', 'redo', 'bold', 'italic',
      ]);

      const moreButton = footer.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
      expect(moreButton).not.toBeNull();
      expect(moreButton.textContent).toContain('12');
      await act(async () => moreButton.click());
      const menu = document.body.querySelector('[data-sticky-more-menu]');
      expect(menu).not.toBeNull();
      expect(menu!.querySelectorAll('.word-menu-item').length).toBe(12);
      expect(menu!.textContent).toContain('Font');

      await act(async () => {
        document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      });
      expect(document.body.querySelector('[data-sticky-more-menu]')).toBeNull();
    } finally {
      await act(async () => root.unmount());
      container.remove();
    }
  });
});
