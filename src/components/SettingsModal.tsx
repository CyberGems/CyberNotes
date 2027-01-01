import { useState, useEffect, useEffectEvent, useLayoutEffect, useRef, useCallback, Fragment, startTransition, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ThemeId, type UsageStats } from '../types';
import { type AccentId } from '../themes';
import { EditorFontId, DEFAULT_EDITOR_FONT } from '../fonts';
import { Language, TRANSLATIONS, fill } from '../languages';
import { useUpdateNotifications } from '../hooks/useUpdateNotifications';
import { BarChart3, Copy, Database, History, KeyRound, Keyboard, Palette, Search, Settings, Shield, SlidersHorizontal, StickyNote, X } from 'lucide-react';
import { DEFAULT_LOCK_TOAST_SETTINGS, type LockToastSettings, type ToastAnchor } from '../../shared/toast';
import { playSynthSound } from '../utils/audio';
import { DEFAULT_AUTO_BACKUP_KEEP, isBackupFile } from '../../shared/backup';
import { DialogHost, DialogOptions } from './ConfirmDialog';
import BrandIcon from './BrandIcon';
import { EnterGlyph, EscHint, KeyHint, useModalKeys, useDialogFocusTrap } from './ModalActions';
import Tooltip from './Tooltip';
import { useInputContextMenu } from '../hooks/useInputContextMenu';
import { DEFAULT_STICKY_TOGGLE_HOTKEY, DEFAULT_TOGGLE_HOTKEY, useHotkeyCapture } from '../hooks/useHotkeyCapture';
import SettingsSearch, { normalizeSettingsSearch, SettingsSearchGroup } from './SettingsSearch';
import OnboardingModal from './OnboardingModal';
import { SettingsGeneralTab } from './SettingsGeneralTab';
import { SettingsAppearanceTab } from './SettingsAppearanceTab';
import { SettingsFloatingTab } from './SettingsFloatingTab';
import { SettingsLockKeysTab } from './SettingsLockKeysTab';
import { SettingsSecurityTab } from './SettingsSecurityTab';
import { SettingsStatsTab } from './SettingsStatsTab';
import { SettingsMaintenanceTab } from './SettingsMaintenanceTab';
import { SETTINGS_TABS, type SettingsTab as Tab } from '../utils/settingsTabs';
export { SETTINGS_TABS };
export type { Tab };
import { formatBackupDate, formatBackupSize } from './settingsFormat';
import { formatDisplayName } from './WelcomeGreeting';
import { createAppearancePeek } from '../utils/appearancePeek';

/** Parent callbacks may confirm their write by resolving (or returning a boolean). */
type PersistResult = void | boolean | Promise<void | boolean>;

interface Props {
  language: Language;
  displayName?: string | null;
  onWelcomeSaved?: (changes: Partial<import('../types').WelcomePreferences>) => void;
  onDisplayNameChange?: (name: string) => void | Promise<void>;
  onLanguageChange: (lang: Language) => PersistResult;
  accent?: AccentId;
  onAccentChange?: (accent: AccentId) => PersistResult;
  currentTheme: ThemeId;
  onThemeChange: (t: ThemeId) => PersistResult;
  colorIntensity: number;
  onIntensityChange: (v: number) => PersistResult;
  bgImage: string | null;
  onBgImageChange: (url: string | null) => PersistResult;
  glassBlur: number;
  onBlurChange: (v: number) => PersistResult;
  bgOpacity: number;
  onOpacityChange: (v: number) => PersistResult;
  autoLockMinutes: number;
  onAutoLockChange: (v: number) => PersistResult;
  rememberLastNote: boolean;
  onRememberLastNoteChange: (v: boolean) => PersistResult;
  showLineCounter: boolean;
  onShowLineCounterChange: (v: boolean) => PersistResult;
  showLineGutter: boolean;
  onShowLineGutterChange: (v: boolean) => PersistResult;
  showWrapGuides: boolean;
  onShowWrapGuidesChange: (v: boolean) => PersistResult;
  autosaveEnabled: boolean;
  onAutosaveEnabledChange: (v: boolean) => PersistResult;
  autoUnlockCapsLock: boolean;
  onAutoUnlockCapsLockChange: (v: boolean) => PersistResult;
  autoUnlockCapsLockTimeout: number;
  onAutoUnlockCapsLockTimeoutChange: (v: number) => PersistResult;
  capsLockSound: string;
  onCapsLockSoundChange: (v: string) => PersistResult;
  capsLockSoundEnabled?: boolean;
  onCapsLockSoundEnabledChange?: (v: boolean) => PersistResult;
  capsLockSoundScope: string;
  onCapsLockSoundScopeChange: (v: string) => PersistResult;
  lockToast?: LockToastSettings;
  onLockToastChange?: (patch: Partial<LockToastSettings>) => PersistResult;
  onClose: () => void;
  onLock: () => void;
  onOpenAbout?: () => void;
  onOpenShortcuts?: (tab: Tab) => void;
  onOpenTrayPin?: () => void;
  tabsWidthMode: 'normal' | 'wide';
  onTabsWidthModeChange: (v: 'normal' | 'wide') => PersistResult;
  tabsMarqueeEnabled?: boolean;
  onTabsMarqueeEnabledChange?: (v: boolean) => PersistResult;
  editorFont?: EditorFontId;
  onEditorFontChange?: (font: EditorFontId) => PersistResult;
  showMinimap: boolean;
  onShowMinimapChange: (v: boolean) => PersistResult;
  showWordCounter: boolean;
  onShowWordCounterChange: (v: boolean) => PersistResult;
  showKeyboardIndicators: boolean;
  onShowKeyboardIndicatorsChange: (v: boolean) => PersistResult;
  showFloatingToolbar: boolean;
  onShowFloatingToolbarChange: (v: boolean) => PersistResult;
  showImageToolbar: boolean;
  onShowImageToolbarChange: (v: boolean) => PersistResult;
  showTableToolbar: boolean;
  onShowTableToolbarChange: (v: boolean) => PersistResult;
  hiddenToolbarIds: string[];
  onHiddenToolbarIdsChange: (ids: string[]) => PersistResult;
  initialTab?: Tab;
  focusSetting?: string | null;
}

const DISMISSIBLE_CONFIRMATION_KEYS = [
  'confirm_move_note_to_trash_dismissed',
  'confirm_leave_note_dismissed',
  'close_choice_remembered',
] as const;

