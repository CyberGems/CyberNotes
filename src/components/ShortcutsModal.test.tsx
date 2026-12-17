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
    vi.unstubAllGlobals();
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
  it('filters by group, highlights matches and moves through results with the arrow keys', async () => {
    const onClose = vi.fn();
    await act(async () => root.render(<ShortcutsModal language="es" onClose={onClose} />));
    const dialog = container.querySelector<HTMLElement>('[role="dialog"]')!;
    const input = dialog.querySelector<HTMLInputElement>('input')!;
    const filters = () => Array.from(dialog.querySelectorAll<HTMLButtonElement>('.shortcuts-filter'));
    const rows = () => Array.from(dialog.querySelectorAll<HTMLElement>('.shortcuts-row'));

    expect(filters().map(button => button.textContent)).toEqual(['Todos', 'Personalizados', 'General', 'Vista', 'Nota actual', 'Lista de notas', 'Exportar', 'Editor', 'Ventana global']);
    expect(filters()[0].getAttribute('aria-pressed')).toBe('true');
    const chip = (label: string) => filters().find(button => button.textContent === label)!;

    await act(async () => { chip('Lista de notas').click(); });
    expect(chip('Lista de notas').getAttribute('aria-pressed')).toBe('true');
    expect(dialog.textContent).toContain('Nota siguiente');
    expect(dialog.textContent).toContain('Seleccionar todas las notas');
    expect(dialog.textContent).not.toContain('Nueva nota');

    await act(async () => { chip('Editor').click(); });
    expect(chip('Editor').getAttribute('aria-pressed')).toBe('true');
    expect(chip('Todos').getAttribute('aria-pressed')).toBe('false');
    expect(dialog.textContent).toContain('Deshacer');
    expect(dialog.textContent).toContain('Negrita');
    expect(dialog.textContent).not.toContain('Nueva nota');

    await act(async () => { setInputValue(input, 'ctrl'); });
    expect(dialog.querySelectorAll('.shortcuts-label mark').length + dialog.querySelectorAll('.shortcuts-key mark').length).toBeGreaterThan(0);
    expect(Array.from(dialog.querySelectorAll('.shortcuts-key mark')).some(mark => mark.textContent === 'Ctrl')).toBe(true);

    await act(async () => { setInputValue(input, 'bloquear'); });
    expect(dialog.textContent).toContain('Ningún atajo coincide con tu búsqueda');

    await act(async () => { chip('Todos').click(); });
    expect(dialog.querySelector('.shortcuts-label mark')!.textContent).toBe('Bloquear');

    await act(async () => { setInputValue(input, ''); });
    expect(rows().length).toBeGreaterThan(1);
    expect(dialog.querySelectorAll('.shortcuts-row-active').length).toBe(0);

    const press = async (key: string) => {
      await act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); });
    };
    await press('ArrowDown');
    expect(rows()[0].classList.contains('shortcuts-row-active')).toBe(true);
    expect(rows()[0].dataset.active).toBe('true');
    await press('ArrowDown');
    expect(rows()[1].classList.contains('shortcuts-row-active')).toBe(true);
    await press('ArrowUp');
    await press('ArrowUp');
    expect(rows()[rows().length - 1].classList.contains('shortcuts-row-active')).toBe(true);

    await act(async () => { setInputValue(input, 'nueva'); });
    expect(dialog.querySelectorAll('.shortcuts-row-active').length).toBe(0);
  });

  it('copies the active shortcut with Enter or by clicking a row and reports the result', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const descriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    try {
      const onClose = vi.fn();
      await act(async () => root.render(<ShortcutsModal language="es" onClose={onClose} />));
      const dialog = container.querySelector<HTMLElement>('[role="dialog"]')!;
      const input = dialog.querySelector<HTMLInputElement>('input')!;

      await act(async () => { setInputValue(input, 'nueva nota'); });
      await act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); });
      await act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
      expect(writeText).toHaveBeenLastCalledWith('Ctrl+N');
      expect(dialog.querySelector('.shortcuts-feedback')?.textContent).toContain('Copiado');
      expect(dialog.querySelector('[role="status"]')?.textContent).toBe('Copiado');

      writeText.mockClear();
      const rows = dialog.querySelectorAll<HTMLButtonElement>('.shortcuts-row-main');
      expect(rows.length).toBe(1);
      await act(async () => { rows[0].click(); });
      expect(writeText).toHaveBeenLastCalledWith('Ctrl+N');

      writeText.mockRejectedValueOnce(new Error('denied'));
      await act(async () => {
        rows[0].click();
        await Promise.resolve();
      });
      expect(dialog.querySelector('.shortcuts-feedback')?.textContent).toContain('Error al copiar');
      expect(dialog.querySelector('[role="status"]')?.textContent).toBe('Error al copiar');
    } finally {
      if (descriptor) Object.defineProperty(navigator, 'clipboard', descriptor);
      else Reflect.deleteProperty(navigator, 'clipboard');
    }
  });

  it('lists global window shortcuts and filters customized ones against their defaults', async () => {
    vi.stubGlobal('cyberNotesAPI', {
      getSetting: vi.fn(async (key: string) => {
        if (key === 'toggle_hotkey') return 'Ctrl+Alt+N';
        if (key === 'sticky_toggle_hotkey') return 'disabled';
        return null;
      }),
    });
    await act(async () => root.render(<ShortcutsModal language="es" onClose={() => {}} />));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    const dialog = container.querySelector<HTMLElement>('[role="dialog"]')!;
    const filters = () => Array.from(dialog.querySelectorAll<HTMLButtonElement>('.shortcuts-filter'));
    const rows = () => Array.from(dialog.querySelectorAll<HTMLButtonElement>('.shortcuts-row'));

    expect(filters().map(button => button.textContent)).toEqual([
      'Todos', 'Personalizados (2)', 'General', 'Vista', 'Nota actual', 'Lista de notas', 'Exportar', 'Editor', 'Ventana global',
    ]);
    expect(dialog.textContent).toContain('Mostrar u ocultar CyberNotes');
    expect(dialog.textContent).toContain('Mostrar u ocultar notas flotantes');

    await act(async () => { filters()[1].click(); });
    expect(filters()[1].getAttribute('aria-pressed')).toBe('true');
    expect(rows().length).toBe(2);
    expect(dialog.textContent).not.toContain('Nueva nota');
    expect(dialog.textContent).toContain('Predeterminado: Alt+Shift+N');
    expect(dialog.textContent).toContain('Predeterminado: Alt+Shift+F');
    expect(dialog.querySelectorAll('.shortcuts-badge').length).toBe(2);
    expect(dialog.querySelectorAll('.shortcuts-badge')[0].textContent).toBe('Personalizado');
    expect(rows()[0].querySelector('.shortcuts-keys')!.textContent).toBe('Ctrl+Alt+N');
    expect(rows()[1].querySelector('.shortcuts-keys')!.textContent).toBe('Desactivado');
  });

  it('explains when no global shortcut has been customized', async () => {
    vi.stubGlobal('cyberNotesAPI', { getSetting: vi.fn(async () => null) });
    await act(async () => root.render(<ShortcutsModal language="es" onClose={() => {}} />));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    const dialog = container.querySelector<HTMLElement>('[role="dialog"]')!;
    const filters = () => Array.from(dialog.querySelectorAll<HTMLButtonElement>('.shortcuts-filter'));
    expect(filters()[1].textContent).toBe('Personalizados');
    expect(dialog.textContent).toContain('Alt+Shift+N');
    expect(dialog.textContent).toContain('Alt+Shift+F');
    await act(async () => { filters()[1].click(); });
    expect(filters()[1].getAttribute('aria-pressed')).toBe('true');
    expect(dialog.querySelectorAll('.shortcuts-row').length).toBe(0);
    expect(dialog.textContent).toContain('Aún no has personalizado ningún atajo global. Cámbialos en Configuración > General.');
  });

  it('resets a customized global shortcut back to its default from the sheet', async () => {
    const setSetting = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('cyberNotesAPI', {
      getSetting: vi.fn(async (key: string) => {
        if (key === 'toggle_hotkey') return 'Ctrl+Alt+N';
        if (key === 'sticky_toggle_hotkey') return 'disabled';
        return null;
      }),
      setSetting,
    });
    await act(async () => root.render(<ShortcutsModal language="es" onClose={() => {}} />));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    const dialog = container.querySelector<HTMLElement>('[role="dialog"]')!;
    const filters = () => Array.from(dialog.querySelectorAll<HTMLButtonElement>('.shortcuts-filter'));
    await act(async () => { filters()[1].click(); });
    const globalRow = (label: string) => Array.from(dialog.querySelectorAll<HTMLElement>('.shortcuts-row'))
      .find(row => row.textContent?.includes(label))!;
    const target = globalRow('Mostrar u ocultar CyberNotes');
    expect(target.querySelector('.shortcuts-badge')).not.toBeNull();
    const reset = target.querySelector<HTMLButtonElement>('.shortcuts-reset')!;
    expect(reset.textContent).toContain('Restablecer atajo');
    await act(async () => { reset.click(); await Promise.resolve(); await Promise.resolve(); });
    expect(setSetting).toHaveBeenCalledWith('toggle_hotkey', 'Alt+Shift+N');
    expect(setSetting).toHaveBeenCalledWith('toggle_hotkey_enabled', 'true');
    expect(filters()[1].textContent).toBe('Personalizados (1)');
    await act(async () => { filters()[0].click(); });
    const updated = globalRow('Mostrar u ocultar CyberNotes');
    expect(updated.querySelector('.shortcuts-badge')).toBeNull();
    expect(updated.querySelector('.shortcuts-keys')!.textContent).toBe('Alt+Shift+N');
    expect(updated.querySelector('.shortcuts-reset')).toBeNull();
    expect(dialog.querySelector('[role="status"]')?.textContent).toBe('Atajo restablecido a su valor predeterminado');
  });

  it('keeps the customized shortcut when resetting fails', async () => {
    const setSetting = vi.fn().mockRejectedValue(new Error('denied'));
    vi.stubGlobal('cyberNotesAPI', {
      getSetting: vi.fn(async (key: string) => (key === 'toggle_hotkey' ? 'Ctrl+Alt+N' : null)),
      setSetting,
    });
    await act(async () => root.render(<ShortcutsModal language="es" onClose={() => {}} />));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    const dialog = container.querySelector<HTMLElement>('[role="dialog"]')!;
    const target = Array.from(dialog.querySelectorAll<HTMLElement>('.shortcuts-row'))
      .find(row => row.textContent?.includes('Mostrar u ocultar CyberNotes'))!;
    await act(async () => {
      target.querySelector<HTMLButtonElement>('.shortcuts-reset')!.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(target.querySelector('.shortcuts-badge')).not.toBeNull();
    expect(target.querySelector('.shortcuts-keys')!.textContent).toBe('Ctrl+Alt+N');
    expect(dialog.querySelector('[role="status"]')?.textContent).toBe('No se pudo restablecer el atajo');
  });

  it('copies the visible shortcut list as plain text and disables the action when empty', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const descriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    try {
      await act(async () => root.render(<ShortcutsModal language="es" onClose={() => {}} />));
      const dialog = container.querySelector<HTMLElement>('[role="dialog"]')!;
      const copyAll = () => dialog.querySelector<HTMLButtonElement>('.shortcuts-copy-all')!;
      const input = dialog.querySelector<HTMLInputElement>('input')!;
      expect(copyAll().textContent).toContain('Copiar todo');

      await act(async () => { copyAll().click(); await Promise.resolve(); });
      const fullText = writeText.mock.calls[0][0] as string;
      expect(fullText).toContain('Atajos de teclado');
      expect(fullText).toContain('General\nNueva nota: Ctrl+N');
      expect(fullText).toContain('Ventana global\nMostrar u ocultar CyberNotes: Alt+Shift+N');
      expect(fullText).toContain('Mostrar u ocultar notas flotantes: Alt+Shift+F');
      expect(copyAll().textContent).toContain('Copiado');
      expect(dialog.querySelector('[role="status"]')?.textContent).toBe('Copiado');

      await act(async () => { setInputValue(input, 'nueva'); });
      await act(async () => { copyAll().click(); await Promise.resolve(); });
      const filteredText = writeText.mock.calls[1][0] as string;
      expect(filteredText).toContain('Nueva nota: Ctrl+N');
      expect(filteredText).not.toContain('Bloquear aplicación');

      await act(async () => { setInputValue(input, 'zzzz'); });
      expect(copyAll().disabled).toBe(true);
    } finally {
      if (descriptor) Object.defineProperty(navigator, 'clipboard', descriptor);
      else Reflect.deleteProperty(navigator, 'clipboard');
    }
  });

  it('writes Disabled for cleared global shortcuts in the copied list', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const descriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    vi.stubGlobal('cyberNotesAPI', {
      getSetting: vi.fn(async (key: string) => (key === 'sticky_toggle_hotkey' ? 'disabled' : null)),
    });
    try {
      await act(async () => root.render(<ShortcutsModal language="es" onClose={() => {}} />));
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
      const dialog = container.querySelector<HTMLElement>('[role="dialog"]')!;
      await act(async () => { dialog.querySelector<HTMLButtonElement>('.shortcuts-copy-all')!.click(); await Promise.resolve(); });
      expect(writeText.mock.calls[0][0]).toContain('Mostrar u ocultar notas flotantes: Desactivado');
    } finally {
      if (descriptor) Object.defineProperty(navigator, 'clipboard', descriptor);
      else Reflect.deleteProperty(navigator, 'clipboard');
    }
  });

  it('warns when customized global shortcuts conflict with app shortcuts', async () => {
    vi.stubGlobal('cyberNotesAPI', {
      getSetting: vi.fn(async (key: string) => {
        if (key === 'toggle_hotkey') return 'Ctrl+S';
        if (key === 'sticky_toggle_hotkey') return 'Alt+P';
        return null;
      }),
    });
    await act(async () => root.render(<ShortcutsModal language="es" onClose={() => {}} />));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    const dialog = container.querySelector<HTMLElement>('[role="dialog"]')!;
    const row = (label: string) => Array.from(dialog.querySelectorAll<HTMLElement>('.shortcuts-row'))
      .find(item => item.querySelector('.shortcuts-label-text')?.textContent?.includes(label))!;
    expect(row('Mostrar u ocultar CyberNotes').querySelector('.shortcuts-conflict')?.textContent)
      .toContain('Choca con Guardar nota (Ctrl+S)');
    expect(row('Mostrar u ocultar notas flotantes').querySelector('.shortcuts-conflict')?.textContent)
      .toContain('Choca con Exportar como PDF (Alt+P)');
  });

  it('warns when both global shortcuts share the same chord', async () => {
    vi.stubGlobal('cyberNotesAPI', {
      getSetting: vi.fn(async (key: string) => (
        key === 'toggle_hotkey' || key === 'sticky_toggle_hotkey' ? 'Ctrl+Alt+N' : null
      )),
    });
    await act(async () => root.render(<ShortcutsModal language="es" onClose={() => {}} />));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    const dialog = container.querySelector<HTMLElement>('[role="dialog"]')!;
    const row = (label: string) => Array.from(dialog.querySelectorAll<HTMLElement>('.shortcuts-row'))
      .find(item => item.querySelector('.shortcuts-label-text')?.textContent?.includes(label))!;
    expect(row('Mostrar u ocultar CyberNotes').querySelector('.shortcuts-conflict')?.textContent)
      .toContain('Choca con Mostrar u ocultar notas flotantes (Ctrl+Alt+N)');
    expect(row('Mostrar u ocultar notas flotantes').querySelector('.shortcuts-conflict')?.textContent)
      .toContain('Choca con Mostrar u ocultar CyberNotes (Ctrl+Alt+N)');
  });

});
