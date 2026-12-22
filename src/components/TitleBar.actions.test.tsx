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

  it('fires view, lock, recent and menu shortcuts while the editor has focus', async () => {
    const onLock = vi.fn();
    const onCycleLayout = vi.fn();
    const recent = {
      notes: [], folders: [], openedHistory: {}, recentClearedAt: 0,
      onClearRecent: vi.fn(), onSelectNote: vi.fn(),
    };
    await act(async () => root.render(
      <TitleBar language="es" onLock={onLock} onCycleLayout={onCycleLayout} layoutMode={2} onOpenSettings={vi.fn()} recent={recent} />,
    ));
    const editor = document.createElement('div');
    editor.className = 'ProseMirror';
    editor.setAttribute('contenteditable', 'true');
    editor.tabIndex = 0;
    container.appendChild(editor);
    editor.focus();
    await act(async () => {
      editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', altKey: true, bubbles: true }));
      editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', altKey: true, bubbles: true }));
      editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', altKey: true, bubbles: true }));
    });
    expect(onCycleLayout).toHaveBeenCalledTimes(1);
    expect(onLock).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[role="dialog"][aria-label="Notas recientes"]')).not.toBeNull();
  });

  it('opens the More options menu with Alt+O and leaves Alt+M to the editor character map', async () => {
    await act(async () => root.render(
      <TitleBar language="es" onOpenSettings={vi.fn()} />,
    ));
    const editor = document.createElement('div');
    editor.className = 'ProseMirror';
    editor.setAttribute('contenteditable', 'true');
    editor.tabIndex = 0;
    container.appendChild(editor);
    editor.focus();
    await act(async () => {
      editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', altKey: true, bubbles: true }));
    });
    expect(document.querySelector('[role="menu"][aria-label="Más opciones"]')).toBeNull();
    await act(async () => {
      editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', altKey: true, bubbles: true }));
    });
    expect(document.querySelector('[role="menu"][aria-label="Más opciones"]')).not.toBeNull();
  });

  it('renders the adaptive tokenized icon and soft-tinted wordmark in the title bar', async () => {
    await act(async () => root.render(
      <TitleBar language="es" onOpenSettings={vi.fn()} />,
    ));
    const brandingBtn = container.querySelector<HTMLElement>('.titlebar-branding-btn')!;
    expect(brandingBtn.querySelector('img[src="icon.png"]')).toBeNull();
    const svg = brandingBtn.querySelector('svg');
    expect(svg).not.toBeNull();
    const svgMarkup = svg!.outerHTML;
    expect(svgMarkup).toContain('var(--brand-base');
    expect(svgMarkup).toContain('var(--brand-mid');
    expect(svgMarkup).toContain('var(--brand-line');

    const branding = container.querySelector<HTMLElement>('.branding-text')!;
    expect(branding.style.fontSize).toBe('calc(13.5px * var(--ui-scale))');
    expect(branding.textContent).toBe('CyberNotes');
    const prefix = branding.querySelector<HTMLElement>('.branding-prefix')!;
    expect(prefix.textContent).toBe('Cyber');
    expect(prefix.style.fontWeight).toBe('550');
    expect(prefix.style.opacity).toBe('0.8');
    const suffix = branding.querySelector<HTMLElement>('.branding-suffix')!;
    expect(suffix.textContent).toBe('Notes');
    expect(suffix.style.fontWeight).toBe('600');
    expect(suffix.style.color).toContain('--brand-wordmark-suffix');
  });

  it('opens About with F1 outside text fields and dialogs', async () => {
    const onOpenAbout = vi.fn();
    await act(async () => root.render(
      <TitleBar language="es" onOpenAbout={onOpenAbout} onOpenSettings={vi.fn()} />,
    ));
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F1' })); });
    expect(onOpenAbout).toHaveBeenCalledTimes(1);
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    container.appendChild(dialog);
    await act(async () => { dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'F1', bubbles: true })); });
    expect(onOpenAbout).toHaveBeenCalledTimes(1);
  });
});