export default function SettingsModal({
  language, displayName, onWelcomeSaved, onDisplayNameChange, onLanguageChange,
  accent = 'cyan', onAccentChange, currentTheme, onThemeChange, colorIntensity, onIntensityChange,
  bgImage, onBgImageChange, glassBlur, onBlurChange, bgOpacity, onOpacityChange,
  autoLockMinutes, onAutoLockChange,
  rememberLastNote, onRememberLastNoteChange,
  showLineCounter, onShowLineCounterChange,
  showLineGutter, onShowLineGutterChange,
  showWrapGuides, onShowWrapGuidesChange,
  autosaveEnabled, onAutosaveEnabledChange,
  autoUnlockCapsLock, onAutoUnlockCapsLockChange,
  autoUnlockCapsLockTimeout, onAutoUnlockCapsLockTimeoutChange,
  capsLockSound, onCapsLockSoundChange,
  capsLockSoundEnabled = true, onCapsLockSoundEnabledChange,
  capsLockSoundScope, onCapsLockSoundScopeChange,
  lockToast = DEFAULT_LOCK_TOAST_SETTINGS, onLockToastChange,
  onClose, onLock, onOpenAbout, onOpenShortcuts, onOpenTrayPin,
  tabsWidthMode, onTabsWidthModeChange,
  tabsMarqueeEnabled = true, onTabsMarqueeEnabledChange,
  editorFont = DEFAULT_EDITOR_FONT, onEditorFontChange,
  showMinimap, onShowMinimapChange,
  showWordCounter, onShowWordCounterChange,
  showKeyboardIndicators, onShowKeyboardIndicatorsChange,
  showFloatingToolbar, onShowFloatingToolbarChange,
  showImageToolbar, onShowImageToolbarChange,
  showTableToolbar, onShowTableToolbarChange,
  hiddenToolbarIds, onHiddenToolbarIdsChange,
  initialTab = 'general',
  focusSetting = null,
}: Props) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [appearancePeek] = useState(() => createAppearancePeek());
  useEffect(() => () => appearancePeek.dispose(), [appearancePeek]);
  const [highlightedSetting, setHighlightedSetting] = useState<string | null>(null);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searching = normalizeSettingsSearch(searchQuery).length > 0;
  // Per-monitor anchor: the selector edits the monitor chosen by the toast
  // monitor setting (primary or display under the cursor).
  const [anchorTargetId, setAnchorTargetId] = useState<string | null>(null);
  const [anchorTargetLabel, setAnchorTargetLabel] = useState<string | null>(null);
  // The toast preview rotates through the notified keys in the main process;
  // mirror each step with the shared lock-key sound so both are previewed.
  // A legacy "off" preset is treated as the default preset with sound muted.
  const soundPreset = capsLockSound === 'off' ? 'cyber-beep' : (capsLockSound || 'cyber-beep');
  useEffect(() => {
    if (!capsLockSoundEnabled) return;
    return window.cyberNotesAPI?.onLockToastPreviewStep?.(() => {
      playSynthSound(soundPreset);
    });
  }, [capsLockSoundEnabled, soundPreset]);
  const refreshAnchorTarget = useCallback(async () => {
    try {
      const target = await window.cyberNotesAPI?.getToastTargetDisplay?.();
      const id = target && typeof target.displayId === 'string' ? target.displayId : '';
      setAnchorTargetId(id || null);
      setAnchorTargetLabel(target && typeof target.label === 'string' && target.label.trim() ? target.label.trim() : null);
    } catch {
      setAnchorTargetId(null);
      setAnchorTargetLabel(null);
    }
  }, []);
  useEffect(() => {
    if (tab !== 'lockKeys' && !searching) return;
    if (!lockToast.enabled) return;
    void refreshAnchorTarget();
  }, [tab, searching, lockToast.monitor, lockToast.enabled, refreshAnchorTarget]);
  const effectiveToastAnchor = anchorTargetId && lockToast.anchors?.[anchorTargetId]
    ? lockToast.anchors[anchorTargetId]
    : lockToast.anchor;
  const searchInputRef = useRef<HTMLInputElement>(null);
  const settingsContentRef = useRef<HTMLDivElement>(null);
  const searchGenerationRef = useRef(0);
  // The query updates as a transition so typing never blocks on the results
  // render; the generation guard drops transitions superseded by a clear.
  const applySearchQuery = (next: string) => {
    const generation = ++searchGenerationRef.current;
    startTransition(() => {
      if (searchGenerationRef.current === generation) setSearchQuery(next);
    });
  };
  const clearSearchQuery = () => {
    searchGenerationRef.current += 1;
    setSearchQuery('');
  };
  useEffect(() => {
    // Situar el foco de una vez en la barra de búsqueda al abrir la configuración
    if (!restorePickerOpen && !showRecDialog && !dialog) {
      searchInputRef.current?.focus();
    }
    // Focus once on open: later dialog changes must not steal it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    // Reset on tab changes and when search opens or closes, never while the
    // user is refining a query and reading the results list.
    if (settingsContentRef.current) settingsContentRef.current.scrollTop = 0;
  }, [tab, searching]);
  useEffect(() => {
    setHighlightedSetting(null);
    if (!focusSetting) return;
    const target = settingsContentRef.current?.querySelector<HTMLElement>(`[data-setting-id="${focusSetting}"]`);
    if (!target) return;
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ block: 'center' });
    }
    setHighlightedSetting(focusSetting);
    const timer = setTimeout(() => setHighlightedSetting(null), 2400);
    return () => clearTimeout(timer);
  }, [focusSetting, tab]);
  const [appVersion, setAppVersion] = useState('');
  const [encrypted, setEncrypted] = useState(false);
  const [backupSecret, setBackupSecret] = useState('');
  const [hasPassword, setHasPassword] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [pwdMessage, setPwdMessage] = useState('');
  const [pwdError, setPwdError] = useState(false);
  const [pwdLoading, setPwdLoading] = useState(false);
  const [recHas, setRecHas] = useState(false);
  const recoverySecret = useRef('');
  const [recCode, setRecCode] = useState<string | null>(null);
  const [recAck, setRecAck] = useState(false);
  const [recHint, setRecHint] = useState('');
  const [recMessage, setRecMessage] = useState('');
  const [recError, setRecError] = useState(false);
  const [recLoading, setRecLoading] = useState(false);
  const [authMethod, setAuthMethod] = useState<'password' | 'pin'>('password');
  const [storedMethod, setStoredMethod] = useState<'password' | 'pin' | null>(null);
  const [showRecDialog, setShowRecDialog] = useState(false);
  const [recDialogMode, setRecDialogMode] = useState<'first' | 'regen' | 'encrypt'>('first');
  const [closeToTray, setCloseToTray] = useState(false);
  const [minimizeToTray, setMinimizeToTray] = useState(false);
  const [autoStart, setAutoStart] = useState(false);
  const [updateNotifications, changeUpdateNotifications] = useUpdateNotifications();
  const updateCopy = TRANSLATIONS[language].about;
  const [toggleHotkey, setToggleHotkey] = useState(DEFAULT_TOGGLE_HOTKEY);
  const [stickyRestoreOnStartup, setStickyRestoreOnStartup] = useState(true);
  const [stickySkipTaskbar, setStickySkipTaskbar] = useState(true);
  const [stickyLockAction, setStickyLockAction] = useState<'hide' | 'shield'>('hide');
  const [stickyDefaultColor, setStickyDefaultColor] = useState('random');
  const [stickyDefaultOpacity, setStickyDefaultOpacity] = useState(1);
  const [stickyDefaultPinned, setStickyDefaultPinned] = useState(true);
  const [stickyDefaultZoom, setStickyDefaultZoom] = useState(1);
  const [stickyDefaultSize, setStickyDefaultSize] = useState('standard');
  const [dismissedConfirmationCount, setDismissedConfirmationCount] = useState(0);
  const [restoreNoticesFeedback, setRestoreNoticesFeedback] = useState(false);
  const restoreNoticesTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (restoreNoticesTimerRef.current) clearTimeout(restoreNoticesTimerRef.current);
  }, []);
  const [autoBackupEnabled, setAutoBackupEnabled] = useState(true);
  const [autoBackupHours, setAutoBackupHours] = useState('24');
  const [autoBackupKeep, setAutoBackupKeep] = useState(String(DEFAULT_AUTO_BACKUP_KEEP));
  const [autoBackupLast, setAutoBackupLast] = useState<string | null>(null);
  const [backupFolder, setBackupFolder] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [stickyToggleHotkey, setStickyToggleHotkey] = useState(DEFAULT_STICKY_TOGGLE_HOTKEY);

  const handleSetHotkey = async (val: string) => {
    setToggleHotkey(val);
    await persist(async () => {
      const saved = await window.cyberNotesAPI.setSetting('toggle_hotkey', val.trim() || 'disabled');
      const enabled = await window.cyberNotesAPI.setSetting('toggle_hotkey_enabled', val.trim() ? 'true' : 'false');
      return saved !== false && enabled !== false;
    });
  };

  const handleSetStickyHotkey = async (val: string) => {
    setStickyToggleHotkey(val);
    await persist(async () => {
      const saved = await window.cyberNotesAPI.setSetting('sticky_toggle_hotkey', val.trim() || 'disabled');
      const enabled = await window.cyberNotesAPI.setSetting('sticky_toggle_hotkey_enabled', val.trim() ? 'true' : 'false');
      return saved !== false && enabled !== false;
    });
  };

  const mainHotkey = useHotkeyCapture({
    language,
    value: toggleHotkey,
    defaultValue: DEFAULT_TOGGLE_HOTKEY,
    onChange: handleSetHotkey,
    otherHotkey: stickyToggleHotkey,
    otherHotkeyMessage: TRANSLATIONS[language].settings.thisShortcutIsAlreadyUsedForFloatingNotes,
    target: 'toggleWindow',
  });

  const floatingHotkey = useHotkeyCapture({
    language,
    value: stickyToggleHotkey,
    defaultValue: DEFAULT_STICKY_TOGGLE_HOTKEY,
    onChange: handleSetStickyHotkey,
    otherHotkey: toggleHotkey,
    otherHotkeyMessage: TRANSLATIONS[language].settings.thisShortcutIsAlreadyUsedForTheMain,
    target: 'toggleSticky',
  });

  const [hasSavedChanges, setHasSavedChanges] = useState(false);
  // Bumped on every completed settings write so the nav-footer hairline
  // replays its green pulse per save action (suite standard).
  const [savePulse, setSavePulse] = useState(0);
  const savePulseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingWritesRef = useRef(0);
  const batchFailedRef = useRef(false);
  const snapshotRef = useRef<string | null>(null);
  useEffect(() => () => {
    if (savePulseTimer.current) clearTimeout(savePulseTimer.current);
  }, []);

  /**
   * Runs one persisted change and reports "Saved" only after the write
   * confirms. The pill stays hidden while any write of the batch is in
   * flight, when a write is rejected or throws, and when a snapshot-tracked
   * change ends up back at the loaded value.
   */
  const persist = async <T,>(
    action: () => T | Promise<T>,
    options?: { snapshotTracked?: boolean },
  ): Promise<T | undefined> => {
    const snapshotTracked = options?.snapshotTracked ?? true;
    if (pendingWritesRef.current === 0) batchFailedRef.current = false;
    pendingWritesRef.current += 1;
    setHasSavedChanges(false);
    let failed = false;
    try {
      const result = await action();
      if (result === false) failed = true;
      return result;
    } catch {
      failed = true;
      return undefined;
    } finally {
      if (failed) batchFailedRef.current = true;
      pendingWritesRef.current -= 1;
      if (pendingWritesRef.current === 0) {
        if (batchFailedRef.current) {
          setHasSavedChanges(false);
        } else {
          setSavePulse((p) => p + 1);
          if (savePulseTimer.current) clearTimeout(savePulseTimer.current);
          savePulseTimer.current = setTimeout(() => setSavePulse(0), 1600);
          const dirty = snapshotRef.current !== null && snapshotRef.current !== initialSnapshotRef.current;
          setHasSavedChanges(!snapshotTracked || dirty);
        }
      }
    }
  };

  /** Routes a parent-owned setting callback through the save tracker. */
  const track = <T,>(callback: ((value: T) => PersistResult) | undefined) => (value: T) => {
    void persist(() => {
      if (!callback) return false;
      return callback(value);
    });
  };

  const handleChangeUpdateNotifications = (next: boolean) =>
    persist(() => changeUpdateNotifications(next));

  const [loaded, setLoaded] = useState(false);
  const initialSnapshotRef = useRef<string | null>(null);

  const handleToggleStickyRestore = async (val: boolean) => {
    setStickyRestoreOnStartup(val);
    await persist(() => window.cyberNotesAPI.setSetting('sticky_restore_on_startup', val ? 'true' : 'false'));
  };

  const [showSuitePromo, setShowSuitePromo] = useState(true);

  const handleToggleSuitePromo = async (val: boolean) => {
    setShowSuitePromo(val);
    await persist(() => window.cyberNotesAPI.setSetting('show_suite_promo', val ? 'true' : 'false'));
  };

  const [usageStatsOn, setUsageStatsOn] = useState(true);
  const [usageStats, setUsageStats] = useState<UsageStats | null>(null);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState(false);

  const handleLoadUsageStats = useCallback(async () => {
    setUsageLoading(true);
    setUsageError(false);
    try {
      const res = await window.cyberNotesAPI.getUsageStats();
      if (res?.ok && res.stats) {
        setUsageStats(res.stats);
        return true;
      }
      setUsageError(true);
      return false;
    } catch {
      setUsageError(true);
      return false;
    } finally {
      setUsageLoading(false);
    }
  }, []);

  const handleToggleUsageStats = async (val: boolean) => {
    if (!val) {
      const proceed = await showDialog({
        variant: 'warning',
        confirm: true,
        title: TRANSLATIONS[language].settings.cumulativeRecord,
        message: TRANSLATIONS[language].settings.disableStatsConfirm,
        confirmLabel: TRANSLATIONS[language].settings.disableAction,
      });
      if (!proceed) return;
    }
    await persist(async () => {
      const saved = await window.cyberNotesAPI.setSetting('usage_stats_enabled', val ? 'true' : 'false');
      if (saved === false) return false;
      if (!val) {
        const res = await window.cyberNotesAPI.purgeUsageStats();
        if (!res?.ok) {
          // Keep preference and stored history consistent when the purge fails.
          await window.cyberNotesAPI.setSetting('usage_stats_enabled', 'true').catch(() => {});
          setUsageError(true);
          return false;
        }
        setUsageStatsOn(false);
        setUsageStats(null);
        setUsageError(false);
        return true;
      }
      setUsageStatsOn(true);
      setUsageError(false);
      await handleLoadUsageStats();
      return true;
    }, { snapshotTracked: false });
  };

  const handleResetUsageStats = async () => {
    const proceed = await showDialog({
      variant: 'warning',
      confirm: true,
      title: TRANSLATIONS[language].settings.resetStatistics,
      message: TRANSLATIONS[language].settings.opensDaysStreaksAndAccumulatedTotalsWillBe,
      confirmLabel: TRANSLATIONS[language].settings.reset,
    });
    if (!proceed) return;
    await persist(async () => {
      const res = await window.cyberNotesAPI.purgeUsageStats();
      if (!res?.ok) {
        setUsageError(true);
        return false;
      }
      setUsageError(false);
      await handleLoadUsageStats();
      return true;
    }, { snapshotTracked: false });
  };

  // Auto-load cumulative totals when entering the Statistics tab.
  const usageAutoRef = useRef(false);
  useEffect(() => {
    if (tab === 'stats' && usageStatsOn && !usageStats && !usageLoading && !usageAutoRef.current) {
      usageAutoRef.current = true;
      void handleLoadUsageStats();
    }
  }, [tab, usageStatsOn, usageStats, usageLoading, handleLoadUsageStats]);

  const handleToggleStickySkipTaskbar = async (val: boolean) => {
    setStickySkipTaskbar(val);
    await persist(() => window.cyberNotesAPI.setSetting('sticky_skip_taskbar', val ? 'true' : 'false'));
  };

  const handleChangeStickyLockAction = async (val: 'hide' | 'shield') => {
    setStickyLockAction(val);
    await persist(() => window.cyberNotesAPI.setSetting('sticky_lock_action', val));
  };

  const handleChangeStickyDefaultColor = async (val: string) => {
    setStickyDefaultColor(val);
    await persist(() => window.cyberNotesAPI.setSetting('sticky_default_color', val));
  };

  const handleChangeStickyDefaultOpacity = async (val: number) => {
    setStickyDefaultOpacity(val);
    await persist(() => window.cyberNotesAPI.setSetting('sticky_default_opacity', String(val)));
  };

  const handleToggleStickyDefaultPinned = async (val: boolean) => {
    setStickyDefaultPinned(val);
    await persist(() => window.cyberNotesAPI.setSetting('sticky_default_pinned', val ? 'true' : 'false'));
  };

  const handleChangeStickyDefaultZoom = async (val: number) => {
    setStickyDefaultZoom(val);
    await persist(() => window.cyberNotesAPI.setSetting('sticky_default_zoom', String(val)));
  };

  const handleChangeStickyDefaultSize = async (val: string) => {
    setStickyDefaultSize(val);
    await persist(() => window.cyberNotesAPI.setSetting('sticky_default_size', val));
  };

  const handleRestoreDismissedConfirmations = async () => {
    const saved = await persist(async () => {
      const results = await Promise.all(DISMISSIBLE_CONFIRMATION_KEYS.map((key) => window.cyberNotesAPI.setSetting(key, 'false')));
      return results.every((result) => result !== false);
    }, { snapshotTracked: false });
    if (!saved) return;
    setDismissedConfirmationCount(0);
    setRestoreNoticesFeedback(true);
    if (restoreNoticesTimerRef.current) clearTimeout(restoreNoticesTimerRef.current);
    restoreNoticesTimerRef.current = setTimeout(() => {
      setRestoreNoticesFeedback(false);
      restoreNoticesTimerRef.current = null;
    }, 2200);
  };

  const handleToggleAutoBackup = async (val: boolean) => {
    setAutoBackupEnabled(val);
    await persist(() => window.cyberNotesAPI.setSetting('auto_backup_enabled', val ? 'true' : 'false'));
  };

  const handleAutoBackupHours = async (val: string) => {
    setAutoBackupHours(val);
    await persist(() => window.cyberNotesAPI.setSetting('auto_backup_hours', val));
  };

  const handleAutoBackupKeep = async (val: string) => {
    setAutoBackupKeep(val);
    await persist(() => window.cyberNotesAPI.setSetting('auto_backup_keep', val));
  };

  const handlePickBackupFolder = async () => {
    const picked = await window.cyberNotesAPI.pickBackupFolder();
    if (!picked) return;
    // El proceso principal valida la ruta (absoluta y creable); si la
    // rechaza, el ajuste queda como estaba. El estado local solo cambia
    // tras confirmar, por eso la píldora no depende del snapshot aquí.
    const ok = await persist(() => window.cyberNotesAPI.setSetting('backup_folder', picked), { snapshotTracked: false });
    if (ok) setBackupFolder(picked);
  };

  const handleResetBackupFolder = async () => {
    const ok = await persist(() => window.cyberNotesAPI.setSetting('backup_folder', ''), { snapshotTracked: false });
    if (ok) setBackupFolder('');
  };

  const handleSetToastAnchor = async (anchor: ToastAnchor) => {
    if (window.cyberNotesAPI?.setLockToastAnchor) {
      await persist(async () => {
        const result = await window.cyberNotesAPI.setLockToastAnchor(anchor);
        return result?.ok !== false;
      }, { snapshotTracked: false });
      return;
    }
    await persist(() => onLockToastChange?.({ anchor }), { snapshotTracked: false });
  };

  const handleBackupNow = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const res = await window.cyberNotesAPI.backupNow();
      if (res?.ok) {
        await showDialog({
          variant: 'success',
          title: TRANSLATIONS[language].settings.backupComplete,
          message: fill(TRANSLATIONS[language].settings.backupSavedAs, {
            file: res.file || TRANSLATIONS[language].settings.backupFallbackName,
          }),
        });
      } else {
        await showDialog({
          variant: 'warning',
          title: TRANSLATIONS[language].settings.backupFailed,
          message: TRANSLATIONS[language].settings.couldNotCreateTheBackupCheckTheLog,
        });
      }
    } finally {
      setBackupBusy(false);
    }
  };

  // -- Restaurar desde respaldo --
  const [restorePickerOpen, setRestorePickerOpen] = useState(false);
  const [restoreList, setRestoreList] = useState<Array<{ file: string; size: number; mtime: string }>>([]);
  const [restoreSelected, setRestoreSelected] = useState<string | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);

  const handleOpenRestorePicker = async () => {
    const list = (await window.cyberNotesAPI.listBackups?.()) ?? [];
    if (!list.length) {
      await showDialog({
        variant: 'info',
        title: TRANSLATIONS[language].settings.restoreFromBackup,
        message: TRANSLATIONS[language].settings.thereAreNoBackupsInTheBackupsFolder,
      });
      return;
    }
    setRestoreList(list);
    setRestoreSelected(null);
    setRestorePickerOpen(true);
  };

  const handleRestoreConfirm = async () => {
    if (!restoreSelected || restoreBusy) return;
    setRestoreBusy(true);
    try {
      const res = backupSecret
        ? await window.cyberNotesAPI.restoreBackup(restoreSelected, backupSecret)
        : await window.cyberNotesAPI.restoreBackup(restoreSelected);
      if (res?.ok) {
        // Respaldo .json unificado: recargar con los datos restaurados.
        // (Los formatos legados reinician la app antes de responder.)
        window.location.reload();
        return;
      }
      setRestorePickerOpen(false);
      await showDialog({
        variant: 'warning',
        title: TRANSLATIONS[language].settings.restoreFromBackup,
        message: fill(TRANSLATIONS[language].settings.theBackupCouldNotBeRestoredYourCurrent, { value1: res?.error ? ` (${res.error})` : '' }),
      });
    } finally {
      setRestoreBusy(false);
    }
  };

  useModalKeys({
    enabled: restorePickerOpen && !restoreBusy,
    onEsc: () => setRestorePickerOpen(false),
    onEnter: () => void handleRestoreConfirm(),
  });
  useDialogFocusTrap({ initialFocus: true });
  // El foco entra al modal al abrirse (no queda en el botón que lo abrió,
  // así Enter no vuelve a dispararlo) y salta al botón primario al elegir.
  const restoreConfirmRef = useRef<HTMLButtonElement | null>(null);
  const restoreDialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (restorePickerOpen) {
      if (restoreSelected) restoreConfirmRef.current?.focus();
      else restoreDialogRef.current?.focus();
    }
  }, [restorePickerOpen, restoreSelected]);

  // Diálogo personalizado (reemplaza alert/confirm nativos)
  const [dialog, setDialog] = useState<DialogOptions | null>(null);
  const dialogResolver = useRef<((accepted: boolean) => void) | null>(null);

  const showDialog = (options: DialogOptions) => new Promise<boolean>(resolve => {
    dialogResolver.current = resolve;
    setDialog(options);
  });

  const resolveDialog = (accepted: boolean) => {
    setDialog(null);
    dialogResolver.current?.(accepted);
    dialogResolver.current = null;
  };

  const inputMenu = useInputContextMenu(language);

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const offBackup = window.cyberNotesAPI.onBackupCompleted?.((info) => {
      setAutoBackupLast(info.at);
    });
    return () => { offBackup?.(); };
  }, []);

  useEffect(() => {
    window.cyberNotesAPI.encryptionStatus?.()?.then(setEncrypted);
    window.cyberNotesAPI.hasPassword().then(setHasPassword);
    window.cyberNotesAPI.hasRecoveryCode?.().then(setRecHas).catch(() => {});
    window.cyberNotesAPI.getSetting('password_hint').then(v => { if (v) setRecHint(v); }).catch(() => {});
    window.cyberNotesAPI.getSetting('auth_method').then(v => { if (v === 'pin' || v === 'password') { setAuthMethod(v); setStoredMethod(v); } }).catch(() => {});
    window.cyberNotesAPI.getVersions?.().then(v => {
      if (v?.app) setAppVersion(v.app);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const loadSettings = async () => {
      const val = await window.cyberNotesAPI.getSetting('close_to_tray');
      const ctt = val === 'true';
      setCloseToTray(ctt);      const minVal = await window.cyberNotesAPI.getSetting('minimize_to_tray');
      const mtt = minVal === 'true';
      setMinimizeToTray(mtt);
      const suiteVal = await window.cyberNotesAPI.getSetting('show_suite_promo');
      setShowSuitePromo(suiteVal !== 'false');
      const usageVal = await window.cyberNotesAPI.getSetting('usage_stats_enabled');
      setUsageStatsOn(usageVal !== 'false');
      const initialAutoUpdates = await window.cyberNotesAPI.getSetting('auto_check_updates');
      const isAutoStart = await window.cyberNotesAPI.getAutoStart();
      setAutoStart(isAutoStart);
      const hkVal = await window.cyberNotesAPI.getSetting('toggle_hotkey');
      const legacyHk = await window.cyberNotesAPI.getSetting('toggle_hotkey_enabled');
      let currentHk = 'Alt+Shift+N';
      if (hkVal !== null) {
        currentHk = hkVal === 'disabled' ? '' : hkVal;
      } else if (legacyHk === 'false') {
        currentHk = '';
      }
      setToggleHotkey(currentHk);

      const sStickyHk = await window.cyberNotesAPI.getSetting('sticky_toggle_hotkey');
      const sStickyLegacyHk = await window.cyberNotesAPI.getSetting('sticky_toggle_hotkey_enabled');
      let currentStickyHk = DEFAULT_STICKY_TOGGLE_HOTKEY;
      if (sStickyHk !== null) {
        currentStickyHk = sStickyHk === 'disabled' ? '' : sStickyHk;
      } else if (sStickyLegacyHk === 'false') {
        currentStickyHk = '';
      }
      setStickyToggleHotkey(currentStickyHk);

      const sStickyRestore = await window.cyberNotesAPI.getSetting('sticky_restore_on_startup');
      setStickyRestoreOnStartup(sStickyRestore !== 'false');
      const sStickySkip = await window.cyberNotesAPI.getSetting('sticky_skip_taskbar');
      setStickySkipTaskbar(sStickySkip !== 'false');
      const sStickyLock = await window.cyberNotesAPI.getSetting('sticky_lock_action');
      setStickyLockAction((sStickyLock as any) || 'hide');
      const sStickyColor = await window.cyberNotesAPI.getSetting('sticky_default_color');
      setStickyDefaultColor(sStickyColor || 'random');
      const sStickyOpacity = await window.cyberNotesAPI.getSetting('sticky_default_opacity');
      setStickyDefaultOpacity(sStickyOpacity ? Number(sStickyOpacity) : 1);
      const sStickyPinned = await window.cyberNotesAPI.getSetting('sticky_default_pinned');
      setStickyDefaultPinned(sStickyPinned !== 'false');
      const sStickyZoom = await window.cyberNotesAPI.getSetting('sticky_default_zoom');
      setStickyDefaultZoom(sStickyZoom ? Number(sStickyZoom) : 1);
      const sStickySize = await window.cyberNotesAPI.getSetting('sticky_default_size');
      setStickyDefaultSize(sStickySize || 'standard');
      const dismissedConfirmations = await window.cyberNotesAPI.getSettings([...DISMISSIBLE_CONFIRMATION_KEYS]);
      setDismissedConfirmationCount(
        DISMISSIBLE_CONFIRMATION_KEYS.filter((key) => dismissedConfirmations[key] === 'true').length
      );

      const backupSettings = await window.cyberNotesAPI.getSettings([
        'auto_backup_enabled', 'auto_backup_hours', 'auto_backup_keep', 'auto_backup_last', 'backup_folder',
      ]);
      setAutoBackupEnabled(backupSettings.auto_backup_enabled !== 'false');
      if (backupSettings.auto_backup_hours) setAutoBackupHours(backupSettings.auto_backup_hours);
      if (backupSettings.auto_backup_keep) setAutoBackupKeep(backupSettings.auto_backup_keep);
      setAutoBackupLast(backupSettings.auto_backup_last);
      setBackupFolder(backupSettings.backup_folder || '');

      initialSnapshotRef.current = JSON.stringify({
        language, displayName: displayName ?? null, currentTheme, accent, colorIntensity, bgImage, glassBlur, bgOpacity,
        autoLockMinutes, rememberLastNote, showLineCounter, showLineGutter, showWrapGuides,
        autosaveEnabled, autoUnlockCapsLock, autoUnlockCapsLockTimeout,
        capsLockSound, capsLockSoundEnabled, capsLockSoundScope, lockToast, tabsWidthMode, tabsMarqueeEnabled, editorFont, showMinimap, showWordCounter, showKeyboardIndicators, showFloatingToolbar, showImageToolbar, showTableToolbar,
        closeToTray: ctt, minimizeToTray: mtt, autoStart: isAutoStart, toggleHotkey: currentHk,
        stickyRestoreOnStartup: sStickyRestore !== 'false',
        stickySkipTaskbar: sStickySkip !== 'false',
        stickyLockAction: (sStickyLock as any) || 'hide',
        stickyDefaultColor: sStickyColor || 'random',
        stickyDefaultOpacity: sStickyOpacity ? Number(sStickyOpacity) : 1,
        stickyDefaultPinned: sStickyPinned !== 'false',
        stickyDefaultZoom: sStickyZoom ? Number(sStickyZoom) : 1,
        stickyDefaultSize: sStickySize || 'standard',
        stickyToggleHotkey: currentStickyHk,
        showSuitePromo: suiteVal !== 'false',
        updateNotifications: initialAutoUpdates !== 'false',
        usageStatsOn: usageVal !== 'false',
        autoBackupEnabled: backupSettings.auto_backup_enabled !== 'false',
        autoBackupHours: backupSettings.auto_backup_hours || '24',
        autoBackupKeep: backupSettings.auto_backup_keep || String(DEFAULT_AUTO_BACKUP_KEEP),
        backupFolder: backupSettings.backup_folder || '',
        dismissedConfirmationCount: DISMISSIBLE_CONFIRMATION_KEYS
          .filter((key) => dismissedConfirmations[key] === 'true').length,
      });
      setLoaded(true);
    };
    loadSettings();
    // Mount-only load of the persisted settings and the initial snapshot;
    // depending on the values it reads would reload them on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentSnapshot = JSON.stringify({
    language, displayName: displayName ?? null, currentTheme, accent, colorIntensity, bgImage, glassBlur, bgOpacity,
    autoLockMinutes, rememberLastNote, showLineCounter, showLineGutter, showWrapGuides,
    autosaveEnabled, autoUnlockCapsLock, autoUnlockCapsLockTimeout,
    capsLockSound, capsLockSoundEnabled, capsLockSoundScope, lockToast, tabsWidthMode, tabsMarqueeEnabled, editorFont, showMinimap, showWordCounter, showKeyboardIndicators, showFloatingToolbar, showImageToolbar, showTableToolbar,
    closeToTray, minimizeToTray, autoStart, toggleHotkey,
    stickyRestoreOnStartup, stickySkipTaskbar, stickyLockAction,
    stickyDefaultColor, stickyDefaultOpacity, stickyDefaultPinned, stickyDefaultZoom,
    stickyDefaultSize,
    stickyToggleHotkey,
    showSuitePromo,
    updateNotifications,
    usageStatsOn,
    autoBackupEnabled,
    autoBackupHours,
    autoBackupKeep,
    backupFolder,
    dismissedConfirmationCount,
  });
  // Layout effect: the ref must hold the snapshot of the latest committed
  // render before a pending write resolves and checks whether it is dirty.
  useLayoutEffect(() => {
    if (!loaded || !initialSnapshotRef.current) return;
    snapshotRef.current = currentSnapshot;
    // The pill only reports a real difference from the loaded settings and
    // goes away when every change is reverted.
    if (currentSnapshot === initialSnapshotRef.current) {
      setHasSavedChanges(false);
    }
  }, [loaded, currentSnapshot]);

  // A prior key listener can trigger a render in the same event. Keep this
  // listener installed while still calling the latest parent close callback.
  const closeFromKey = useEffectEvent(onClose);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (welcomeOpen || dialog || restorePickerOpen || showRecDialog) return;
      if (mainHotkey.capturing || floatingHotkey.capturing) return;

      // Only Escape closes the panel. Enter belongs to the focused control:
      // buttons activate natively and fields keep their own handlers.
      if (e.key === 'Escape') {
        closeFromKey();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mainHotkey.capturing, floatingHotkey.capturing, dialog, restorePickerOpen, showRecDialog, welcomeOpen]);

  const navItems: { id: Tab; label: string; icon: ReactNode; separator?: boolean }[] = [
    { id: 'general', label: TRANSLATIONS[language].settings.tabs.general, icon: <SlidersHorizontal size={13} /> },
    { id: 'appearance', label: TRANSLATIONS[language].settings.appearance, icon: <Palette size={13} /> },
    { id: 'floating', label: TRANSLATIONS[language].settings.floatingNotes, icon: <StickyNote size={13} /> },
    { id: 'lockKeys', label: TRANSLATIONS[language].settings.tabs.lockKeys, icon: <Keyboard size={13} /> },
    { id: 'security', label: TRANSLATIONS[language].settings.tabs.security, icon: <Shield size={13} /> },
    { id: 'maintenance', label: TRANSLATIONS[language].maintenance.title, icon: <Database size={13} /> },
    { id: 'stats', label: TRANSLATIONS[language].settings.statistics, icon: <BarChart3 size={13} />, separator: true },
  ];

  const getTabLabel = (tabId: Tab) => navItems.find((item) => item.id === tabId)?.label ?? '';

  const getTabTitle = (tabId: Tab) => {
    if (tabId !== 'stats') return getTabLabel(tabId);
    const name = formatDisplayName(displayName);
    const strings = TRANSLATIONS[language].settings;
    return name ? fill(strings.statsTitleForUser, { name }) : strings.statsTitleAnonymous;
  };

  const tabDescriptions: Record<Tab, string> = {
    general: TRANSLATIONS[language].settings.tabGeneralDescription,
    appearance: TRANSLATIONS[language].settings.tabAppearanceDescription,
    floating: TRANSLATIONS[language].settings.tabFloatingDescription,
    lockKeys: TRANSLATIONS[language].settings.tabLockKeysDescription,
    security: TRANSLATIONS[language].settings.tabSecurityDescription,
    maintenance: TRANSLATIONS[language].settings.tabMaintenanceDescription,
    stats: TRANSLATIONS[language].settings.tabStatsDescription,
  };

  const handleToggleTray = async (val: boolean) => {
    setCloseToTray(val);
    await persist(() => window.cyberNotesAPI.setSetting('close_to_tray', val.toString()));
  };

  const handleToggleMinimizeToTray = async (val: boolean) => {
    setMinimizeToTray(val);
    await persist(() => window.cyberNotesAPI.setSetting('minimize_to_tray', val.toString()));
  };

  const handleToggleAutoStart = async (val: boolean) => {
    setAutoStart(val);
    await persist(() => window.cyberNotesAPI.setAutoStart(val));
  };

  const handleSetPassword = async () => {
    setPwdMessage('');
    setPwdError(false);

    if (encrypted && !validMaster(newPwd)) {
      setPwdMessage(TRANSLATIONS[language].security.masterLength);
      setPwdError(true);
      return;
    }
    const isPin = authMethod === 'pin';
    if (isPin) {
      if (!/^\d{4,8}$/.test(newPwd.trim())) {
        setPwdMessage(TRANSLATIONS[language].lockScreen.pINMustBe4To8Digits);
        setPwdError(true);
        return;
      }
    } else if (newPwd.length < 4) {
      setPwdMessage(TRANSLATIONS[language].lockScreen.recoveryWeakPassword);
      setPwdError(true);
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdMessage(TRANSLATIONS[language].lockScreen.recoveryMismatch);
      setPwdError(true);
      return;
    }

    setPwdLoading(true);
    try {
      // Verificar contraseña actual si existe
      const hasPassword = await window.cyberNotesAPI.hasPassword();
      if (hasPassword) {
        if (!currentPwd) {
          setPwdMessage(TRANSLATIONS[language].settings.enterYourCurrentPassword);
          setPwdError(true);
          return;
        }
        const ok = await window.cyberNotesAPI.verifyPassword(currentPwd);
        if (!ok) {
          setPwdMessage(TRANSLATIONS[language].settings.incorrectCurrentPassword);
          setPwdError(true);
          return;
        }
      }

      // Mismo método y mismo secreto: no hay nada que cambiar (y no se
      // genera otro código). Cambiar de método con el mismo secreto sí procede.
      const candidate = authMethod === 'pin' ? newPwd.trim() : newPwd;
      if (storedMethod === authMethod && hasPassword && await window.cyberNotesAPI.verifyPassword(candidate)) {
        setPwdMessage(authMethod === 'pin'
          ? (TRANSLATIONS[language].settings.alreadyUsingThisPIN)
          : (TRANSLATIONS[language].settings.alreadyUsingThisPassword));
        setPwdError(false);
        setCurrentPwd('');
        setNewPwd('');
        setConfirmPwd('');
        setPwdLoading(false);
        return;
      }

      // El proceso principal revalida `currentPwd` por su cuenta: aquí solo se
      // le pasa para que no dependa de la comprobación de esta pantalla.
      const saved = await persist(
        () => window.cyberNotesAPI.setPassword(newPwd, authMethod, hasPassword ? currentPwd : undefined),
        { snapshotTracked: false },
      );
      if (saved !== true) {
        setPwdMessage(saved === false
          ? TRANSLATIONS[language].settings.couldNotSaveCheckTheFormat
          : TRANSLATIONS[language].settings.errorSavingPassword);
        setPwdError(true);
        return;
      }
      setStoredMethod(authMethod);
      setHasPassword(true);
      setPwdMessage(TRANSLATIONS[language].settings.passwordSavedSuccessfully);
      setPwdError(false);
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
      // Sin código de recuperación: mostrarlo en grande de una vez, como CyberPaste.
      const hasCode = await window.cyberNotesAPI.hasRecoveryCode?.().catch(() => false);
      setRecHas(!!hasCode);
      if (!hasCode) {
        try {
          const code = await window.cyberNotesAPI.generateRecoveryCode();
          recoverySecret.current = newPwd;
          setRecCode(code);
          setRecAck(false);
          setRecDialogMode('first');
          setShowRecDialog(true);
        } catch {
          /* el centro de recuperación de la tarjeta queda disponible */
        }
      }
    } catch {
      setPwdMessage(TRANSLATIONS[language].settings.errorSavingPassword);
      setPwdError(true);
    } finally {
      setPwdLoading(false);
    }
  };

  const handleRemovePassword = async () => {
    const proceed = await showDialog({
      variant: 'warning',
      confirm: true,
      title: TRANSLATIONS[language].settings.removePassword,
      message: TRANSLATIONS[language].settings.removeLockPasswordTheAppWillNoLonger,
      confirmLabel: TRANSLATIONS[language].settings.remove,
    });
    if (!proceed) return;
    const ok = await window.cyberNotesAPI.verifyPassword(currentPwd);
    if (!ok) {
      setPwdMessage(TRANSLATIONS[language].settings.incorrectCurrentPassword);
      setPwdError(true);
      return;
    }
    const removed = await persist(
      () => window.cyberNotesAPI.removePassword(currentPwd),
      { snapshotTracked: false },
    );
    if (removed !== true) {
      setPwdMessage(TRANSLATIONS[language].settings.incorrectCurrentPassword);
      setPwdError(true);
      return;
    }
    setHasPassword(false);
    setStoredMethod(null);
    setRecHas(false);
    setRecCode(null);
    setRecAck(false);
    setRecHint('');
    setPwdMessage(TRANSLATIONS[language].settings.passwordRemoved);
    setPwdError(false);
    setCurrentPwd('');
  };

  function validMaster(secret: string) {
    return secret.trim().length >= 12 && new TextEncoder().encode(secret).length <= 72;
  }

  const toggleEncryption = async () => {
    const t = TRANSLATIONS[language];
    setPwdError(true);
    if (!validMaster(currentPwd)) { setPwdMessage(t.security.masterLength); return; }
    setPwdLoading(true);
    try {
      if (!(await window.cyberNotesAPI.verifyPassword(currentPwd))) {
        setPwdMessage(t.settings.incorrectCurrentPassword);
        return;
      }
      setPwdMessage('');
      if (!encrypted) {
        setRecMessage('');
        setRecCode(await window.cyberNotesAPI.generateRecoveryCode());
        setRecDialogMode('encrypt');
        setRecAck(false);
        setShowRecDialog(true);
      } else if (await showDialog({ variant:'warning', confirm:true, title:t.security.disableEncryption, message:t.security.disableWarning })) {
        if (!await window.cyberNotesAPI.convertEncryption(false, currentPwd)) throw Error('Conversion failed');
        setEncrypted(false);
        setRecHas(false);
        setCurrentPwd('');
        setPwdError(false);
        setPwdMessage(t.security.disabled);
      }
    } catch { setPwdMessage(t.security.conversionFailed); }
    finally { setPwdLoading(false); }
  };

  const handleGenerateRecoveryCode = async () => {
    setRecMessage('');
    setRecError(false);
    // El código abre la app entera: si hay contraseña, exigirla primero.
    if (hasPassword) {
      if (!currentPwd) {
        setRecMessage(TRANSLATIONS[language].settings.enterYourCurrentPasswordFirst);
        setRecError(true);
        return;
      }
      const ok = await window.cyberNotesAPI.verifyPassword(currentPwd);
      if (!ok) {
        setRecMessage(TRANSLATIONS[language].settings.incorrectCurrentPassword);
        setRecError(true);
        return;
      }
    }
    setRecLoading(true);
    try {
      const code = await window.cyberNotesAPI.generateRecoveryCode();
      recoverySecret.current = currentPwd;
      setRecCode(code);
      setRecAck(false);
      setRecDialogMode(recHas ? 'regen' : 'first');
      setShowRecDialog(true);
    } catch {
      setRecMessage(TRANSLATIONS[language].settings.couldNotGenerateTheCode);
      setRecError(true);
    } finally {
      setRecLoading(false);
    }
  };

  const handleSaveRecoveryCode = async (): Promise<boolean> => {
    if (!recCode || !recAck) return false;
    setRecLoading(true);
    try {
      const enabling = recDialogMode === 'encrypt';
      const ok = enabling
        ? await window.cyberNotesAPI.convertEncryption(true, currentPwd, recCode)
        : await persist(() => window.cyberNotesAPI.setRecoveryCode(recCode, recoverySecret.current), { snapshotTracked: false });
      if (enabling && ok) {
        setEncrypted(true);
        setCurrentPwd('');
        setPwdError(false);
        setPwdMessage(TRANSLATIONS[language].security.enabled);
      }
      if (ok !== true) throw new Error('save failed');
      setRecHas(true);
      recoverySecret.current = '';
      setRecCode(null);
      setRecAck(false);
      setRecMessage(TRANSLATIONS[language].settings.recoveryCodeSaved);
      setRecError(false);
      return true;
    } catch {
      setRecMessage(recDialogMode === 'encrypt' ? TRANSLATIONS[language].security.conversionFailed : TRANSLATIONS[language].settings.errorSavingTheCode);
      setRecError(true);
      return false;
    } finally {
      setRecLoading(false);
    }
  };

  const handleCopyRecoveryCode = async () => {
    if (!recCode) return;
    try {
      await navigator.clipboard.writeText(recCode);
      setRecMessage(TRANSLATIONS[language].settings.codeCopied);
      setRecError(false);
    } catch {
      /* portapapeles no disponible: el código sigue visible para copiarlo a mano */
    }
  };

  const closeRecoveryDialog = () => {
    if (recDialogMode === 'first' || recLoading) return;
    recoverySecret.current = '';
    setRecCode(null); setRecAck(false); setShowRecDialog(false);
  };
  const confirmRecoveryDialog = async () => {
    if (recLoading || !recAck) return;
    if (await handleSaveRecoveryCode()) setShowRecDialog(false);
  };
  useModalKeys({
    enabled: showRecDialog && !recLoading,
    onEsc: closeRecoveryDialog,
    onEnter: () => void confirmRecoveryDialog(),
  });
  const recoveryDialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (showRecDialog) recoveryDialogRef.current?.focus(); }, [showRecDialog]);

  const handleSaveHint = async () => {
    setRecLoading(true);
    try {
      const saved = await persist(
        () => window.cyberNotesAPI.setSetting('password_hint', recHint.trim()),
        { snapshotTracked: false },
      );
      if (saved === false) {
        setRecMessage(TRANSLATIONS[language].settings.errorSavingTheHint);
        setRecError(true);
        return;
      }
      setRecMessage(TRANSLATIONS[language].settings.hintSaved);
      setRecError(false);
    } catch {
      setRecMessage(TRANSLATIONS[language].settings.errorSavingTheHint);
      setRecError(true);
    } finally {
      setRecLoading(false);
    }
  };

  return (
    <>
    <div className="panel-overlay" inert={welcomeOpen} onClick={onClose}>
      <div
        className="panel settings-panel"
        onClick={e => e.stopPropagation()}
        onKeyDown={event => {
          if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
            event.preventDefault();
            event.stopPropagation();
            searchInputRef.current?.focus();
          }
        }}
        role="dialog"
        aria-modal="true"
        aria-label={TRANSLATIONS[language].settings.settings}
      >
        <div className="settings-header">
          <div className="settings-header-title">
            <Settings size={15} />
            <span>{TRANSLATIONS[language].settings.settings}</span>
          </div>
          <Tooltip label={TRANSLATIONS[language].lockScreen.close} placement="bottom">
          <button
            type="button"
            className="settings-header-close"
            onClick={onClose}
            aria-label={TRANSLATIONS[language].lockScreen.close}
          >
            <X size={15} />
          </button>
          </Tooltip>
        </div>
        <div className="settings-layout">
          <aside className="settings-nav">
            <div className="search-field settings-search">
              <Search size={13} className="search-icon" aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="search"
                placeholder={TRANSLATIONS[language].settings.searchSettings}
                aria-label={TRANSLATIONS[language].settings.searchAllSettings}
                onChange={event => {
                  applySearchQuery(event.target.value);
                }}
                onContextMenu={inputMenu.onContextMenu}
                onKeyDown={event => {
                  if (event.key === 'Escape' && event.currentTarget.value) {
                    event.preventDefault();
                    event.stopPropagation();
                    event.currentTarget.value = '';
                    clearSearchQuery();
                  }
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="settings-header-close"
                  onMouseDown={event => event.preventDefault()}
                  aria-label={TRANSLATIONS[language].noteList.clearSearch}
                  onClick={() => {
                    if (searchInputRef.current) searchInputRef.current.value = '';
                    clearSearchQuery();
                    searchInputRef.current?.focus();
                  }}
                ><X size={12} /></button>
              )}
              <span className="search-underline" aria-hidden="true" />
            </div>
            <div className="settings-nav-items">
              {navItems.map(item => (
                <Fragment key={item.id}>
                  {item.separator && (
                    <div className="settings-nav-separator" style={{ height: 1, background: 'var(--border)', margin: '6px 10px', opacity: 0.7 }} />
                  )}
                  <button
                    type="button"
                    className={`settings-nav-btn${!searching && tab === item.id ? ' active' : ''}`}
                    aria-current={!searching && tab === item.id ? 'page' : undefined}
                    onClick={() => {
                      if (searchInputRef.current) searchInputRef.current.value = '';
                      clearSearchQuery();
                      setTab(item.id);
                    }}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                </Fragment>
              ))}
            </div>
            <div className="settings-nav-footer">
              {savePulse > 0 && (
                <span key={savePulse} className="config-save-separator-pulse" aria-hidden="true" />
              )}
              <div className="config-autosave-pill" role="status" aria-live="polite">
                {hasSavedChanges && (
                  <>
                    <span className="config-autosave-dot" aria-hidden="true" />
                    <span>{TRANSLATIONS[language].editor.saved}</span>
                  </>
                )}
              </div>
              <button type="button" className="settings-nav-close" onClick={onClose}>
                <span>{TRANSLATIONS[language].lockScreen.close}</span>
                <EscHint />
              </button>
            </div>
          </aside>

          <div className="settings-content" ref={settingsContentRef}>
          {!searching && (
            <div className="settings-tab-intro">
              <h2 className="settings-tab-title">{getTabTitle(tab)}</h2>
              <p className="settings-tab-description">{tabDescriptions[tab]}</p>
            </div>
          )}
          <SettingsSearch
            query={searchQuery}
            emptyMessage={TRANSLATIONS[language].settings.noMatchingSettingsFound}
            formatResultsCount={count => fill(TRANSLATIONS[language].settings.searchResultsSummary, { count: String(count) })}
          >

          {/* ── GENERAL ── */}
          {(searching || tab === 'general') && (
            <SettingsSearchGroup id="general" label={getTabLabel('general')}>
              <SettingsGeneralTab
                onOpenWelcome={() => setWelcomeOpen(true)}
                language={language}
                displayName={displayName}
                onDisplayNameChange={track(onDisplayNameChange)}
                onLanguageChange={track(onLanguageChange)}
                inputMenu={inputMenu}
                closeToTray={closeToTray}
                handleToggleTray={handleToggleTray}
                minimizeToTray={minimizeToTray}
                handleToggleMinimizeToTray={handleToggleMinimizeToTray}
                showSuitePromo={showSuitePromo}
                handleToggleSuitePromo={handleToggleSuitePromo}
                onOpenTrayPin={onOpenTrayPin}
                autoStart={autoStart}
                handleToggleAutoStart={handleToggleAutoStart}
                updateNotifications={updateNotifications}
                changeUpdateNotifications={handleChangeUpdateNotifications}
                dismissedConfirmationCount={dismissedConfirmationCount}
                handleRestoreDismissedConfirmations={handleRestoreDismissedConfirmations}
                restoreNoticesFeedback={restoreNoticesFeedback}
                mainHotkey={mainHotkey}
                toggleHotkey={toggleHotkey}
                rememberLastNote={rememberLastNote}
                onRememberLastNoteChange={track(onRememberLastNoteChange)}
                autosaveEnabled={autosaveEnabled}
                onAutosaveEnabledChange={track(onAutosaveEnabledChange)}
                onOpenShortcuts={onOpenShortcuts ? () => onOpenShortcuts(tab) : undefined}
              />
            </SettingsSearchGroup>
          )}

          {/* ── APPEARANCE ── */}
          {(searching || tab === 'appearance') && (
            <SettingsSearchGroup id="appearance" label={getTabLabel('appearance')}>
              <SettingsAppearanceTab
                language={language}
                currentTheme={currentTheme}
                onThemeChange={track(onThemeChange)}
                colorIntensity={colorIntensity}
                onIntensityChange={track(onIntensityChange)}
                accent={accent}
                onAccentChange={track(onAccentChange)}
                bgImage={bgImage}
                onBgImageChange={track(onBgImageChange)}
                glassBlur={glassBlur}
                onBlurChange={track(onBlurChange)}
                bgOpacity={bgOpacity}
                onOpacityChange={track(onOpacityChange)}
                tabsWidthMode={tabsWidthMode}
                onTabsWidthModeChange={track(onTabsWidthModeChange)}
                tabsMarqueeEnabled={tabsMarqueeEnabled}
                onTabsMarqueeEnabledChange={track(onTabsMarqueeEnabledChange)}
                showLineCounter={showLineCounter}
                onShowLineCounterChange={track(onShowLineCounterChange)}
                showLineGutter={showLineGutter}
                onShowLineGutterChange={track(onShowLineGutterChange)}
                showWrapGuides={showWrapGuides}
                onShowWrapGuidesChange={track(onShowWrapGuidesChange)}
                showMinimap={showMinimap}
                onShowMinimapChange={track(onShowMinimapChange)}
                showWordCounter={showWordCounter}
                onShowWordCounterChange={track(onShowWordCounterChange)}
                showKeyboardIndicators={showKeyboardIndicators}
                onShowKeyboardIndicatorsChange={track(onShowKeyboardIndicatorsChange)}
                showFloatingToolbar={showFloatingToolbar}
                onShowFloatingToolbarChange={track(onShowFloatingToolbarChange)}
                showImageToolbar={showImageToolbar}
                onShowImageToolbarChange={track(onShowImageToolbarChange)}
                showTableToolbar={showTableToolbar}
                onShowTableToolbarChange={track(onShowTableToolbarChange)}
                hiddenToolbarIds={hiddenToolbarIds}
                onHiddenToolbarIdsChange={track(onHiddenToolbarIdsChange)}
                editorFont={editorFont}
                onEditorFontChange={track(onEditorFontChange)}
                appearancePeek={appearancePeek}
              />
            </SettingsSearchGroup>
          )}

          {/* ── NOTAS FLOTANTES / FLOATING NOTES ── */}
          {(searching || tab === 'floating') && (
            <SettingsSearchGroup id="floating" label={getTabLabel('floating')}>
              <SettingsFloatingTab
                language={language}
                stickyRestoreOnStartup={stickyRestoreOnStartup}
                handleToggleStickyRestore={handleToggleStickyRestore}
                stickySkipTaskbar={stickySkipTaskbar}
                handleToggleStickySkipTaskbar={handleToggleStickySkipTaskbar}
                stickyLockAction={stickyLockAction}
                handleChangeStickyLockAction={handleChangeStickyLockAction}
                floatingHotkey={floatingHotkey}
                stickyToggleHotkey={stickyToggleHotkey}
                stickyDefaultColor={stickyDefaultColor}
                handleChangeStickyDefaultColor={handleChangeStickyDefaultColor}
                stickyDefaultOpacity={stickyDefaultOpacity}
                handleChangeStickyDefaultOpacity={handleChangeStickyDefaultOpacity}
                stickyDefaultPinned={stickyDefaultPinned}
                handleToggleStickyDefaultPinned={handleToggleStickyDefaultPinned}
                stickyDefaultZoom={stickyDefaultZoom}
                handleChangeStickyDefaultZoom={handleChangeStickyDefaultZoom}
                stickyDefaultSize={stickyDefaultSize}
                handleChangeStickyDefaultSize={handleChangeStickyDefaultSize}
              />
            </SettingsSearchGroup>
          )}

          {/* ── TECLAS DE BLOQUEO / LOCK KEYS ── */}
          {(searching || tab === 'lockKeys') && (
            <SettingsSearchGroup id="lockKeys" label={getTabLabel('lockKeys')}>
              <SettingsLockKeysTab
                language={language}
                highlightedSetting={highlightedSetting}
                autoUnlockCapsLock={autoUnlockCapsLock}
                onAutoUnlockCapsLockChange={track(onAutoUnlockCapsLockChange)}
                autoUnlockCapsLockTimeout={autoUnlockCapsLockTimeout}
                onAutoUnlockCapsLockTimeoutChange={track(onAutoUnlockCapsLockTimeoutChange)}
                lockToast={lockToast}
                onLockToastChange={track(onLockToastChange)}
                anchorTargetLabel={anchorTargetLabel}
                refreshAnchorTarget={refreshAnchorTarget}
                onSetToastAnchor={handleSetToastAnchor}
                effectiveToastAnchor={effectiveToastAnchor}
                capsLockSoundEnabled={capsLockSoundEnabled}
                onCapsLockSoundEnabledChange={track(onCapsLockSoundEnabledChange)}
                capsLockSound={capsLockSound}
                onCapsLockSoundChange={track(onCapsLockSoundChange)}
                capsLockSoundScope={capsLockSoundScope}
                onCapsLockSoundScopeChange={track(onCapsLockSoundScopeChange)}
              />
            </SettingsSearchGroup>
          )}

          {/* ── SECURITY ── */}
          {(searching || tab === 'security') && (
            <SettingsSearchGroup id="security" label={getTabLabel('security')}>
              <SettingsSecurityTab
                encrypted={encrypted}
                toggleEncryption={toggleEncryption}
                language={language}
                onClose={onClose}
                onLock={onLock}
                inputMenu={inputMenu}
                hasPassword={hasPassword}
                authMethod={authMethod}
                setAuthMethod={setAuthMethod}
                showPwd={showPwd}
                setShowPwd={setShowPwd}
                currentPwd={currentPwd}
                setCurrentPwd={setCurrentPwd}
                storedMethod={storedMethod}
                newPwd={newPwd}
                setNewPwd={setNewPwd}
                confirmPwd={confirmPwd}
                setConfirmPwd={setConfirmPwd}
                pwdMessage={pwdMessage}
                pwdError={pwdError}
                pwdLoading={pwdLoading}
                handleSetPassword={handleSetPassword}
                handleRemovePassword={handleRemovePassword}
                recHas={recHas}
                recHint={recHint}
                setRecHint={setRecHint}
                recMessage={recMessage}
                recError={recError}
                recLoading={recLoading}
                handleGenerateRecoveryCode={handleGenerateRecoveryCode}
                handleSaveHint={handleSaveHint}
                autoLockMinutes={autoLockMinutes}
                onAutoLockChange={track(onAutoLockChange)}
              />
            </SettingsSearchGroup>
          )}

          {/* ── ESTADÍSTICAS / STATISTICS ── */}
          {(searching || tab === 'stats') && (
            <SettingsSearchGroup id="stats" label={getTabLabel('stats')}>
              <SettingsStatsTab
                language={language}
                usageStatsOn={usageStatsOn}
                handleToggleUsageStats={handleToggleUsageStats}
                usageStats={usageStats}
                usageLoading={usageLoading}
                usageError={usageError}
                handleLoadUsageStats={handleLoadUsageStats}
                handleResetUsageStats={handleResetUsageStats}
              />
            </SettingsSearchGroup>
          )}

          {/* ── RESPALDO Y DATOS / BACKUP & DATA ── */}
          {(searching || tab === 'maintenance') && (
            <SettingsSearchGroup id="maintenance" label={getTabLabel('maintenance')}>
              <SettingsMaintenanceTab
                encrypted={encrypted}
                inputMenu={inputMenu}
                backupSecret={backupSecret}
                setBackupSecret={setBackupSecret}
                language={language}
                showDialog={showDialog}
                autoBackupEnabled={autoBackupEnabled}
                handleToggleAutoBackup={handleToggleAutoBackup}
                autoBackupHours={autoBackupHours}
                handleAutoBackupHours={handleAutoBackupHours}
                autoBackupKeep={autoBackupKeep}
                handleAutoBackupKeep={handleAutoBackupKeep}
                autoBackupLast={autoBackupLast}
                backupBusy={backupBusy}
                handleBackupNow={handleBackupNow}
                restoreBusy={restoreBusy}
                handleOpenRestorePicker={handleOpenRestorePicker}
                backupFolder={backupFolder}
                handlePickBackupFolder={handlePickBackupFolder}
                handleResetBackupFolder={handleResetBackupFolder}
              />
            </SettingsSearchGroup>
          )}
          </SettingsSearch>
          </div>
        </div>
        <Tooltip label={TRANSLATIONS[language].about.title} placement="top">
          <button
            type="button"
            className="config-brand-footer"
            onClick={() => {
              onClose();
              onOpenAbout?.();
            }}
            aria-label={TRANSLATIONS[language].about.title}
          >
            <div className="config-brand-line">
              <BrandIcon size={16} className="config-brand-icon" />
              <span>
                <span className="branding-prefix" style={{ fontWeight: 550, opacity: 0.8 }}>Cyber</span>
                <span className="branding-suffix" style={{ fontWeight: 600, color: 'var(--brand-wordmark-suffix)' }}>Notes</span>
                {appVersion && <> <span className="config-brand-version">v{appVersion}</span></>}
              </span>
            </div>
            <span className="config-brand-copyright">© 2026 CyberGems</span>
          </button>
        </Tooltip>
      </div>
    </div>

      <DialogHost language={language} options={dialog} onResolve={resolveDialog} />
      {showRecDialog && recCode && createPortal(
        <div className="settings-secondary-overlay" role="dialog" aria-modal="true"
          aria-label={TRANSLATIONS[language].lockScreen.recoveryCodePlaceholder}
          onClick={event => { event.stopPropagation(); closeRecoveryDialog(); }}>
          <div className="settings-secondary-card" ref={recoveryDialogRef} tabIndex={-1}
            onClick={event => event.stopPropagation()}>
            <div className="settings-secondary-heading">
              <span className="settings-secondary-icon"><KeyRound size={17} /></span>
              <h3>{TRANSLATIONS[language].settings.saveYourRecoveryCode}</h3>
            </div>
            <div className="settings-secondary-body">
              <p>{recDialogMode === 'encrypt' ? TRANSLATIONS[language].security.enableWarning : recDialogMode === 'regen'
                ? (TRANSLATIONS[language].settings.thisCodeWillReplaceThePreviousOneOn)
                : (TRANSLATIONS[language].settings.itIsTheOnlyWayBackInIf)}</p>
              <div className="settings-recovery-code" style={{ overflowWrap: 'anywhere', whiteSpace: 'normal' }}>{recCode}</div>
              <button type="button" className="btn btn-ghost settings-recovery-copy" onClick={handleCopyRecoveryCode}>
                <Copy size={14} />{TRANSLATIONS[language].editor.stickyCopy}
              </button>
              {recMessage && <p role="status" style={{ color: recError ? 'var(--danger)' : 'var(--success)' }}>{recMessage}</p>}
              <label className="settings-recovery-ack">
                <input type="checkbox" checked={recAck} onChange={event => setRecAck(event.target.checked)} />
                <span>{TRANSLATIONS[language].settings.iStoredItSomewhereSafeAwayFromThis}</span>
              </label>
            </div>
            <div className="modal-actions">
              {recDialogMode !== 'first' && <button type="button" className="modal-action-btn is-cancel" disabled={recLoading} onClick={closeRecoveryDialog}>
                {TRANSLATIONS[language].general.cancel}<KeyHint>Esc</KeyHint>
              </button>}
              <button type="button" className="modal-action-btn is-save" disabled={!recAck || recLoading} onClick={() => void confirmRecoveryDialog()}>
                {TRANSLATIONS[language].dialog.continue}<EnterGlyph />
              </button>
            </div>
          </div>
        </div>, document.body,
      )}
      {restorePickerOpen && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={TRANSLATIONS[language].settings.restoreFromBackup}
          onClick={e => {
            e.stopPropagation();
            if (!restoreBusy) setRestorePickerOpen(false);
          }}
          className="settings-secondary-overlay"
        >
          <div
            onClick={e => e.stopPropagation()}
            tabIndex={-1}
            ref={restoreDialogRef}
            className="settings-secondary-card"
          >
            <div className="settings-secondary-heading">
              <span className="settings-secondary-icon"><History size={17} /></span>
              <h3>{TRANSLATIONS[language].settings.restoreFromBackup}</h3>
            </div>
            <div className="settings-secondary-body">
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {TRANSLATIONS[language].settings.yourCurrentDataWillBeReplacedWithThe}
            </p>
            <div className="settings-restore-list">
              {restoreList.map(entry => {
                const selected = restoreSelected === entry.file;
                const legacy = isBackupFile(entry.file);
                return (
                  <button
                    key={entry.file}
                    type="button"
                    aria-pressed={selected}
                    className="settings-restore-entry"
                    onClick={() => setRestoreSelected(entry.file)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10, width: '100%',
                      textAlign: 'left', padding: '9px 12px', cursor: 'pointer',
                      borderRadius: 'var(--radius-md)',
                      background: selected
                        ? 'color-mix(in srgb, var(--accent) 14%, var(--bg-surface))'
                        : 'var(--bg-surface)',
                      border: `1px solid ${selected ? 'var(--accent)' : 'var(--border)'}`,
                    }}
                  >
                    <span style={{
                      width: 10, height: 10, borderRadius: '50%', flexShrink: 0,
                      border: '2px solid var(--accent)',
                      background: selected ? 'var(--accent)' : 'transparent',
                    }} />
                    <span style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 0 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                        {formatBackupDate(entry.mtime, language)}
                        {legacy && (
                          <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>
                            {' · '}{TRANSLATIONS[language].settings.databaseOnly}
                          </span>
                        )}
                      </span>
                      <span className="settings-note" style={{ overflowWrap: 'anywhere', lineHeight: 1.5 }}>
                        {entry.file} · {formatBackupSize(entry.size)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="modal-action-btn is-cancel"
                disabled={restoreBusy}
                onClick={() => setRestorePickerOpen(false)}
              >
                {TRANSLATIONS[language].general.cancel}
                <KeyHint>Esc</KeyHint>
              </button>
              <button
                type="button"
                className="modal-action-btn is-save"
                disabled={!restoreSelected || restoreBusy}
                ref={restoreConfirmRef}
                onClick={() => void handleRestoreConfirm()}
              >
                {restoreBusy
                  ? (TRANSLATIONS[language].settings.restoring)
                  : (TRANSLATIONS[language].lockScreen.restore)}
                <EnterGlyph />
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
      {inputMenu.menu}
      {welcomeOpen && <OnboardingModal
        initialLanguage={language} initialTheme={currentTheme} colorIntensity={colorIntensity}
        accent={accent} alreadyProtected={hasPassword || encrypted}
        replay={{
          name: displayName ?? '',
          encrypted,
          cancel: () => setWelcomeOpen(false),
          complete: (changes, protection, manage) => {
            onWelcomeSaved?.(changes);
            if (protection) {
              const method = protection === 'pin' ? 'pin' : 'password';
              setHasPassword(true);
              setEncrypted(protection === 'encrypt');
              setAuthMethod(method);
              setStoredMethod(method);
              setRecHas(true);
            }
            setWelcomeOpen(false);
            if (manage) {
              if (searchInputRef.current) searchInputRef.current.value = '';
              clearSearchQuery();
              setTab('security');
            }
          },
        }}
      />}
    </>
  );
}
