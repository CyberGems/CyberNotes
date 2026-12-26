// @vitest-environment jsdom
import { act, useState, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_HIDDEN_TOOLBAR_IDS } from '../../shared/toolbarDefaults';
import { DEFAULT_LOCK_TOAST_SETTINGS } from '../../shared/toast';
import SettingsModal from './SettingsModal';
import { getThemeVars } from '../themes';
import type { ThemeId } from '../types';
import Tooltip from './Tooltip';

const audio = vi.hoisted(() => ({ playSynthSound: vi.fn() }));
vi.mock('../utils/audio', () => ({ playSynthSound: audio.playSynthSound }));

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('settings search', () => {
  let root: ReturnType<typeof createRoot>;
  let container: HTMLDivElement;
  let props: ComponentProps<typeof SettingsModal>;
  let previewStepListener: ((step: { key: string; active: boolean }) => void) | undefined;
  const setSetting = vi.fn().mockResolvedValue(true);
  const settingListeners = new Set<(change: { key: string; value: string }) => void>();
  const publishSetting = (change: { key: string; value: string }) => {
    settingListeners.forEach(listener => listener(change));
  };

  beforeEach(() => {
    setSetting.mockReset().mockResolvedValue(true);
    settingListeners.clear();
    audio.playSynthSound.mockReset();
    previewStepListener = undefined;
    vi.stubGlobal('cyberNotesAPI', {
      hasPassword: vi.fn().mockResolvedValue(false), hasRecoveryCode: vi.fn().mockResolvedValue(false),
      getSetting: vi.fn().mockResolvedValue(null), getSettings: vi.fn().mockResolvedValue({}),
      getVersions: vi.fn().mockResolvedValue({ app: '1.17.0' }), getAutoStart: vi.fn().mockResolvedValue(false),
      listDictionaryWords: vi.fn().mockResolvedValue({ ok: true, words: [] }),
      listAccessLog: vi.fn().mockResolvedValue({ ok: true, events: [] }), setSetting,
      previewLockKeyToast: vi.fn().mockResolvedValue(true),
      onLockToastPreviewStep: vi.fn((listener: (step: { key: string; active: boolean }) => void) => {
        previewStepListener = listener;
        return () => { previewStepListener = undefined; };
      }),
      getToastTargetDisplay: vi.fn().mockResolvedValue({ displayId: '1', anchor: 'top-right', label: 'Monitor 1' }),
      setLockToastAnchor: vi.fn().mockResolvedValue({ ok: true }),
      onSettingChanged: vi.fn((listener) => {
        settingListeners.add(listener);
        return () => settingListeners.delete(listener);
      }),
    });
    const noop = vi.fn();
    props = {
      language: 'es', onLanguageChange: noop, currentTheme: 'cyber-dark', onThemeChange: noop,
      colorIntensity: 1, onIntensityChange: noop, bgImage: null, onBgImageChange: noop,
      glassBlur: 10, onBlurChange: noop, bgOpacity: 0.5, onOpacityChange: noop,
      autoLockMinutes: 0, onAutoLockChange: noop, rememberLastNote: true, onRememberLastNoteChange: noop,
      showLineCounter: true, onShowLineCounterChange: noop, showLineGutter: false, onShowLineGutterChange: noop,
      showWrapGuides: true, onShowWrapGuidesChange: noop, autosaveEnabled: true, onAutosaveEnabledChange: noop,
      autoUnlockCapsLock: false, onAutoUnlockCapsLockChange: noop, autoUnlockCapsLockTimeout: 10, onAutoUnlockCapsLockTimeoutChange: noop,
      capsLockSound: 'cyber-beep', onCapsLockSoundChange: noop, capsLockSoundEnabled: true, onCapsLockSoundEnabledChange: noop, capsLockSoundScope: 'app', onCapsLockSoundScopeChange: noop,
      lockToast: DEFAULT_LOCK_TOAST_SETTINGS, onLockToastChange: vi.fn(),
      onClose: vi.fn(), onLock: noop, tabsWidthMode: 'normal', onTabsWidthModeChange: noop,
      tabsMarqueeEnabled: true, onTabsMarqueeEnabledChange: noop,
      showMinimap: false, onShowMinimapChange: noop, showWordCounter: true, onShowWordCounterChange: noop,
      showKeyboardIndicators: true, onShowKeyboardIndicatorsChange: noop,
      showFloatingToolbar: true, onShowFloatingToolbarChange: vi.fn(),
      showImageToolbar: true, onShowImageToolbarChange: vi.fn(), hiddenToolbarIds: [], onHiddenToolbarIdsChange: noop,
      showTableToolbar: true, onShowTableToolbarChange: vi.fn(),
    };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function render() {
    await act(async () => root.render(<SettingsModal {...props} />));
  }

  it('handles Escape when an earlier key listener refreshes the close callback', async () => {
    const nextClose = vi.fn();
    const update = () => {
      flushSync(() => root.render(<SettingsModal {...props} onClose={nextClose} />));
    };
    window.addEventListener('keydown', update, { once: true });
    await render();
    await act(async () => {
      container.querySelector('button')!.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Escape', bubbles: true,
      }));
    });
    expect(nextClose).toHaveBeenCalledTimes(1);
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('exposes every toggle in every tab as an accessible switch button', async () => {
    for (const tab of ['general', 'appearance', 'floating', 'lockKeys', 'security', 'maintenance', 'stats'] as const) {
      props.initialTab = tab;
      await render();
      const pills = [...content().querySelectorAll<HTMLElement>('.custom-switch')];
      expect(pills.length, tab).toBeGreaterThan(0);
      for (const pill of pills) {
        const host = pill.closest('button');
        expect(host, tab).not.toBeNull();
        expect(host!.getAttribute('role')).toBe('switch');
        expect(host!.getAttribute('aria-checked')).toMatch(/^(true|false)$/);
        const labelledBy = host!.getAttribute('aria-labelledby');
        const name = labelledBy
          ? document.getElementById(labelledBy)?.textContent?.trim()
          : host!.textContent?.trim();
        expect(name, tab).toBeTruthy();
      }
    }
  });

  it('toggles a switch button and updates its aria-checked state', async () => {
    props.initialTab = 'general';
    await render();
    const control = content().querySelector<HTMLButtonElement>('button[role="switch"]')!;
    expect(control.getAttribute('aria-checked')).toBe('false');
    await act(async () => control.click());
    expect(control.getAttribute('aria-checked')).toBe('true');
    expect(setSetting).toHaveBeenCalledWith('close_to_tray', 'true');
  });

  it('does not close when Enter is pressed outside a control', async () => {
    await render();
    const title = container.querySelector<HTMLElement>('.settings-tab-title')!;
    title.tabIndex = -1;
    title.focus();
    await act(async () => {
      title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    });
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('labels password fields and the visibility button, and names the background removal', async () => {
    vi.mocked(window.cyberNotesAPI.hasPassword).mockResolvedValue(true);
    props.initialTab = 'security';
    await render();
    const current = container.querySelector<HTMLInputElement>('input[placeholder="Contraseña actual"]')!;
    expect(current.getAttribute('aria-label')).toBe('Contraseña actual');
    const eye = container.querySelector<HTMLButtonElement>('button[aria-label="Mostrar contraseña"]')!;
    expect(eye.tabIndex).toBe(0);
    await act(async () => eye.click());
    expect(container.querySelector('button[aria-label="Ocultar contraseña"]')).not.toBeNull();
    expect(current.getAttribute('type')).toBe('text');

    props.initialTab = 'appearance';
    props.bgImage = 'cybernotes-bg://custom';
    await render();
    expect(container.querySelector('button[aria-label="Quitar imagen de fondo"]')).not.toBeNull();
  });

  it('selects accents including Cyan first and Silver last, staying enabled in Gray', async () => {
    props.initialTab = 'appearance'; props.onAccentChange = vi.fn(); props.accent = 'green';
    await render();
    const choices = [...container.querySelectorAll<HTMLButtonElement>('.settings-accent-option')];
    expect(choices).toHaveLength(10);
    expect(choices[0].getAttribute('aria-label')).toBe('Cian');
    expect(choices[8].getAttribute('aria-pressed')).toBe('true');
    expect(choices[9].getAttribute('aria-label')).toBe('Plata');
    await act(async () => choices[1].click());
    expect(props.onAccentChange).toHaveBeenCalledWith('blue');
    expect(choices[7].getAttribute('aria-label')).toBe('Ámbar');
    await act(async () => choices[7].click());
    expect(props.onAccentChange).toHaveBeenLastCalledWith('amber');
    await act(async () => choices[9].click());
    expect(props.onAccentChange).toHaveBeenLastCalledWith('silver');
    props.currentTheme = 'light'; await render();
    expect([...container.querySelectorAll<HTMLButtonElement>('.settings-accent-option')].every(button => !button.disabled)).toBe(true);
    props.currentTheme = 'graphite'; await render();
    expect([...container.querySelectorAll<HTMLButtonElement>('.settings-accent-option')].every(button => !button.disabled)).toBe(true);
  });

  it.each(['es', 'en'] as const)('lists only the three suite themes in appearance (%s)', async language => {
    props.language = language;
    props.initialTab = 'appearance';
    await render();
    const themeNames = language === 'es' ? ['CyberNotes', 'Gris', 'Claro'] : ['CyberNotes', 'Gray', 'Light'];
    for (const name of themeNames) {
      expect([...container.querySelectorAll('button')].filter(button => button.textContent?.includes(name)).length).toBeGreaterThan(0);
    }
    for (const retired of ['Cian Medianoche', 'Midnight Cyan', 'Verde Bosque', 'Forest Green', 'Magenta Neón', 'Neon Magenta', 'Gris Grafito', 'Pure Light']) {
      expect(container.textContent).not.toContain(retired);
    }
  });

  it.each(['es', 'en'] as const)('provides mini-window previews with the live accent and keyboard selection (%s)', async language => {
    props.language = language; props.initialTab = 'appearance'; props.onThemeChange = vi.fn();
    await render();
    const group = container.querySelector('[role="radiogroup"]')!;
    expect(group.getAttribute('aria-label')).toBe(language === 'es' ? 'Tema' : 'Theme');
    const cards = [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
    expect(cards).toHaveLength(3);
    expect(cards.map(card => card.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false']);
    expect(cards.map(card => card.tabIndex)).toEqual([0, -1, -1]);
    for (const card of cards) {
      expect(card.querySelectorAll('.theme-preview-rail .theme-preview-pip')).toHaveLength(3);
      expect(card.querySelectorAll('.theme-preview-body .theme-preview-line')).toHaveLength(3);
      expect(card.querySelectorAll('.theme-preview-body .theme-preview-chip')).toHaveLength(1);
      expect(card.querySelector('.settings-theme-desc')).toBeNull();
      expect(card.hasAttribute('aria-describedby')).toBe(false);
    }
    const previewVar = (themeIndex: number, name: string) =>
      cards[themeIndex].querySelector<HTMLElement>('.settings-theme-preview')!.style.getPropertyValue(name);
    const cyanPalette = getThemeVars('cyber-dark', props.colorIntensity, 'cyan');
    expect(previewVar(0, '--preview-bg')).toBe(cyanPalette['--bg-app']);
    expect(previewVar(0, '--preview-sidebar')).toBe(cyanPalette['--bg-sidebar']);
    expect(previewVar(0, '--preview-accent')).toBe(cyanPalette['--accent']);
    props.accent = 'green'; await render();
    const greenPalette = getThemeVars('cyber-dark', props.colorIntensity, 'green');
    expect(previewVar(0, '--preview-accent')).toBe(greenPalette['--accent']);
    expect(previewVar(0, '--preview-accent')).not.toBe(cyanPalette['--accent']);
    for (const card of cards) {
      await act(async () => card.click());
    }
    expect(vi.mocked(props.onThemeChange).mock.calls.map(call => call[0])).toEqual(['cyber-dark', 'graphite', 'light']);
    for (const [index, key, expected] of [[0, 'ArrowLeft', 'light'], [2, 'ArrowRight', 'cyber-dark'], [0, 'End', 'light'], [2, 'Home', 'cyber-dark']] as const) {
      await act(async () => cards[index].dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));
      expect(props.onThemeChange).toHaveBeenLastCalledWith(expected);
      expect(document.activeElement).toBe(cards[expected === 'light' ? 2 : 0]);
    }
    props.currentTheme = 'graphite'; await render();
    expect(cards.map(card => card.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false']);
    expect(cards.map(card => card.tabIndex)).toEqual([-1, 0, -1]);
    await search(language === 'es' ? 'Gris' : 'Gray');
    expect(container.querySelectorAll('[role="radio"]')).toHaveLength(3);
    expect(setSetting).not.toHaveBeenCalled();
  });

  it.each(['es', 'en'] as const)('keeps the backup controls functional after adapting their layout (%s)', async language => {
    props.language = language; props.initialTab = 'maintenance';
    await render();
    const frequency = container.querySelector<HTMLSelectElement>(`[aria-label="${language === 'es' ? 'Frecuencia de respaldo' : 'Backup frequency'}"]`)!;
    const kept = container.querySelector<HTMLSelectElement>(`[aria-label="${language === 'es' ? 'Copias conservadas' : 'Copies kept'}"]`)!;
    expect(frequency.disabled).toBe(false); expect(kept.disabled).toBe(false);
    await act(async () => { frequency.value = '168'; frequency.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(setSetting).toHaveBeenLastCalledWith('auto_backup_hours', '168');
    await act(async () => { kept.value = '7'; kept.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(setSetting).toHaveBeenLastCalledWith('auto_backup_keep', '7');
    const scheduled = [...container.querySelectorAll<HTMLButtonElement>('button[role="switch"]')].find(button => button.textContent?.includes(language === 'es' ? 'Respaldo programado' : 'Scheduled backup'))!;
    await act(async () => scheduled.click()); expect(frequency.disabled).toBe(true); expect(kept.disabled).toBe(true);
    expect(setSetting).toHaveBeenLastCalledWith('auto_backup_enabled', 'false');
    await act(async () => scheduled.click()); expect(frequency.disabled).toBe(false); expect(kept.disabled).toBe(false);
    expect(frequency.value).toBe('168'); expect(kept.value).toBe('7');
    await search(language === 'es' ? 'frecuencia' : 'frequency');
    const filteredFrequency = container.querySelector<HTMLSelectElement>('select[aria-label]')!;
    expect(filteredFrequency.value).toBe('168'); expect(filteredFrequency.disabled).toBe(false);
    await act(async () => { filteredFrequency.value = '12'; filteredFrequency.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(setSetting).toHaveBeenLastCalledWith('auto_backup_hours', '12');
  });

  it.each(['es', 'en'] as const)('keeps restore keyboard actions inside the secondary dialog (%s)', async language => {
    props.language = language; props.initialTab = 'maintenance';
    const api = window.cyberNotesAPI;
    const file = 'cybernotes-backup-' + 'long-name-'.repeat(12) + '.json';
    api.listBackups = vi.fn().mockResolvedValue([{ file, size: 12345, mtime: '2026-10-30T13:00:00Z' }]);
    let finishRestore!: (value: { ok: boolean; error: string }) => void;
    api.restoreBackup = vi.fn().mockReturnValue(new Promise(resolve => { finishRestore = resolve; }));
    await render();
    const open = () => [...container.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.includes(language === 'es' ? 'Restaurar…' : 'Restore…'))!;
    await act(async () => open().click());
    const card = () => document.querySelector<HTMLElement>('.settings-secondary-card')!;
    expect(document.activeElement).toBe(card());
    expect(document.querySelector('.settings-restore-entry')?.textContent).toContain(file);
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })));
    expect(api.restoreBackup).not.toHaveBeenCalled();
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(card()).toBeNull(); expect(props.onClose).not.toHaveBeenCalled();
    await act(async () => open().click());
    await act(async () => document.querySelector<HTMLButtonElement>('.settings-restore-entry')!.click());
    expect(document.activeElement).toBe(card().querySelector('.is-save'));
    await act(async () => card().querySelector<HTMLButtonElement>('.is-save')!.click());
    expect(api.restoreBackup).toHaveBeenCalledExactlyOnceWith(file);
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(card()).not.toBeNull(); expect(props.onClose).not.toHaveBeenCalled();
    await act(async () => finishRestore({ ok: false, error: 'fixture failure' }));
    expect(card()).toBeNull(); expect(document.body.textContent).toContain('fixture failure');
  });

  it.each(['first', 'regen'] as const)('requires acknowledgment before saving recovery code and keeps Escape local (%s)', async mode => {
    props.initialTab = 'security';
    window.cyberNotesAPI.hasPassword = vi.fn().mockResolvedValue(true);
    window.cyberNotesAPI.verifyPassword = vi.fn().mockResolvedValue(true);
    window.cyberNotesAPI.hasRecoveryCode = vi.fn().mockResolvedValue(mode === 'regen');
    window.cyberNotesAPI.generateRecoveryCode = vi.fn().mockResolvedValue('ABCD-EFGH-IJKL-MNOP-QRST-UVWX');
    window.cyberNotesAPI.setRecoveryCode = vi.fn().mockResolvedValue(false);
    await render();
    const password = container.querySelector<HTMLInputElement>('input[placeholder="Contraseña actual"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(password, 'demo');
      password.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const open = [...container.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.includes(mode === 'regen' ? 'Regenerar código' : 'Generar código de recuperación'))!;
    await act(async () => open.click());
    const card = () => document.querySelector<HTMLElement>('.settings-secondary-card');
    expect(document.activeElement).toBe(card()); expect(card()?.querySelector<HTMLButtonElement>('.is-save')?.disabled).toBe(true);
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })));
    expect(window.cyberNotesAPI.setRecoveryCode).not.toHaveBeenCalled(); expect(props.onClose).not.toHaveBeenCalled();
    if (mode === 'regen') {
      await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
      expect(card()).toBeNull(); expect(props.onClose).not.toHaveBeenCalled(); await act(async () => open.click());
    } else {
      await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
      expect(card()).not.toBeNull(); expect(props.onClose).not.toHaveBeenCalled();
    }
    await act(async () => card()!.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })));
    expect(window.cyberNotesAPI.setRecoveryCode).toHaveBeenCalledWith('ABCD-EFGH-IJKL-MNOP-QRST-UVWX');
    expect(card()?.querySelector('[role="status"]')?.textContent).toContain('Error al guardar');
    vi.mocked(window.cyberNotesAPI.setRecoveryCode).mockResolvedValue(true);
    await act(async () => card()!.querySelector<HTMLButtonElement>('.is-save')!.click());
    expect(card()).toBeNull(); expect(props.onClose).not.toHaveBeenCalled();
  });

  it.each(['es', 'en'] as const)('keeps toolbar controls grouped and stationary when visibility changes (%s)', async language => {
    props.language = language; props.initialTab = 'appearance'; props.hiddenToolbarIds = ['h1', 'h2', 'future-item'];
    props.onHiddenToolbarIdsChange = vi.fn();
    await render();
    const card = () => container.querySelector('.settings-toolbar-card')!;
    const rows = () => [...card().querySelectorAll<HTMLLabelElement>('.settings-toolbar-item')];
    const names = rows().map(row => row.textContent);
    expect(card().querySelectorAll('fieldset')).toHaveLength(6); expect(rows()).toHaveLength(30);
    expect(card().querySelectorAll('input:checked')).toHaveLength(28); expect(card().querySelector('[role="status"]')?.textContent).toContain('28');
    const bold = rows().find(row => row.textContent === (language === 'es' ? 'Negrita' : 'Bold'))!;
    await act(async () => bold.querySelector<HTMLInputElement>('input')!.click());
    expect(props.onHiddenToolbarIdsChange).toHaveBeenLastCalledWith(['h1', 'h2', 'future-item', 'bold']);
    props.hiddenToolbarIds = ['h1', 'h2', 'future-item', 'bold']; await render();
    expect(rows().map(row => row.textContent)).toEqual(names); expect(card().querySelectorAll('input:checked')).toHaveLength(27);
    expect(bold.querySelector<HTMLInputElement>('input')!.checked).toBe(false);
    await act(async () => bold.querySelector<HTMLInputElement>('input')!.click());
    expect(props.onHiddenToolbarIdsChange).toHaveBeenLastCalledWith(['h1', 'h2', 'future-item']);
    await act(async () => card().querySelector<HTMLButtonElement>('.settings-toolbar-summary button')!.click());
    expect(props.onHiddenToolbarIdsChange).toHaveBeenLastCalledWith([]);
    await search(language === 'es' ? 'alineación' : 'alignment');
    expect(card().querySelectorAll('input[type="checkbox"]')).toHaveLength(30);
    expect(card().querySelector('[title]')).toBeNull();
  });

  it.each(['es', 'en'] as const)('clears and restores the shortcut with accessible icon buttons and app tooltips (%s)', async language => {
    props.language = language; await render();
    const controls = container.querySelector('.settings-hotkey-controls')!;
    const buttons = [...controls.querySelectorAll<HTMLButtonElement>('button')];
    expect(buttons).toHaveLength(2); expect(container.querySelector('[title]')).toBeNull();
    expect(buttons[1].textContent).toBe(''); expect(buttons[1].querySelector('svg.lucide-brush-cleaning')).not.toBeNull();
    expect(buttons[1].getAttribute('aria-label')).toBe(language === 'es' ? 'Limpiar atajo' : 'Clear shortcut');
    await act(async () => buttons[1].click());
    expect(controls.querySelector('input')?.value).toBe('');
    expect(setSetting).toHaveBeenCalledWith('toggle_hotkey', 'disabled'); expect(setSetting).toHaveBeenCalledWith('toggle_hotkey_enabled', 'false');
    await act(async () => buttons[0].click());
    expect(controls.querySelector('input')?.value).toBe('Alt+Shift+N');
    expect(setSetting).toHaveBeenCalledWith('toggle_hotkey', 'Alt+Shift+N'); expect(setSetting).toHaveBeenCalledWith('toggle_hotkey_enabled', 'true');
    await act(async () => buttons[0].dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 280)); });
    expect(document.querySelector('.tooltip-shortcut-key')?.textContent).toBe('Alt+Shift+N');
  });

  it.each(['es', 'en'] as const)('clears and restores the floating notes shortcut with accessible icon buttons (%s)', async language => {
    props.language = language;
    props.initialTab = 'floating';
    await render();
    const allControls = container.querySelectorAll('.settings-hotkey-controls');
    const controls = allControls[allControls.length - 1];
    expect(controls).not.toBeNull();
    const buttons = [...controls.querySelectorAll<HTMLButtonElement>('button')];
    expect(buttons).toHaveLength(2);
    expect(buttons[1].getAttribute('aria-label')).toBe(language === 'es' ? 'Limpiar atajo' : 'Clear shortcut');
    await act(async () => buttons[1].click());
    expect(controls.querySelector('input')?.value).toBe('');
    expect(setSetting).toHaveBeenCalledWith('sticky_toggle_hotkey', 'disabled');
    expect(setSetting).toHaveBeenCalledWith('sticky_toggle_hotkey_enabled', 'false');
    await act(async () => buttons[0].click());
    expect(controls.querySelector('input')?.value).toBe('Alt+Shift+F');
    expect(setSetting).toHaveBeenCalledWith('sticky_toggle_hotkey', 'Alt+Shift+F');
    expect(setSetting).toHaveBeenCalledWith('sticky_toggle_hotkey_enabled', 'true');
  });

  it('shows every toolbar control by default and still lets a profile hide any of them', async () => {
    props.initialTab = 'appearance'; props.hiddenToolbarIds = [...DEFAULT_HIDDEN_TOOLBAR_IDS]; props.onHiddenToolbarIdsChange = vi.fn();
    await render();
    let card = container.querySelector('.settings-toolbar-card')!;
    expect(card.querySelectorAll('input:checked')).toHaveLength(30);
    expect(card.querySelectorAll('input:not(:checked)')).toHaveLength(0);
    const copy = [...card.querySelectorAll('.settings-toolbar-item')].find(row => row.textContent === 'Copiar')!;
    await act(async () => copy.querySelector<HTMLInputElement>('input')!.click());
    expect(props.onHiddenToolbarIdsChange).toHaveBeenLastCalledWith(['copy']);
    props.hiddenToolbarIds = ['copy'];
    await render();
    card = container.querySelector('.settings-toolbar-card')!;
    expect(card.querySelectorAll('input:not(:checked)')).toHaveLength(1);
    await act(async () => card.querySelector<HTMLButtonElement>('.settings-toolbar-summary button')!.click());
    expect(props.onHiddenToolbarIdsChange).toHaveBeenLastCalledWith([]);
  });

  const input = () => container.querySelector<HTMLInputElement>('.settings-search input')!;
  const content = () => container.querySelector<HTMLElement>('.settings-content')!;

  async function search(query: string) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input(), query);
      input().dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  it.each(['es', 'en'] as const)('finds and updates the notification preference from search (%s)', async language => {
    props.language = language;
    props.initialTab = 'appearance';
    await render();
    await search(language === 'es' ? 'avisos de actualizacion' : 'update notifications');
    const control = content().querySelector<HTMLButtonElement>('button[aria-labelledby="notes-update-notifications-title"]')!;
    expect(control.getAttribute('aria-checked')).toBe('true');
    await act(async () => control.click());
    expect(setSetting).toHaveBeenCalledWith('auto_check_updates', 'false');
    await act(async () => publishSetting({ key: 'auto_check_updates', value: 'false' }));
    expect(control.getAttribute('aria-checked')).toBe('false');
  });

  it('reads the saved notification preference when Settings remounts', async () => {
    const key = 'auto_check_updates';
    let saved: string | null = null;
    vi.mocked(window.cyberNotesAPI.getSetting).mockImplementation(async name => name === key ? saved : null);
    setSetting.mockImplementation(async (name: string, value: string) => {
      if (name === key) {
        saved = value;
        publishSetting({ key: name, value });
      }
      return true;
    });

    const settingsSwitch = () => container.querySelector<HTMLButtonElement>('[aria-labelledby="notes-update-notifications-title"]')!;
    await render();
    expect(settingsSwitch().getAttribute('aria-checked')).toBe('true');
    await act(async () => settingsSwitch().click());
    expect(saved).toBe('false');
    expect(settingsSwitch().getAttribute('aria-checked')).toBe('false');

    await act(async () => root.render(null));
    await render();
    expect(settingsSwitch().getAttribute('aria-checked')).toBe('false');
  });

  it('finds all three actionable toolbar preferences across tabs without changing settings', async () => {
    await render();
    expect(content().textContent).not.toContain('Barra de imagen');
    await search('BARRA');
    expect(content().querySelector('section[aria-label="Apariencia"]')).not.toBeNull();
    const switches = Array.from(content().querySelectorAll<HTMLButtonElement>('[role="switch"]'));
    const image = switches.find(button => button.textContent?.includes('Barra de imagen'))!;
    const text = switches.find(button => button.textContent?.includes('Barra flotante de texto'))!;
    const table = switches.find(button => button.textContent?.includes('Barra de tablas'))!;
    expect(image.getAttribute('aria-checked')).toBe('true');
    expect(text.getAttribute('aria-checked')).toBe('true');
    expect(table.getAttribute('aria-checked')).toBe('true');
    expect(content().textContent).not.toContain('Tema visual');
    expect(setSetting).not.toHaveBeenCalled();
    await act(async () => { image.click(); text.click(); table.click(); });
    expect(props.onShowImageToolbarChange).toHaveBeenCalledExactlyOnceWith(false);
    expect(props.onShowFloatingToolbarChange).toHaveBeenCalledExactlyOnceWith(false);
    expect(props.onShowTableToolbarChange).toHaveBeenCalledExactlyOnceWith(false);
    await search('BARRA IMAGEN');
    expect(content().textContent).toContain('Barra de imagen');
    expect(content().textContent).not.toContain('Barra flotante de texto');
    expect(content().textContent).not.toContain('Ancho de pestañas');
    await search('BARRA TABLAS');
    expect(content().querySelector('[role="switch"]')?.textContent).toContain('Barra de tablas');
    expect(content().textContent).not.toContain('Barra de imagen');
    expect(content().textContent).not.toContain('Barra flotante de texto');
  });

  it('ignores accents and searches security, statistics, and component-rendered cards', async () => {
    await render();
    await search('codigo recuperacion');
    expect(content().textContent).toContain('Código de recuperación');
    expect(content().textContent).not.toContain('Tema visual');
    await search('estadisticas');
    expect(content().textContent).toContain('Estadísticas de uso');
    await search('ortografico');
    expect(content().textContent).toContain('Corrector ortográfico');
    expect(setSetting).not.toHaveBeenCalled();
  });

  it('combines terms that match different rows of the same card', async () => {
    await render();
    await search('minimapa contador');
    const text = content().textContent ?? '';
    expect(text).toContain('Minimapa');
    expect(text).toContain('Contador de palabras');
    expect(text).not.toContain('Ancho de pestañas');
    expect(content().querySelectorAll('section[aria-label="Apariencia"]')).toHaveLength(1);
  });

  it('finds settings by accessible labels, tooltips, switch names and select options', async () => {
    await render();
    await search('ambar');
    expect(content().querySelector('button[aria-label="Ámbar"]')).not.toBeNull();
    expect(content().textContent).toContain('Color de acento del tema');
    await search('limpiar atajo');
    expect(content().querySelector('button[aria-label="Limpiar atajo"]')).not.toBeNull();
    await search('cerrar a la bandeja');
    expect(content().textContent).toContain('Cerrar a la bandeja de sistema');
    expect(content().textContent).not.toContain('Minimizar a la bandeja de sistema');
    await search('cada dia');
    expect(content().textContent).toContain('Frecuencia');
    expect(content().textContent).not.toContain('Respaldo programado');
  });

  it('does not mount the IPC-backed cards while searching other settings', async () => {
    await render();
    vi.mocked(window.cyberNotesAPI.listDictionaryWords).mockClear();
    vi.mocked(window.cyberNotesAPI.listAccessLog).mockClear();
    await search('idioma');
    expect(content().textContent).toContain('Idioma de la interfaz');
    expect(content().querySelector('section[aria-label="Apariencia"]')).toBeNull();
    expect(window.cyberNotesAPI.listDictionaryWords).not.toHaveBeenCalled();
    expect(window.cyberNotesAPI.listAccessLog).not.toHaveBeenCalled();
    await search('corrector');
    expect(window.cyberNotesAPI.listDictionaryWords).toHaveBeenCalledTimes(1);
    expect(window.cyberNotesAPI.listAccessLog).not.toHaveBeenCalled();
  });

  it('announces the result count in a live region and keeps section headings at h2', async () => {
    await render();
    await search('barra');
    const live = content().querySelector('[aria-live="polite"]');
    expect(live?.textContent).toMatch(/^Ajustes encontrados: \d+$/);
    expect(content().querySelector('section[aria-label="Apariencia"] > h2')?.textContent).toBe('Apariencia');
  });

  it('keeps the result scroll position while refining the query and returns to the top when clearing', async () => {
    await render();
    await search('barra');
    const scroller = content();
    scroller.scrollTop = 120;
    await search('barra imagen');
    expect(scroller.scrollTop).toBe(120);
    await search('');
    expect(scroller.scrollTop).toBe(0);
  });

  it('shows an empty result and clears with Escape while keeping settings open', async () => {
    await render();
    await search('zz-no-such-setting');
    expect(content().querySelector('[role="status"]')?.textContent).toBe('No se encontraron ajustes.');
    await act(async () => { input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); });
    expect(input().value).toBe('');
    expect(content().textContent).toContain('Idioma de la interfaz');
    expect(props.onClose).not.toHaveBeenCalled();
    await act(async () => { input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(props.onClose).toHaveBeenCalledOnce();
  });

  it('clears the filter when choosing a category and supports Ctrl+F', async () => {
    await render();
    await search('zz-no-such-setting');
    const appearance = Array.from(container.querySelectorAll<HTMLButtonElement>('.settings-nav-btn')).find(button => button.textContent === 'Apariencia')!;
    await act(async () => appearance.click());
    expect(input().value).toBe('');
    expect(content().textContent).toContain('Barra de imagen');
    await act(async () => {
      appearance.focus();
      appearance.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', ctrlKey: true, bubbles: true, cancelable: true }));
    });
    expect(document.activeElement).toBe(input());
  });

  it('provides English search, results, and toolbar controls', async () => {
    props = { ...props, language: 'en' };
    await render();
    expect(input().getAttribute('aria-label')).toBe('Search all settings');
    await search('toolbar');
    expect(content().querySelector('h2')?.textContent).toBe('Appearance');
    expect(content().textContent).toContain('Floating text toolbar');
    expect(content().textContent).toContain('Image toolbar');
    expect(content().textContent).toContain('Table toolbar');
    await search('table toolbar');
    expect(content().querySelector('[role="switch"]')?.textContent).toContain('Table toolbar');
    await search('zz-no-such-setting');
    expect(content().querySelector('[role="status"]')?.textContent).toBe('No matching settings found.');
  });

  it.each(['es', 'en'] as const)('renders dedicated floating notes tab and new backup headings (%s)', async language => {
    props = { ...props, language, initialTab: 'floating' };
    await render();
    const navButtons = Array.from(container.querySelectorAll<HTMLButtonElement>('.settings-nav-btn'));
    const floatingNav = navButtons.find(b => b.textContent?.includes(language === 'es' ? 'Notas Flotantes' : 'Floating Notes'));
    expect(floatingNav).toBeTruthy();

    expect(content().textContent).toContain(language === 'es' ? 'Comportamiento de notas flotantes' : 'Floating notes behavior');
    expect(content().textContent).toContain(language === 'es' ? 'Predeterminados para nuevas notas' : 'Defaults for new notes');
    expect(content().textContent).toContain(language === 'es' ? 'Color predeterminado' : 'Default note color');
    expect(content().textContent).toContain(language === 'es' ? 'Opacidad predeterminada' : 'Default note opacity');
    expect(content().textContent).toContain(language === 'es' ? 'Fijar al frente por defecto' : 'Always on top by default');
    expect(content().textContent).toContain(language === 'es' ? 'Zoom predeterminado' : 'Default zoom level');
    expect(content().textContent).toContain(language === 'es' ? 'Tamaño predeterminado' : 'Default window size');

    // Switch to maintenance tab to verify backup headings
    const maintenanceNav = navButtons.find(b => b.textContent?.includes(language === 'es' ? 'Respaldo y Datos' : 'Backup & Data'))!;
    await act(async () => maintenanceNav.click());
    expect(content().textContent).toContain(language === 'es' ? 'Respaldo manual' : 'Manual Backup');
    expect(content().textContent).toContain(language === 'es' ? 'Respaldos automáticos' : 'Automatic Backups');
  });

  it('scrolls to and highlights the auto-unlock Caps Lock setting when opened from its title bar badge', async () => {
    const scrollIntoView = vi.fn();
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, writable: true, value: scrollIntoView });
    try {
      props = { ...props, initialTab: 'lockKeys', focusSetting: 'auto-unlock-caps-lock' };
      await render();
      const target = container.querySelector<HTMLElement>('[data-setting-id="auto-unlock-caps-lock"]');
      expect(target).not.toBeNull();
      expect(target!.classList.contains('settings-target-highlight')).toBe(true);
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(target!.textContent).toContain('Desactivar Bloq Mayús por inactividad');
    } finally {
      if (original) Object.defineProperty(Element.prototype, 'scrollIntoView', original);
      else delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it('highlights the lock keys toast card when opened from the toast gear button', async () => {
    const scrollIntoView = vi.fn();
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, writable: true, value: scrollIntoView });
    try {
      props = { ...props, initialTab: 'lockKeys', focusSetting: 'caps-lock-toast' };
      await render();
      const target = container.querySelector<HTMLElement>('[data-setting-id="caps-lock-toast"]');
      expect(target).not.toBeNull();
      expect(target!.classList.contains('settings-target-highlight')).toBe(true);
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(target!.textContent).toContain('Aviso de teclas Lock');
    } finally {
      if (original) Object.defineProperty(Element.prototype, 'scrollIntoView', original);
      else delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it('keeps auto-unlock, notifications and sound in the Lock keys tab', async () => {
    props.initialTab = 'lockKeys';
    await render();
    const activeNav = container.querySelector<HTMLButtonElement>('.settings-nav-btn.active');
    expect(activeNav?.textContent).toBe('Teclas de bloqueo');
    const autoUnlock = container.querySelector<HTMLElement>('[data-setting-id="auto-unlock-caps-lock"]')!;
    const keys = container.querySelector<HTMLElement>('[data-setting-id="lock-keys-keys"]')!;
    const toast = container.querySelector<HTMLElement>('[data-setting-id="caps-lock-toast"]')!;
    const sound = container.querySelector<HTMLElement>('[data-setting-id="lock-keys-sound"]')!;
    expect(autoUnlock.textContent).toContain('Auto-desbloqueo de Bloq Mayús');
    expect(keys.querySelectorAll('.settings-lock-key-toggle')).toHaveLength(4);
    expect(toast.textContent).toContain('Aviso de teclas Lock');
    expect(sound.textContent).toContain('Sonido de teclas Lock');
    expect(sound.textContent).toContain('Ámbito del sonido');
    expect(toast.querySelector('.settings-lock-key-toggle')).toBeNull();
    // General no longer hosts the lock key cards.
    props.initialTab = 'general';
    await render();
    expect(container.querySelector('[data-setting-id="auto-unlock-caps-lock"]')).toBeNull();
    expect(container.querySelector('[data-setting-id="caps-lock-toast"]')).toBeNull();
  });

  it('configures the lock keys toast from its card and previews it', async () => {
    props.initialTab = 'lockKeys';
    props.onLockToastChange = vi.fn();
    await render();
    const card = container.querySelector<HTMLElement>('[data-setting-id="caps-lock-toast"]')!;
    expect(card).not.toBeNull();
    expect(card.textContent).toContain('Aviso de teclas Lock');
    const keysCard = container.querySelector<HTMLElement>('[data-setting-id="lock-keys-keys"]')!;
    const keyButtons = [...keysCard.querySelectorAll<HTMLButtonElement>('.settings-lock-key-toggle')];
    expect(keyButtons.map(button => button.getAttribute('aria-pressed'))).toEqual(['true', 'true', 'true', 'true']);
    await act(async () => keyButtons[0].click());
    expect(props.onLockToastChange).toHaveBeenLastCalledWith({ keys: ['num', 'scroll', 'insert'] });
    const anchors = [...card.querySelectorAll<HTMLButtonElement>('.settings-anchor-cell')];
    expect(anchors).toHaveLength(8);
    expect(card.querySelectorAll('.settings-anchor-dot')).toHaveLength(1);
    const topRight = anchors.find(button => button.getAttribute('aria-label') === 'Arriba derecha')!;
    expect(topRight.getAttribute('aria-pressed')).toBe('true');
    await act(async () => anchors[0].click());
    expect(window.cyberNotesAPI.setLockToastAnchor).toHaveBeenCalledWith('top-left');
    const preview = card.querySelector<HTMLButtonElement>('.settings-lock-toast-preview')!;
    await act(async () => preview.click());
    expect(window.cyberNotesAPI.previewLockKeyToast).toHaveBeenCalledWith();
    const enableRow = card.querySelector<HTMLElement>('button.settings-option-row')!;
    await act(async () => enableRow.click());
    expect(props.onLockToastChange).toHaveBeenLastCalledWith({ enabled: false });
  });

  it('hides the toast details when disabled and previews the rotation', async () => {
    props.initialTab = 'lockKeys';
    props.lockToast = { ...DEFAULT_LOCK_TOAST_SETTINGS, enabled: false, keys: ['num'] };
    props.onLockToastChange = vi.fn();
    await render();
    const card = container.querySelector<HTMLElement>('[data-setting-id="caps-lock-toast"]')!;
    expect(card.querySelectorAll('.settings-lock-key-toggle')).toHaveLength(0);
    expect(card.querySelectorAll('.settings-anchor-cell')).toHaveLength(0);
    const keysCard = container.querySelector<HTMLElement>('[data-setting-id="lock-keys-keys"]')!;
    expect(keysCard.querySelectorAll('.settings-lock-key-toggle')).toHaveLength(4);
    const preview = card.querySelector<HTMLButtonElement>('.settings-lock-toast-preview')!;
    await act(async () => preview.click());
    expect(window.cyberNotesAPI.previewLockKeyToast).toHaveBeenCalledWith();
    expect(props.onLockToastChange).not.toHaveBeenCalled();
  });

  it('shows the anchor saved for the target monitor and falls back to the default anchor', async () => {
    props.initialTab = 'lockKeys';
    props.lockToast = {
      ...DEFAULT_LOCK_TOAST_SETTINGS,
      anchor: 'top-right',
      anchors: { '2': 'bottom-left' },
    };
    (window.cyberNotesAPI.getToastTargetDisplay as ReturnType<typeof vi.fn>).mockResolvedValue({
      displayId: '2',
      anchor: 'bottom-left',
      label: 'Monitor 2',
    });
    await render();
    const card = container.querySelector<HTMLElement>('[data-setting-id="caps-lock-toast"]')!;
    const active = card.querySelector('.settings-anchor-cell.is-active');
    expect(active?.getAttribute('aria-label')).toBe('Abajo izquierda');
    expect(card.querySelector('.settings-anchor-target')?.textContent).toBe('Editando: Monitor 2');

    // Another monitor without a saved corner uses the default anchor.
    props.lockToast = { ...DEFAULT_LOCK_TOAST_SETTINGS, anchor: 'center-right' };
    (window.cyberNotesAPI.getToastTargetDisplay as ReturnType<typeof vi.fn>).mockResolvedValue({
      displayId: '9',
      anchor: 'center-right',
      label: 'DELL U2415',
    });
    props.lockToast = { ...props.lockToast, monitor: 'primary' };
    await render();
    const fallbackActive = container.querySelector('.settings-anchor-cell.is-active');
    expect(fallbackActive?.getAttribute('aria-label')).toBe('Centro derecha');
    expect(container.querySelector('.settings-anchor-target')?.textContent).toBe('Editando: DELL U2415');
  });

  it('plays the shared lock-key sound with each toast preview step', async () => {
    props.initialTab = 'lockKeys';
    await render();
    const preview = container.querySelector<HTMLButtonElement>('.settings-lock-toast-preview')!;
    await act(async () => preview.click());
    expect(window.cyberNotesAPI.previewLockKeyToast).toHaveBeenCalledWith();
    await act(async () => previewStepListener?.({ key: 'caps', active: true }));
    await act(async () => previewStepListener?.({ key: 'num', active: false }));
    expect(audio.playSynthSound).toHaveBeenCalledTimes(2);
    expect(audio.playSynthSound).toHaveBeenNthCalledWith(1, 'cyber-beep');
    expect(audio.playSynthSound).toHaveBeenNthCalledWith(2, 'cyber-beep');

    props.capsLockSoundEnabled = false;
    await render();
    await act(async () => previewStepListener?.({ key: 'caps', active: false }));
    expect(audio.playSynthSound).toHaveBeenCalledTimes(2);
  });

  it('plays the preset sound when the sound switch is turned on, not when muting', async () => {
    props.initialTab = 'lockKeys';
    props.capsLockSoundEnabled = false;
    props.capsLockSound = 'mechanical-click';
    props.onCapsLockSoundEnabledChange = vi.fn();
    await render();
    const mutedSound = container.querySelector<HTMLElement>('[data-setting-id="lock-keys-sound"]')!;
    const enableRow = mutedSound.querySelector<HTMLElement>('button.settings-option-row')!;
    await act(async () => enableRow.click());
    expect(props.onCapsLockSoundEnabledChange).toHaveBeenCalledWith(true);
    expect(audio.playSynthSound).toHaveBeenCalledTimes(1);
    expect(audio.playSynthSound).toHaveBeenCalledWith('mechanical-click');

    audio.playSynthSound.mockReset();
    props.capsLockSoundEnabled = true;
    await render();
    const sound = container.querySelector<HTMLElement>('[data-setting-id="lock-keys-sound"]')!;
    const disableRow = sound.querySelector<HTMLElement>('button.settings-option-row')!;
    await act(async () => disableRow.click());
    expect(props.onCapsLockSoundEnabledChange).toHaveBeenLastCalledWith(false);
    expect(audio.playSynthSound).not.toHaveBeenCalled();
  });

  it('changes the toast monitor from the toast card', async () => {
    props.initialTab = 'lockKeys';
    props.onLockToastChange = vi.fn();
    await render();
    const card = container.querySelector<HTMLElement>('[data-setting-id="caps-lock-toast"]')!;
    const monitorTrigger = card.querySelector<HTMLButtonElement>('button[role="combobox"][aria-label^="Monitor"]')!;
    expect(monitorTrigger).not.toBeNull();
    await act(async () => monitorTrigger.click());
    const primaryOption = [...document.body.querySelectorAll<HTMLElement>('[role="option"]')]
      .find(option => option.textContent?.includes('Monitor principal'))!;
    expect(primaryOption).toBeTruthy();
    await act(async () => primaryOption.click());
    expect(props.onLockToastChange).toHaveBeenCalledWith({ monitor: 'primary' });
  });

  it('toggles the lock keys sound section off and hides its controls', async () => {
    props.initialTab = 'lockKeys';
    props.onCapsLockSoundEnabledChange = vi.fn();
    await render();
    const sound = container.querySelector<HTMLElement>('[data-setting-id="lock-keys-sound"]')!;
    const rows = [...sound.querySelectorAll<HTMLElement>('.settings-option-row')];
    expect(rows).toHaveLength(3);
    expect(sound.textContent).toContain('Reproducir sonido de teclas Lock');
    expect(sound.textContent).toContain('Escuchar');
    expect(sound.textContent).toContain('Ámbito del sonido');
    await act(async () => rows[0].click());
    expect(props.onCapsLockSoundEnabledChange).toHaveBeenCalledWith(false);

    props.capsLockSoundEnabled = false;
    await render();
    const mutedSound = container.querySelector<HTMLElement>('[data-setting-id="lock-keys-sound"]')!;
    expect(mutedSound.querySelectorAll('.settings-option-row')).toHaveLength(1);
    expect(mutedSound.textContent).toContain('Reproducir sonido de teclas Lock');
    expect(mutedSound.textContent).not.toContain('Escuchar');
    expect(mutedSound.textContent).not.toContain('Ámbito del sonido');
  });

  it('toggles the tab title marquee from the editor card', async () => {
    props.initialTab = 'appearance';
    props.onTabsMarqueeEnabledChange = vi.fn();
    await render();
    const row = [...container.querySelectorAll<HTMLElement>('button.settings-option-row')]
      .find(label => label.textContent?.includes('Desplazamiento del título de pestañas'))!;
    expect(row).not.toBeNull();
    expect(row.querySelector('.custom-switch')?.classList.contains('active')).toBe(true);
    await act(async () => row.click());
    expect(props.onTabsMarqueeEnabledChange).toHaveBeenCalledWith(false);

    props.tabsMarqueeEnabled = false;
    await render();
    const offRow = [...container.querySelectorAll<HTMLElement>('button.settings-option-row')]
      .find(label => label.textContent?.includes('Desplazamiento del título de pestañas'))!;
    expect(offRow.querySelector('.custom-switch')?.classList.contains('active')).toBe(false);
  });

  it('finds the lock keys toast card from search', async () => {
    await render();
    await search('posicion');
    expect(content().textContent).toContain('Posición en pantalla');
    expect(content().textContent).not.toContain('Opacidad');
    await search('teclas lock');
    expect(content().textContent).toContain('Aviso de teclas Lock');
    expect(content().textContent).toContain('Mostrar aviso de teclas Lock');
  });

  it('returns focus to its opener without leaving the opener tooltip open', async () => {
    const onClose = vi.fn();
    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Tooltip label="Configuración" delay={0}>
            <button type="button" id="open-settings" onClick={() => setOpen(true)}>S</button>
          </Tooltip>
          {open && <SettingsModal {...props} onClose={() => { setOpen(false); onClose(); }} />}
        </>
      );
    }
    await act(async () => root.render(<Host />));
    const opener = container.querySelector<HTMLButtonElement>('#open-settings')!;
    await act(async () => {
      window.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      window.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      opener.focus();
      opener.click();
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    expect(document.querySelector('.settings-panel')).not.toBeNull();
    // The search field inside Settings owns focus while the dialog is open.
    expect(document.activeElement?.getAttribute('type')).toBe('search');

    const close = document.querySelector<HTMLButtonElement>('.settings-header-close')!;
    await act(async () => {
      window.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      close.click();
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    expect(document.querySelector('.settings-panel')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(opener);
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });

  it.each([
    { language: 'es' as const, terms: ['atajos', 'teclado'], title: 'Atajos de teclado', button: 'Ver todos los atajos' },
    { language: 'en' as const, terms: ['shortcuts', 'keyboard'], title: 'Keyboard shortcuts', button: 'View all shortcuts' },
  ])('finds the keyboard shortcuts card from any tab by search ($language)', async ({ language, terms, title, button }) => {
    const onOpenShortcuts = vi.fn();
    props.language = language;
    props.initialTab = 'appearance';
    props.onOpenShortcuts = onOpenShortcuts;
    await render();
    for (const term of terms) {
      await search(term);
      const open = Array.from(content().querySelectorAll<HTMLButtonElement>('button'))
        .find(item => item.textContent?.includes(button));
      expect(open, `${language}: ${term}`).toBeTruthy();
      expect(content().textContent).toContain(title);
    }
    const open = Array.from(content().querySelectorAll<HTMLButtonElement>('button'))
      .find(item => item.textContent?.includes(button))!;
    await act(async () => { open.click(); });
    expect(onOpenShortcuts).toHaveBeenCalledWith('appearance');
  });

  it('opens the shortcuts sheet from the General tab card', async () => {
    const onOpenShortcuts = vi.fn();
    await act(async () => root.render(<SettingsModal {...props} onOpenShortcuts={onOpenShortcuts} />));
    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
    const open = buttons.find(button => button.textContent?.includes('Ver todos los atajos'));
    expect(open).toBeTruthy();
    await act(async () => { open!.click(); });
    expect(onOpenShortcuts).toHaveBeenCalledWith('general');
  });
  it('rejects a global shortcut that conflicts with an app shortcut before saving', async () => {
    await render();
    const controls = container.querySelector('.settings-hotkey-controls')!;
    const input = controls.querySelector<HTMLInputElement>('input')!;
    setSetting.mockClear();
    await act(async () => { input.click(); });
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true }));
    });
    expect(container.textContent).toContain('Este atajo ya está en uso por Guardar nota (Ctrl+S).');
    expect(setSetting).not.toHaveBeenCalled();
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', ctrlKey: true, bubbles: true, cancelable: true }));
    });
    expect(setSetting).toHaveBeenCalledWith('toggle_hotkey', 'Ctrl+J');
    expect(setSetting).toHaveBeenCalledWith('toggle_hotkey_enabled', 'true');
  });

  it('rejects a floating notes shortcut that conflicts with an app shortcut', async () => {
    props.initialTab = 'floating';
    await render();
    const allControls = container.querySelectorAll('.settings-hotkey-controls');
    const controls = allControls[allControls.length - 1];
    const input = controls.querySelector<HTMLInputElement>('input')!;
    setSetting.mockClear();
    await act(async () => { input.click(); });
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', ctrlKey: true, bubbles: true, cancelable: true }));
    });
    expect(container.textContent).toContain('Este atajo ya está en uso por Buscar notas (Ctrl+F).');
    expect(setSetting).not.toHaveBeenCalled();
  });

  it('previews held modifiers and cancels shortcut capture with Escape', async () => {
    props.initialTab = 'general';
    await render();
    const input = container.querySelector<HTMLInputElement>('.settings-hotkey-controls input')!;
    setSetting.mockClear();
    await act(async () => input.click());
    expect(input.dataset.capturing).toBe('true');
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Control', ctrlKey: true, bubbles: true, cancelable: true }));
    });
    expect(input.value).toBe('Ctrl + …');
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    expect(input.dataset.capturing).toBeUndefined();
    expect(input.value).toBe('Alt+Shift+N');
    expect(setSetting).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('keeps backup and data rows on one layout and reserves danger colours for destructive actions', async () => {
    props.initialTab = 'maintenance';
    await render();
    const rows = [...content().querySelectorAll<HTMLElement>('.settings-data-row')];
    expect(rows.length).toBeGreaterThanOrEqual(8);
    for (const row of rows) expect(row.getAttribute('style')).toBeNull();
    expect(content().querySelectorAll('.settings-data-row-danger')).toHaveLength(1);
    const buttons = [...content().querySelectorAll<HTMLButtonElement>('button.settings-row-button')];
    const labelsOf = (list: HTMLButtonElement[]) => list.map(button => button.textContent?.trim() ?? '');
    const neutral = buttons.filter(button => !button.classList.contains('btn-danger'));
    const danger = buttons.filter(button => button.classList.contains('btn-danger'));
    expect(labelsOf(neutral)).toEqual(expect.arrayContaining(['Exportar', 'Importar', 'Respaldar ahora', 'Restaurar…']));
    expect(labelsOf(danger)).toEqual(['Restablecer', 'Borrar todo']);
    for (const button of buttons) expect(button.getAttribute('style')).toBeNull();
  });

  it('renders every card section title as an h3 section heading', async () => {
    props.initialTab = 'maintenance';
    await render();
    const headings = [...content().querySelectorAll<HTMLHeadingElement>('h3')];
    expect(headings.length).toBeGreaterThanOrEqual(4);
    for (const heading of headings) expect(heading.classList.contains('settings-section-heading')).toBe(true);
  });

  it('keeps the saved status in a live region and hides it when changes are reverted', async () => {
    props.initialTab = 'general';
    await render();
    const pill = container.querySelector<HTMLElement>('.config-autosave-pill')!;
    expect(pill.getAttribute('role')).toBe('status');
    expect(pill.getAttribute('aria-live')).toBe('polite');
    expect(pill.textContent).toBe('');
    const toggle = content().querySelector<HTMLButtonElement>('button[role="switch"]')!;
    await act(async () => toggle.click());
    expect(pill.textContent?.trim()).toBe('Guardado');
    await act(async () => toggle.click());
    expect(pill.textContent).toBe('');
  });

  it('does not report saved until the settings write confirms', async () => {
    props.initialTab = 'general';
    let confirm!: (value: boolean) => void;
    setSetting.mockImplementationOnce(() => new Promise<boolean>(resolve => { confirm = resolve; }));
    await render();
    const pill = container.querySelector<HTMLElement>('.config-autosave-pill')!;
    const toggle = content().querySelector<HTMLButtonElement>('button[role="switch"]')!;
    await act(async () => { toggle.click(); });
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(setSetting).toHaveBeenCalledWith('close_to_tray', 'true');
    expect(pill.textContent).toBe('');
    await act(async () => { confirm(true); });
    expect(pill.textContent?.trim()).toBe('Guardado');
  });

  it('keeps the saved status hidden when the settings write is rejected', async () => {
    props.initialTab = 'general';
    setSetting.mockResolvedValueOnce(false);
    await render();
    const pill = container.querySelector<HTMLElement>('.config-autosave-pill')!;
    const toggle = content().querySelector<HTMLButtonElement>('button[role="switch"]')!;
    await act(async () => { toggle.click(); });
    expect(setSetting).toHaveBeenCalledWith('close_to_tray', 'true');
    expect(pill.textContent).toBe('');
  });

  it('stays hidden when a change is reverted before its write confirms', async () => {
    props.initialTab = 'general';
    const pending: Array<(value: boolean) => void> = [];
    setSetting.mockImplementation(() => new Promise<boolean>(resolve => { pending.push(resolve); }));
    await render();
    const pill = container.querySelector<HTMLElement>('.config-autosave-pill')!;
    const toggle = content().querySelector<HTMLButtonElement>('button[role="switch"]')!;
    await act(async () => { toggle.click(); });
    await act(async () => { toggle.click(); });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    await act(async () => { pending.forEach(resolve => resolve(true)); });
    expect(pill.textContent).toBe('');
  });

  it('waits for parent callbacks and stays hidden when the callback fails', async () => {
    let settle!: (value: boolean) => void;
    const onThemeChange = vi.fn((_theme: ThemeId) => new Promise<boolean>(resolve => { settle = resolve; }));
    const themeProps = { ...props, initialTab: 'appearance' as const, onThemeChange };
    function Parent() {
      const [theme, setTheme] = useState<ThemeId>(themeProps.currentTheme);
      return (
        <SettingsModal
          {...themeProps}
          currentTheme={theme}
          onThemeChange={(next) => { setTheme(next); return onThemeChange(next); }}
        />
      );
    }
    await act(async () => root.render(<Parent />));
    const pill = container.querySelector<HTMLElement>('.config-autosave-pill')!;
    const themeCard = (index: number) => container.querySelectorAll<HTMLButtonElement>('[role="radiogroup"] [role="radio"]')[index];
    await act(async () => { themeCard(2).click(); });
    expect(onThemeChange).toHaveBeenCalledWith('light');
    expect(themeCard(2).getAttribute('aria-checked')).toBe('true');
    expect(pill.textContent).toBe('');
    await act(async () => { settle(false); });
    expect(pill.textContent).toBe('');
    await act(async () => { themeCard(2).click(); });
    await act(async () => { settle(true); });
    expect(pill.textContent?.trim()).toBe('Guardado');
  });

  it('labels every slider and shows its value with the shared slider markup', async () => {
    props.initialTab = 'appearance';
    props.colorIntensity = 60;
    props.glassBlur = 12;
    props.bgOpacity = 0.4;
    await render();
    const sliders = [...content().querySelectorAll<HTMLInputElement>('.settings-slider-row input[type="range"]')];
    expect(sliders.map(input => input.getAttribute('aria-label'))).toEqual([
      'Intensidad', 'Efecto Glass (Desenfoque)', 'Opacidad del Overlay',
    ]);
    expect(sliders.map(input => input.getAttribute('aria-valuetext'))).toEqual(['60%', '12px', '40%']);
    const values = [...content().querySelectorAll('.settings-slider-value')].map(node => node.textContent);
    expect(values).toEqual(['60%', '12px', '40%']);
    expect(content().querySelector('.settings-slider-scale')?.textContent).toBe('SuaveIntenso');
  });

  it('edits the Caps Lock inactivity step from a single ordered scale', async () => {
    props.initialTab = 'lockKeys';
    props.autoUnlockCapsLock = true;
    props.autoUnlockCapsLockTimeout = 10;
    props.onAutoUnlockCapsLockTimeoutChange = vi.fn();
    await render();
    const slider = content().querySelector<HTMLInputElement>('input[aria-label="Tiempo de inactividad"]')!;
    expect(slider.value).toBe('1');
    expect(slider.max).toBe('16');
    expect(slider.getAttribute('aria-valuetext')).toBe('10s');
    expect(content().querySelector('.settings-slider-value')?.textContent).toBe('10s');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(slider, '6');
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      slider.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(props.onAutoUnlockCapsLockTimeoutChange).toHaveBeenCalledWith(120);
  });

  it('uses the shared data row layout in General, Stats and Security', async () => {
    for (const tab of ['general', 'stats', 'security'] as const) {
      await act(async () => root.render(null));
      props.initialTab = tab;
      await render();
      const rows = [...content().querySelectorAll<HTMLElement>('.settings-data-row')];
      expect(rows.length, tab).toBeGreaterThan(0);
      for (const row of rows) expect(row.getAttribute('style'), tab).toBeNull();
      if (tab === 'general') {
        expect(content().querySelector('.settings-data-row .settings-row-input')).not.toBeNull();
      }
      if (tab === 'security') {
        expect(content().textContent).toContain('Tiempo de inactividad');
        expect(content().querySelector('.settings-data-row .settings-row-select')).not.toBeNull();
      }
    }
  });

  it('waits for the update notifications write before reporting saved', async () => {
    props.initialTab = 'general';
    let confirm!: (value: boolean) => void;
    setSetting.mockImplementation((name: string) =>
      name === 'auto_check_updates'
        ? new Promise<boolean>(resolve => { confirm = resolve; })
        : Promise.resolve(true));
    await render();
    const pill = container.querySelector<HTMLElement>('.config-autosave-pill')!;
    const control = content().querySelector<HTMLButtonElement>('button[aria-labelledby="notes-update-notifications-title"]')!;
    await act(async () => { control.click(); });
    expect(setSetting).toHaveBeenCalledWith('auto_check_updates', 'false');
    expect(pill.textContent).toBe('');
    await act(async () => {
      confirm(true);
      publishSetting({ key: 'auto_check_updates', value: 'false' });
    });
    expect(pill.textContent?.trim()).toBe('Guardado');
  });

  it('keeps the saved status hidden when the update notifications write is rejected', async () => {
    props.initialTab = 'general';
    setSetting.mockResolvedValueOnce(false);
    await render();
    const pill = container.querySelector<HTMLElement>('.config-autosave-pill')!;
    const control = content().querySelector<HTMLButtonElement>('button[aria-labelledby="notes-update-notifications-title"]')!;
    await act(async () => { control.click(); });
    expect(setSetting).toHaveBeenCalledWith('auto_check_updates', 'false');
    expect(pill.textContent).toBe('');
    expect(control.getAttribute('aria-checked')).toBe('true');
  });

});
