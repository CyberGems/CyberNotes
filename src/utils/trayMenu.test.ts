/// <reference types="vite/client" />
// @vitest-environment jsdom
import markup from '../../public/tray-menu.html?raw';
import script from '../../public/tray-menu.js?raw';
import { expect, it, vi } from 'vitest';
import { getThemeVars } from '../themes';

it('applies live theme updates in every tray view and keeps bilingual navigation and actions', () => {
  document.body.innerHTML = markup.match(/<body>([\s\S]*?)<\/body>/)![1];
  let receiveState: (state: unknown) => void = () => { throw new Error('Missing state subscription'); };
  const action = vi.fn();
  Object.assign(window, {
    trayMenu: { onState: (callback: typeof receiveState) => { receiveState = callback; }, onShow: vi.fn(), ready: vi.fn(), action },
  });
  new Function('window', 'document', script)(window, document);

  const open = (label: string) => {
    const button = [...document.querySelectorAll('button')].find(el => el.textContent === label);
    expect(button, label).toBeTruthy();
    button!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  };
  for (const lang of ['es', 'en']) {
    const labels = lang === 'es'
      ? {
          password: 'Configurar contraseña...',
          shortcuts: 'Atajos de teclado',
          docs: 'Documentación online',
          faq: 'Preguntas frecuentes',
          changelog: 'Registro de cambios',
          reportIssue: 'Reportar un problema',
          copyDiagnostics: 'Copiar info de diagnóstico',
          star: 'Dar una estrella en GitHub',
          website: 'Sitio web oficial',
          donate: 'Donar',
          pin: 'Mantener visible en la bandeja...',
          updates: 'Buscar actualizaciones...',
          about: 'Acerca de CyberNotes...',
        }
      : {
          password: 'Set password...',
          shortcuts: 'Keyboard shortcuts',
          docs: 'Online documentation',
          faq: 'FAQ',
          changelog: 'Changelog',
          reportIssue: 'Report an issue',
          copyDiagnostics: 'Copy diagnostic info',
          star: 'Star on GitHub',
          website: 'Official website',
          donate: 'Donate',
          pin: 'Keep visible in tray...',
          updates: 'Check for updates...',
          about: 'About CyberNotes...',
        };
    const state = {
      lang, head: 'CyberNotes', showLabel: 'CyberNotes', settingsLabel: 'Settings', exitLabel: 'Exit',
      starLabel: labels.star,
      help: {
        setPasswordLabel: labels.password,
        shortcutsLabel: labels.shortcuts,
        docsLabel: labels.docs,
        faqLabel: labels.faq,
        changelogLabel: labels.changelog,
        reportIssueLabel: labels.reportIssue,
        copyDiagnosticsLabel: labels.copyDiagnostics,
        websiteLabel: labels.website,
        donateLabel: labels.donate,
        pinLabel: labels.pin,
        updatesLabel: labels.updates,
        aboutLabel: labels.about,
      },
      suite: { apps: [{ name: 'CyberPaste', desc: lang === 'es' ? 'Portapapeles' : 'Clipboard', action: 'suite-cyberpaste' }] },
    };
    receiveState({ ...state, theme: 'light', themeVars: getThemeVars('light'), resetView: true });
    expect(document.querySelector('#head img.head-icon')).toBeNull();
    const headIcon = document.querySelector('#head svg.head-icon');
    expect(headIcon).not.toBeNull();
    expect(headIcon!.outerHTML).toContain('var(--brand-base');
    expect(headIcon!.outerHTML).toContain('var(--brand-mid');
    expect(headIcon!.outerHTML).toContain('var(--brand-line');
    expect(document.querySelector('#head .head-brand-suffix')?.textContent).toBe('Notes');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(document.documentElement.style.getPropertyValue('--bg-modal')).toBe('#ffffff');
    open(lang === 'es' ? 'Ayuda' : 'Help');
    expect(document.querySelector('#flyoutHelp.is-open')).toBeTruthy();
    const helpItems = [...document.querySelectorAll('#flyoutHelp button')];
    expect(helpItems.map(item => item.textContent)).toEqual([
      labels.password,
      labels.shortcuts,
      labels.docs,
      labels.faq,
      labels.changelog,
      labels.reportIssue,
      labels.copyDiagnostics,
      labels.star,
      labels.website,
      labels.donate,
      labels.pin,
      labels.updates,
      labels.about,
    ]);
    const visit = (label: string, expectedAction: string) => {
      const item = helpItems.find(button => button.textContent === label);
      expect(item, label).toBeTruthy();
      item!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      expect(action).toHaveBeenLastCalledWith(expectedAction);
    };
    visit(labels.password, 'help-set-password');
    visit(labels.reportIssue, 'help-report-issue');
    visit(labels.copyDiagnostics, 'help-copy-diagnostics');
    visit(labels.shortcuts, 'help-shortcuts');
    expect(document.querySelectorAll('#flyoutHelp .submenu-divider').length).toBe(4);
    for (const icon of document.querySelectorAll('#flyoutHelp .icon')) {
      expect(icon.innerHTML).not.toContain('M2 12h20');
    }

    receiveState({ ...state, theme: 'graphite', themeVars: getThemeVars('graphite') });
    expect(document.querySelector('#flyoutHelp.is-open')).toBeTruthy();
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(document.documentElement.style.getPropertyValue('--bg-modal')).toBe('#1e1e1e');
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe(getThemeVars('graphite')['--accent']);
    expect(document.documentElement.style.getPropertyValue('--brand-accent')).toBe('#00d4ff');

    receiveState({ ...state, theme: 'graphite', themeVars: getThemeVars('graphite', 100, 'pink') });
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe(getThemeVars('graphite', 100, 'pink')['--accent']);
    expect(document.documentElement.style.getPropertyValue('--brand-accent')).toBe('#00d4ff');

    receiveState({ ...state, theme: 'graphite', themeVars: getThemeVars('graphite', 100, 'silver') });
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#a8a8a8');
    expect(document.documentElement.style.getPropertyValue('--brand-accent')).toBe('#00d4ff');
    open(lang === 'es' ? 'Más de CyberGems' : 'More from CyberGems');
    expect(document.querySelector('#flyoutSuite.is-open')).toBeTruthy();
    expect(document.querySelector('#flyoutHelp.is-open')).toBeFalsy();

    receiveState({ ...state, theme: 'light', themeVars: getThemeVars('light') });
    expect(document.querySelector('#flyoutSuite.is-open')).toBeTruthy();
    expect(document.documentElement.style.getPropertyValue('--text-primary')).toBe('#1a1a2e');
    const app = document.querySelector('#flyoutSuite .stacked-label')!.closest('button')!;
    app.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(action).toHaveBeenLastCalledWith('suite-cyberpaste');
  }
  document.body.innerHTML = '';
  document.documentElement.removeAttribute('style');
  delete document.documentElement.dataset.theme;
});
