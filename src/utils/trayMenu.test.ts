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
    const state = {
      lang, head: 'CyberNotes', showLabel: 'CyberNotes', settingsLabel: 'Settings', exitLabel: 'Exit',
      help: { shortcutsLabel: lang === 'es' ? 'Atajos de teclado' : 'Keyboard shortcuts' },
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
    const shortcutsItem = [...document.querySelectorAll('#flyoutHelp button')]
      .find(button => button.textContent === state.help.shortcutsLabel);
    expect(shortcutsItem, 'localized Keyboard shortcuts item').toBeTruthy();
    shortcutsItem!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(action).toHaveBeenLastCalledWith('help-shortcuts');

    receiveState({ ...state, theme: 'graphite', themeVars: getThemeVars('graphite') });
    expect(document.querySelector('#flyoutHelp.is-open')).toBeTruthy();
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(document.documentElement.style.getPropertyValue('--bg-modal')).toBe('#1e1e1e');
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#00d4ff');
    expect(document.documentElement.style.getPropertyValue('--brand-accent')).toBe('#00d4ff');

    receiveState({ ...state, theme: 'graphite', themeVars: getThemeVars('graphite', 50, 'pink') });
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#ff2d78');
    expect(document.documentElement.style.getPropertyValue('--brand-accent')).toBe('#00d4ff');

    receiveState({ ...state, theme: 'graphite', themeVars: getThemeVars('graphite', 50, 'silver') });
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
