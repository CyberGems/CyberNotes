// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_LOCK_TOAST_SETTINGS } from '../../shared/toast';
import SettingsModal from './SettingsModal';
import { TRANSLATIONS } from '../languages';
import type { UsageStats } from '../types';

const audio = vi.hoisted(() => ({ playSynthSound: vi.fn() }));
vi.mock('../utils/audio', () => ({ playSynthSound: audio.playSynthSound }));

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sampleStats: UsageStats = {
  firstOpen: '2026-03-14',
  totalOpens: 412,
  activeDays: 96,
  currentStreak: 7,
  longestStreak: 23,
  totalUnlocks: 58,
  createdTotal: 137,
  stickiesTotal: 19,
  wordsWrittenTotal: 18340,
};

const emptyStats: UsageStats = {
  firstOpen: null,
  totalOpens: 0,
  activeDays: 0,
  currentStreak: 0,
  longestStreak: 0,
  totalUnlocks: 0,
  createdTotal: 0,
  stickiesTotal: 0,
  wordsWrittenTotal: 0,
};

describe('cumulative statistics tab', () => {
  let root: ReturnType<typeof createRoot>;
  let container: HTMLDivElement;
  let props: ComponentProps<typeof SettingsModal>;
  let getUsageStats: ReturnType<typeof vi.fn>;
  let purgeUsageStats: ReturnType<typeof vi.fn>;
  let setSetting: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    setSetting = vi.fn().mockResolvedValue(true);
    getUsageStats = vi.fn().mockResolvedValue({ ok: true, stats: sampleStats });
    purgeUsageStats = vi.fn().mockResolvedValue({ ok: true });
    audio.playSynthSound.mockReset();
    vi.stubGlobal('cyberNotesAPI', {
      hasPassword: vi.fn().mockResolvedValue(false), hasRecoveryCode: vi.fn().mockResolvedValue(false),
      getSetting: vi.fn().mockResolvedValue(null), getSettings: vi.fn().mockResolvedValue({}),
      getVersions: vi.fn().mockResolvedValue({ app: '1.21.0' }), getAutoStart: vi.fn().mockResolvedValue(false),
      listDictionaryWords: vi.fn().mockResolvedValue({ ok: true, words: [] }),
      listAccessLog: vi.fn().mockResolvedValue({ ok: true, events: [] }),
      setSetting, getUsageStats, purgeUsageStats,
      previewLockKeyToast: vi.fn().mockResolvedValue(true),
      onLockToastPreviewStep: vi.fn(() => () => {}),
      getToastTargetDisplay: vi.fn().mockResolvedValue({ displayId: '1', anchor: 'top-right', label: 'Monitor 1' }),
      setLockToastAnchor: vi.fn().mockResolvedValue({ ok: true }),
      onSettingChanged: vi.fn(() => () => {}),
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
      capsLockSound: 'cyber-beep', onCapsLockSoundChange: noop, capsLockSoundEnabled: true, onCapsLockSoundEnabledChange: noop,
      capsLockSoundScope: 'app', onCapsLockSoundScopeChange: noop,
      lockToast: DEFAULT_LOCK_TOAST_SETTINGS, onLockToastChange: vi.fn(),
      onClose: vi.fn(), onLock: noop, tabsWidthMode: 'normal', onTabsWidthModeChange: noop,
      tabsMarqueeEnabled: true, onTabsMarqueeEnabledChange: noop,
      showMinimap: false, onShowMinimapChange: noop, showWordCounter: true, onShowWordCounterChange: noop,
      showKeyboardIndicators: true, onShowKeyboardIndicatorsChange: noop,
      showFloatingToolbar: true, onShowFloatingToolbarChange: vi.fn(),
      showImageToolbar: true, onShowImageToolbarChange: vi.fn(), hiddenToolbarIds: [], onHiddenToolbarIdsChange: noop,
      showTableToolbar: true, onShowTableToolbarChange: vi.fn(),
      initialTab: 'stats',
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
  const pill = () => container.querySelector<HTMLElement>('.config-autosave-pill')?.textContent ?? '';
  const switchRow = () => content().querySelector<HTMLButtonElement>('button[role="switch"]')!;
  const confirm = () => document.querySelector<HTMLButtonElement>('.confirm-dialog-card .modal-action-btn.is-danger')!;
  const cancel = () => document.querySelector<HTMLButtonElement>('.confirm-dialog-card .modal-action-btn.is-cancel')!;
  const retryButton = () => [...content().querySelectorAll<HTMLButtonElement>('button')]
    .find(b => b.textContent?.includes(TRANSLATIONS.es.settings.retry));
  const resetButton = () => [...content().querySelectorAll<HTMLButtonElement>('button')]
    .find(b => b.textContent?.includes(TRANSLATIONS.es.settings.resetStatistics));

  async function render() {
    await act(async () => root.render(<SettingsModal {...props} />));
    await act(async () => { await Promise.resolve(); });
  }

  it('shows cumulative totals with a prominent start date and no hide button', async () => {
    await render();
    expect(getUsageStats).toHaveBeenCalledTimes(1);
    expect(content().querySelector('.settings-usage-since-label')?.textContent).toBe('En uso desde');
    expect(content().querySelector('.settings-usage-since-date')?.textContent).toBe('14 mar 2026');
    expect(content().querySelector('.settings-usage-since-detail')?.textContent).toContain('412');

    const tiles = [...content().querySelectorAll<HTMLElement>('.settings-usage-tile')];
    expect(tiles).toHaveLength(6);
    const values = tiles.map(t => t.querySelector('.settings-usage-tile-value')?.textContent);
    expect(values).toEqual(['137', '18.340', '19', '96', '58', '7']);
    for (const tile of tiles) {
      expect(tile.getAttribute('tabindex')).toBe('0');
      expect(tile.getAttribute('aria-label')).toBeTruthy();
    }
    // The privacy statement appears once (in the tab description), not duplicated in a tooltip.
    expect(content().querySelector('.settings-tab-description')?.textContent)
      .toBe(TRANSLATIONS.es.settings.tabStatsDescription);
    expect(content().textContent?.split(TRANSLATIONS.es.settings.tabStatsDescription).length - 1).toBe(1);
    expect(content().querySelector('.settings-usage-since-label .settings-info-button')?.getAttribute('aria-label'))
      .toBe(TRANSLATIONS.es.settings.inUseSinceTooltip);

    // Inventory snapshots are gone.
    for (const label of ['Carpetas', 'Imágenes', 'Promedio', 'Nuevas (7 días)']) {
      expect(content().textContent).not.toContain(label);
    }
    // No Hide or Show toggles: totals load automatically and stay visible.
    expect(content().textContent).not.toContain('Ocultar');
    expect(content().textContent).not.toContain('Mostrar estadísticas');
    expect(resetButton()).toBeDefined();
  });

  it('merges the card heading into the toggle row without "track activity" or repeated titles', async () => {
    await render();
    expect(content().querySelector('.settings-tab-title')?.textContent).toBe('Tus estadísticas');
    expect(content().querySelector('.settings-tab-description')?.textContent).not.toContain('Estadísticas');
    const card = content().querySelector('.settings-card')!;
    expect(card.querySelector('h3')).toBeNull();
    expect(card.querySelector('.settings-row-name')?.textContent).toBe('Registro acumulativo');
    expect(card.querySelector('.settings-row-help')?.textContent)
      .toBe(TRANSLATIONS.es.settings.trackActivityDescription);
    expect(content().textContent).not.toContain('Registrar actividad');
    expect(content().textContent).not.toContain('Track activity');
  });

  it('shows the user display name in the statistics header when configured', async () => {
    props.displayName = 'Carlos';
    await render();
    expect(content().querySelector('.settings-tab-title')?.textContent)
      .toBe(TRANSLATIONS.es.settings.statsTitleForUser.replace('{name}', 'Carlos'));
    expect(container.querySelector('.settings-nav-btn.active')?.textContent)
      .toContain(TRANSLATIONS.es.settings.statistics);

    act(() => root.unmount());
    root = createRoot(container);
    props.language = 'en';
    await render();
    expect(content().querySelector('.settings-tab-title')?.textContent)
      .toBe(TRANSLATIONS.en.settings.statsTitleForUser.replace('{name}', 'Carlos'));
  });

  it('confirms before purging and only purges after the preference write succeeds', async () => {
    await render();
    await act(async () => switchRow().click());
    expect(document.querySelector('.confirm-dialog-card')?.textContent)
      .toContain(TRANSLATIONS.es.settings.disableStatsConfirm);
    await act(async () => cancel().click());
    expect(setSetting).not.toHaveBeenCalled();
    expect(purgeUsageStats).not.toHaveBeenCalled();

    await act(async () => switchRow().click());
    await act(async () => confirm().click());
    expect(setSetting).toHaveBeenCalledWith('usage_stats_enabled', 'false');
    expect(purgeUsageStats).toHaveBeenCalledTimes(1);
    expect(setSetting.mock.invocationCallOrder[0]).toBeLessThan(purgeUsageStats.mock.invocationCallOrder[0]);
    expect(switchRow().getAttribute('aria-checked')).toBe('false');
    expect(pill()).toContain('Guardado');
  });

  it('does not purge when the disable preference write fails', async () => {
    setSetting.mockResolvedValueOnce(false);
    await render();
    await act(async () => switchRow().click());
    await act(async () => confirm().click());
    expect(purgeUsageStats).not.toHaveBeenCalled();
    expect(switchRow().getAttribute('aria-checked')).toBe('true');
    expect(pill()).toBe('');
  });

  it('rolls back the preference and reports an error when the purge fails', async () => {
    purgeUsageStats.mockResolvedValueOnce({ ok: false });
    await render();
    await act(async () => switchRow().click());
    await act(async () => confirm().click());
    expect(setSetting).toHaveBeenCalledWith('usage_stats_enabled', 'true');
    expect(content().querySelector('.settings-error-note')?.getAttribute('role')).toBe('alert');
    expect(switchRow().getAttribute('aria-checked')).toBe('true');
    expect(pill()).toBe('');
  });

  it('reports reset failures and reloads totals after a successful reset', async () => {
    purgeUsageStats.mockResolvedValueOnce({ ok: false });
    await render();
    await act(async () => resetButton()!.click());
    await act(async () => confirm().click());
    expect(content().querySelector('.settings-error-note')?.getAttribute('role')).toBe('alert');
    expect(pill()).toBe('');

    getUsageStats.mockResolvedValueOnce({ ok: true, stats: emptyStats });
    await act(async () => resetButton()!.click());
    await act(async () => confirm().click());
    expect(purgeUsageStats).toHaveBeenCalledTimes(2);
    expect(getUsageStats).toHaveBeenCalledTimes(2);
    expect(content().querySelector('.settings-usage-since-date')?.textContent).toBe('—');
    expect(pill()).toContain('Guardado');
  });

  it('offers a retry when loading totals fails', async () => {
    getUsageStats.mockResolvedValueOnce({ ok: false });
    await render();
    expect(content().querySelector('.settings-error-note')?.textContent)
      .toContain(TRANSLATIONS.es.settings.couldNotCalculate);
    expect(retryButton()).toBeDefined();
    await act(async () => retryButton()!.click());
    expect(content().querySelector('.settings-usage-since-date')?.textContent).toBe('14 mar 2026');
  });
});
