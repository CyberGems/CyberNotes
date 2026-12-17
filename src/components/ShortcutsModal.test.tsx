// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ShortcutsModal from './ShortcutsModal';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function setInputValue(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('ShortcutsModal', () => {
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

  it('lists shortcut groups, filters by action or chord, and closes with Escape or the close button', async () => {
    const onClose = vi.fn();
    await act(async () => root.render(<ShortcutsModal language="es" onClose={onClose} />));
    const dialog = container.querySelector<HTMLElement>('[role="dialog"][aria-label="Atajos de teclado"]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain('General');
    expect(dialog.textContent).toContain('Nueva nota');
    expect(dialog.textContent).toContain('Bloquear aplicación');
    const input = dialog.querySelector<HTMLInputElement>('input')!;
    expect(document.activeElement).toBe(input);

    await act(async () => { setInputValue(input, 'bloquear'); });
    expect(dialog.textContent).toContain('Bloquear aplicación');
    expect(dialog.textContent).not.toContain('Nueva nota');
    expect(dialog.querySelector('.shortcuts-keys')!.textContent).toContain('Alt');

    await act(async () => { setInputValue(input, 'alt+n'); });
    expect(dialog.textContent).toContain('Notas recientes');
    expect(dialog.textContent).not.toContain('Bloquear aplicación');

    await act(async () => { setInputValue(input, 'zzzz'); });
    expect(dialog.textContent).toContain('Ningún atajo coincide con tu búsqueda');

    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(onClose).toHaveBeenCalledTimes(1);

    const close = dialog.querySelector<HTMLButtonElement>('button[aria-label="Cerrar"]')!;
    expect(close.classList.contains('btn-icon')).toBe(true);
    expect(close.querySelector('svg')).not.toBeNull();
    await act(async () => { close.click(); });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
