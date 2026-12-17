// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TitleBar from './TitleBar';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('./WelcomeGreeting', () => ({ default: () => null }));

describe('title bar recent and lock buttons', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    Object.defineProperty(window, 'cyberNotesAPI', {
      configurable: true,
      value: {
        isMaximized: vi.fn().mockResolvedValue(false),
        onMaximizedState: () => () => {},
        windowMaximizeToggle: vi.fn(),
      },
    });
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

  it('places Recent and Lock immediately left of Settings and opens the recent popover', async () => {
    const onLock = vi.fn();
    const onSelectNote = vi.fn();
    const onClearRecent = vi.fn();
    const recent = {
      notes: [{
        id: 'n1', title: 'Nota reciente', content: '', preview: 'Vista previa', pinned: 0,
        folder_id: null, created_at: '2026-12-16T08:00:00.000Z', updated_at: '2026-12-16T09:00:00.000Z',
      }],
      folders: [],
      openedHistory: {},
      recentClearedAt: 0,
      onClearRecent,
      onSelectNote,
    };
    await act(async () => root.render(
      <TitleBar language="es" onLock={onLock} onOpenSettings={vi.fn()} recent={recent} />,
    ));
    const buttons = [...container.querySelectorAll<HTMLButtonElement>('button')];
    const indexOf = (label: string) => buttons.findIndex(button => button.getAttribute('aria-label')?.startsWith(label));
    const recentIndex = indexOf('Notas recientes');
    const lockIndex = indexOf('Bloquear aplicación');
    const settingsIndex = buttons.findIndex(button => button.getAttribute('aria-label')?.includes('Configuración'));
    expect(recentIndex).toBeGreaterThan(-1);
    expect(lockIndex).toBeGreaterThan(recentIndex);
    expect(settingsIndex).toBeGreaterThan(lockIndex);
    expect(buttons[recentIndex].getAttribute('aria-label')).toBe('Notas recientes (Alt+N)');
    expect(buttons[lockIndex].getAttribute('aria-label')).toBe('Bloquear aplicación (Alt+B)');

    await act(async () => { buttons[lockIndex].click(); });
    expect(onLock).toHaveBeenCalledTimes(1);

    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', altKey: true })); });
    expect(onLock).toHaveBeenCalledTimes(2);

    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', altKey: true })); });
    const dialog = document.querySelector<HTMLElement>('[role="dialog"][aria-label="Notas recientes"]');
    expect(dialog).not.toBeNull();
    expect(dialog!.textContent).toContain('Editadas');
    expect(dialog!.textContent).toContain('Abiertas');
    expect(dialog!.textContent).toContain('Creadas');
    const noteButton = [...dialog!.querySelectorAll<HTMLButtonElement>('button')]
      .find(button => button.textContent?.includes('Nota reciente'))!;
    expect(noteButton).toBeTruthy();
    await act(async () => { noteButton.click(); });
    expect(onSelectNote).toHaveBeenCalledWith('n1');
    expect(document.querySelector('[role="dialog"][aria-label="Notas recientes"]')).toBeNull();
  });

  it('ignores the lock and recent shortcuts while typing in a text field', async () => {
    const onLock = vi.fn();
    const recent = {
      notes: [],
      folders: [],
      openedHistory: {},
      recentClearedAt: 0,
      onClearRecent: vi.fn(),
      onSelectNote: vi.fn(),
    };
    await act(async () => root.render(
      <TitleBar language="es" onLock={onLock} onOpenSettings={vi.fn()} recent={recent} />,
    ));
    const input = document.createElement('input');
    container.appendChild(input);
    input.focus();
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', altKey: true, bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', altKey: true, bubbles: true }));
    });
    expect(onLock).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"][aria-label="Notas recientes"]')).toBeNull();
  });
});
