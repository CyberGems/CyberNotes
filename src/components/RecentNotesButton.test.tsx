// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RecentNotesButton from './RecentNotesButton';
import type { Note } from '../types';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const notes: Note[] = [
  { id: 'n1', title: 'Primera', content: '', preview: '', folder_id: null, pinned: 0, created_at: '2026-12-16T10:00:00.000Z', updated_at: '2026-12-16T10:00:00.000Z' },
  { id: 'n2', title: 'Segunda', content: '', preview: '', folder_id: null, pinned: 0, created_at: '2026-12-16T09:00:00.000Z', updated_at: '2026-12-16T09:00:00.000Z' },
  { id: 'n3', title: 'Tercera', content: '', preview: '', folder_id: null, pinned: 0, created_at: '2026-12-16T08:00:00.000Z', updated_at: '2026-12-16T08:00:00.000Z' },
];

function keydown(target: EventTarget, key: string) {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

describe('RecentNotesButton', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.querySelectorAll('[role="tooltip"]').forEach(el => el.remove());
    vi.restoreAllMocks();
  });

  async function render(onSelectNote = vi.fn(), overrides: { notes?: Note[]; openedHistory?: Record<string, number> } = {}) {
    await act(async () => root.render(
      <RecentNotesButton
        language="es"
        notes={overrides.notes ?? notes}
        folders={[]}
        openedHistory={overrides.openedHistory ?? {}}
        onSelectNote={onSelectNote}
      />,
    ));
    const button = container.querySelector<HTMLButtonElement>('button[aria-label^="Notas recientes"]')!;
    return { button, onSelectNote };
  }

  it('highlights the button while open and navigates notes with arrows, Home, End and Enter', async () => {
    const { button, onSelectNote } = await render();
    expect(button.classList.contains('recent-notes-btn')).toBe(true);
    expect(button.classList.contains('is-open')).toBe(false);

    await act(async () => { button.click(); });
    const dialog = document.querySelector<HTMLElement>('[role="dialog"][aria-label="Notas recientes"]')!;
    expect(dialog).not.toBeNull();
    expect(button.classList.contains('is-open')).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement?.textContent).toContain('Primera');

    await act(async () => { keydown(document.activeElement!, 'ArrowDown'); });
    expect(document.activeElement?.textContent).toContain('Segunda');
    await act(async () => { keydown(document.activeElement!, 'ArrowDown'); });
    expect(document.activeElement?.textContent).toContain('Tercera');
    await act(async () => { keydown(document.activeElement!, 'ArrowDown'); });
    expect(document.activeElement?.textContent).toContain('Primera');
    await act(async () => { keydown(document.activeElement!, 'ArrowUp'); });
    expect(document.activeElement?.textContent).toContain('Tercera');
    await act(async () => { keydown(document.activeElement!, 'Home'); });
    expect(document.activeElement?.textContent).toContain('Primera');
    await act(async () => { keydown(document.activeElement!, 'End'); });
    expect(document.activeElement?.textContent).toContain('Tercera');

    await act(async () => { keydown(document.activeElement!, 'Enter'); });
    expect(onSelectNote).toHaveBeenCalledWith('n3');
    expect(document.querySelector('[role="dialog"][aria-label="Notas recientes"]')).toBeNull();
    expect(button.classList.contains('is-open')).toBe(false);
    // Selecting a note leaves focus to the parent (the editor), not the button.
    expect(document.activeElement).not.toBe(button);
  });

  it('switches tabs with Left and Right and moves from the tabs into the list', async () => {
    await render(vi.fn(), { openedHistory: { n2: 200, n1: 100 } });
    const button = container.querySelector<HTMLButtonElement>('button[aria-label^="Notas recientes"]')!;
    await act(async () => { button.click(); });
    const dialog = document.querySelector<HTMLElement>('[role="dialog"][aria-label="Notas recientes"]')!;
    const tabs = [...dialog.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    expect(tabs).toHaveLength(3);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');

    await act(async () => { tabs[0].focus(); keydown(tabs[0], 'ArrowRight'); });
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tabs[1]);

    await act(async () => { keydown(tabs[1], 'ArrowDown'); });
    expect(document.activeElement?.textContent).toContain('Segunda');

    await act(async () => { tabs[1].focus(); keydown(tabs[1], 'ArrowLeft'); });
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tabs[0]);

    await act(async () => { keydown(document.activeElement!, 'Escape'); });
    expect(document.querySelector('[role="dialog"][aria-label="Notas recientes"]')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('focuses the active tab when there are no recent notes and closes with Escape', async () => {
    await render(vi.fn(), { notes: [] });
    const button = container.querySelector<HTMLButtonElement>('button[aria-label^="Notas recientes"]')!;
    await act(async () => { button.click(); });
    const dialog = document.querySelector<HTMLElement>('[role="dialog"][aria-label="Notas recientes"]')!;
    expect(dialog.textContent).toContain('Sin notas');
    expect(document.activeElement?.getAttribute('role')).toBe('tab');

    await act(async () => { keydown(document.activeElement!, 'Escape'); });
    expect(document.querySelector('[role="dialog"][aria-label="Notas recientes"]')).toBeNull();
    expect(document.activeElement).toBe(button);
  });
});
