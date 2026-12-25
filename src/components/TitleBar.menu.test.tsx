// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import TitleBar from './TitleBar';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('./Tooltip', () => ({
  default: ({ children }: { children: React.ReactNode }) => children,
  TooltipShortcut: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));
vi.mock('./WelcomeGreeting', () => ({ default: () => null }));

describe('More menu', () => {
  it('opens each section as a flyout and keeps the menu within a short viewport', async () => {
    Object.defineProperty(window, 'cyberNotesAPI', {
      configurable: true,
      value: { isMaximized: vi.fn().mockResolvedValue(false), onMaximizedState: () => () => {} },
    });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 560 });
    const onSaveNote = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    try {
      await act(async () => root.render(
        <TitleBar
          language="es"
          currentNoteId="note-1"
          onSaveNote={onSaveNote}
        />,
      ));
      await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', altKey: true })));

      const menu = document.querySelector<HTMLElement>('[role="menu"][aria-label="Más opciones"]');
      expect(menu).not.toBeNull();
      expect(menu!.style.overflowY).toBe('auto');
      expect(menu!.style.maxHeight).toContain('100vh');
      expect(menu!.style.boxSizing).toBe('border-box');

      // The main list holds only the section triggers plus the app actions.
      for (const label of ['Nota actual', 'Exportar', 'Ajustes rápidos', 'Ayuda']) {
        expect(menu!.textContent).toContain(label);
      }
      expect(menu!.textContent).not.toContain('Aplicación');
      expect(menu!.textContent).not.toContain('Notas recientes');

      const mainButtons = [...menu!.querySelectorAll<HTMLButtonElement>(':scope > button.menu-item')];
      expect(mainButtons.some(button => button.textContent === 'Bloquear')).toBe(true);
      expect(mainButtons[mainButtons.length - 1]?.textContent).toContain('Salir de CyberNotes');

      // Section rows live in the flyout, not in the menu itself.
      const noteHeader = [...menu!.querySelectorAll<HTMLButtonElement>('.more-menu-section-toggle')]
        .find(button => button.textContent?.includes('Nota actual'))!;
      expect(noteHeader.getAttribute('aria-haspopup')).toBe('menu');
      await act(async () => noteHeader.click());

      const flyout = document.querySelector<HTMLElement>('.more-menu-flyout');
      expect(flyout).not.toBeNull();
      expect(flyout!.getAttribute('role')).toBe('menu');
      expect(flyout!.getAttribute('aria-label')).toBe('Nota actual');

      const save = [...flyout!.querySelectorAll('button')].find(button => button.textContent?.includes('Guardar nota'));
      expect(save).toBeDefined();
      await act(async () => save!.click());
      expect(onSaveNote).toHaveBeenCalledOnce();
    } finally {
      await act(async () => root.unmount());
      container.remove();
    }
  });

  it('opens a settings shortcut menu from the auto-unlock Caps Lock badge on left and right click', async () => {
    Object.defineProperty(window, 'cyberNotesAPI', {
      configurable: true,
      value: { isMaximized: vi.fn().mockResolvedValue(false), onMaximizedState: () => () => {} },
    });
    const onOpenAutoUnlockCapsSetting = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    try {
      await act(async () => root.render(
        <TitleBar
          language="es"
          capsStatus={{ active: true, timeLeft: 90 }}
          autoUnlockCapsLock
          autoUnlockCapsLockTimeout={120}
          onOpenAutoUnlockCapsSetting={onOpenAutoUnlockCapsSetting}
        />,
      ));

      const badge = container.querySelector<HTMLButtonElement>('[data-caps-badge]');
      expect(badge).not.toBeNull();
      expect(badge!.getAttribute('aria-haspopup')).toBe('menu');
      expect(badge!.getAttribute('aria-expanded')).toBe('false');

      await act(async () => badge!.click());
      const menu = document.querySelector<HTMLElement>('[data-caps-badge-menu]');
      expect(menu).not.toBeNull();
      expect(menu!.getAttribute('role')).toBe('menu');
      expect(badge!.getAttribute('aria-expanded')).toBe('true');
      const option = menu!.querySelector<HTMLButtonElement>('[role="menuitem"]');
      expect(option?.textContent).toContain('Abrir ajuste de Auto-apagar Bloq Mayús');
      expect(document.activeElement).toBe(option);

      await act(async () => option!.click());
      expect(onOpenAutoUnlockCapsSetting).toHaveBeenCalledOnce();
      expect(document.querySelector('[data-caps-badge-menu]')).toBeNull();

      await act(async () => badge!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
      expect(document.querySelector('[data-caps-badge-menu]')).not.toBeNull();
      await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
      expect(document.querySelector('[data-caps-badge-menu]')).toBeNull();
      expect(document.activeElement).toBe(badge);

      await act(async () => badge!.click());
      expect(document.querySelector('[data-caps-badge-menu]')).not.toBeNull();
      await act(async () => document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })));
      expect(document.querySelector('[data-caps-badge-menu]')).toBeNull();
    } finally {
      await act(async () => root.unmount());
      container.remove();
    }
  });

  it('opens the shortcuts sheet from the Help section', async () => {
    Object.defineProperty(window, 'cyberNotesAPI', {
      configurable: true,
      value: { isMaximized: vi.fn().mockResolvedValue(false), onMaximizedState: () => () => {} },
    });
    const onOpenShortcuts = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    try {
      await act(async () => root.render(
        <TitleBar language="es" onOpenShortcuts={onOpenShortcuts} />,
      ));
      await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', altKey: true })));
      const menu = document.querySelector<HTMLElement>('[role="menu"][aria-label="Más opciones"]')!;
      const helpHeader = [...menu.querySelectorAll<HTMLButtonElement>('.more-menu-section-toggle')]
        .find(button => button.textContent?.includes('Ayuda'))!;
      await act(async () => helpHeader.click());
      const flyout = document.querySelector<HTMLElement>('.more-menu-flyout')!;
      const row = [...flyout.querySelectorAll<HTMLButtonElement>('button')]
        .find(button => button.textContent?.includes('Atajos de teclado'));
      expect(row).toBeDefined();
      expect(row!.textContent).toContain('Ctrl+/');
      await act(async () => row!.click());
      expect(onOpenShortcuts).toHaveBeenCalledTimes(1);
      expect(document.querySelector('[role="menu"][aria-label="Más opciones"]')).toBeNull();
    } finally {
      await act(async () => root.unmount());
      container.remove();
    }
  });

  it('keeps the Help flyout in standard order with its destinations and diagnostics', async () => {
    const openExternal = vi.fn().mockResolvedValue(true);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    Object.defineProperty(window, 'cyberNotesAPI', {
      configurable: true,
      value: {
        isMaximized: vi.fn().mockResolvedValue(false),
        onMaximizedState: () => () => {},
        openExternal,
        starRepository: vi.fn().mockResolvedValue('opened'),
        getVersions: vi.fn().mockResolvedValue({
          app: '1.21.0', electron: '42.11.18', chrome: '142.0.0.0', node: '22.0.0',
          platform: 'win32', arch: 'x64', osRelease: '10.0.19045', osType: 'Windows_NT',
        }),
      },
    });
    const onOpenPasswordSettings = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const openHelp = async () => {
      await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', altKey: true })));
      const menu = document.querySelector<HTMLElement>('[role="menu"][aria-label="Más opciones"]')!;
      const helpHeader = [...menu.querySelectorAll<HTMLButtonElement>('.more-menu-section-toggle')]
        .find(button => button.textContent?.includes('Ayuda'))!;
      await act(async () => helpHeader.click());
      return document.querySelector<HTMLElement>('.more-menu-flyout')!;
    };
    try {
      await act(async () => root.render(
        <TitleBar
          language="es"
          hasPassword
          onOpenPasswordSettings={onOpenPasswordSettings}
        />,
      ));
      let flyout = await openHelp();
      expect(flyout.classList.contains('more-menu-flyout-help')).toBe(true);
      expect(flyout.style.width).toBe('340px');
      const rows = [...flyout.querySelectorAll<HTMLButtonElement>('button.menu-item')];
      expect(rows.map(row => row.querySelector('span')?.textContent?.trim())).toEqual([
        'Cambiar contraseña...',
        'Atajos de teclado',
        'Documentación online',
        'Preguntas frecuentes',
        'Registro de cambios',
        'Reportar un problema',
        'Copiar info de diagnóstico',
        'Dar una estrella en GitHub',
        'Sitio web oficial',
        'Mantener visible en la bandeja...',
        'Buscar actualizaciones...',
        'Acerca de CyberNotes...',
      ]);
      const website = rows.find(row => row.textContent?.includes('Sitio web oficial'))!;
      expect(website.querySelector('svg')?.getAttribute('class') ?? '').toContain('lucide-gem');

      await act(async () => rows[0].click());
      expect(onOpenPasswordSettings).toHaveBeenCalledTimes(1);

      flyout = await openHelp();
      const report = [...flyout.querySelectorAll<HTMLButtonElement>('button.menu-item')]
        .find(row => row.textContent?.includes('Reportar un problema'))!;
      await act(async () => report.click());
      expect(openExternal).toHaveBeenCalledWith('https://github.com/CyberGems/CyberNotes/issues');

      flyout = await openHelp();
      const diagnostics = [...flyout.querySelectorAll<HTMLButtonElement>('button.menu-item')]
        .find(row => row.textContent?.includes('Copiar info de diagnóstico'))!;
      await act(async () => diagnostics.click());
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(writeText.mock.calls[0][0]).toContain('CyberNotes 1.21.0');
      expect(writeText.mock.calls[0][0]).toContain('Locale: es');
    } finally {
      await act(async () => root.unmount());
      container.remove();
      Reflect.deleteProperty(navigator, 'clipboard');
    }
  });
});
