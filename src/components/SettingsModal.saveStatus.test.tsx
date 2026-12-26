// @vitest-environment jsdom
import { act, useState, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_LOCK_TOAST_SETTINGS } from '../../shared/toast';
import SettingsModal from './SettingsModal';
import type { ThemeId } from '../types';

const audio = vi.hoisted(() => ({ playSynthSound: vi.fn() }));
vi.mock('../utils/audio', () => ({ playSynthSound: audio.playSynthSound }));

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('settings save status', () => {
  let root: ReturnType<typeof createRoot>;
  let container: HTMLDivElement;
  let props: ComponentProps<typeof SettingsModal>;
  const setSetting = vi.fn().mockResolvedValue(true);
  const settingListeners = new Set<(change: { key: string; value: string }) => void>();
  const publishSetting = (change: { key: string; value: string }) => {
    settingListeners.forEach(listener => listener(change));
  };

  beforeEach(() => {
    setSetting.mockReset().mockResolvedValue(true);
    settingListeners.clear();
    audio.playSynthSound.mockReset();
    vi.stubGlobal('cyberNotesAPI', {
      hasPassword: vi.fn().mockResolvedValue(false), hasRecoveryCode: vi.fn().mockResolvedValue(false),
      getSetting: vi.fn().mockResolvedValue(null), getSettings: vi.fn().mockResolvedValue({}),
      getVersions: vi.fn().mockResolvedValue({ app: '1.17.0' }), getAutoStart: vi.fn().mockResolvedValue(false),
      listDictionaryWords: vi.fn().mockResolvedValue({ ok: true, words: [] }),
      listAccessLog: vi.fn().mockResolvedValue({ ok: true, events: [] }), setSetting,
      getUsageStats: vi.fn().mockResolvedValue({ ok: true, stats: null }),
      purgeUsageStats: vi.fn().mockResolvedValue({ ok: true }),
      previewLockKeyToast: vi.fn().mockResolvedValue(true),
      onLockToastPreviewStep: vi.fn(() => () => {}),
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

  const content = () => container.querySelector<HTMLElement>('.settings-content')!;

  async function render() {
    await act(async () => root.render(<SettingsModal {...props} />));
  }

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
