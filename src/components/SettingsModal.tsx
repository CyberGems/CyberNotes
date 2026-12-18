import { useState, useEffect, useEffectEvent, useRef, useCallback, useMemo, Fragment, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ThemeId, type UsageStats, type AccessLogEvent } from '../types';
import { THEMES, isColorfulTheme, getThemeVars, ACCENTS, type AccentId } from '../themes';
import { EditorFontId, EDITOR_FONTS, DEFAULT_EDITOR_FONT } from '../fonts';
import { TOOLBAR_ITEMS, toolbarLabel, type ToolbarItemDef } from './NoteEditor';
import { Language, TRANSLATIONS, fill, intlLocale, LANGUAGE_OPTIONS } from '../languages';
import { useUpdateNotifications } from '../hooks/useUpdateNotifications';
import { Lock, Shield, FolderOpen, Palette, Trash2, Eye, EyeOff, Download, Upload, Languages, Volume2, Settings, SlidersHorizontal, Database, RotateCcw, BrushCleaning, X, Pin, Type, Archive, Minus, Power, Keyboard, PanelLeft, Rows3, Map, Hash, WrapText, Save, Image, Droplets, Clock3, HardDrive, LockKeyhole, ShieldCheck, StickyNote, Copy, Check, KeyRound, History, LayoutGrid, Sparkles, BarChart3, Info, Folder, Flame, Sigma, FilePlus2, Plus, Layers, BookOpen, Search, Maximize2, Bell, MapPin, Monitor } from 'lucide-react';
import { STICKY_ACCENTS } from '../../shared/sticky';
import {
  DEFAULT_LOCK_TOAST_SETTINGS,
  LOCK_KEY_IDS,
  TOAST_ANCHOR_GRID,
  TOAST_OPACITY_MAX,
  TOAST_OPACITY_MIN,
  parseToastDurationMs,
  parseToastMonitor,
  parseToastOpacity,
  type LockToastSettings,
  type ToastAnchor,
} from '../../shared/toast';
import { playSynthSound } from '../utils/audio';
import { DEFAULT_AUTO_BACKUP_KEEP, isBackupFile } from '../../shared/backup';
import { DialogHost, DialogOptions } from './ConfirmDialog';
import { EnterGlyph, EscHint, KeyHint, useModalKeys, useDialogFocusTrap } from './ModalActions';
import Tooltip from './Tooltip';
import CustomSelect from './CustomSelect';
import { useInputContextMenu } from '../hooks/useInputContextMenu';
import { findShortcutConflict } from '../shortcuts';
import SettingsSearch, { normalizeSettingsSearch, SettingsSearchGroup, SettingsSearchItem } from './SettingsSearch';

interface Props {
  language: Language;
  displayName?: string | null;
  onDisplayNameChange?: (name: string) => void | Promise<void>;
  onLanguageChange: (lang: Language) => void;
  accent?: AccentId;
  onAccentChange?: (accent: AccentId) => void;
  currentTheme: ThemeId;
  onThemeChange: (t: ThemeId) => void;
  colorIntensity: number;
  onIntensityChange: (v: number) => void;
  bgImage: string | null;
  onBgImageChange: (url: string | null) => void;
  glassBlur: number;
  onBlurChange: (v: number) => void;
  bgOpacity: number;
  onOpacityChange: (v: number) => void;
  autoLockMinutes: number;
  onAutoLockChange: (v: number) => void;
  rememberLastNote: boolean;
  onRememberLastNoteChange: (v: boolean) => void;
  showLineCounter: boolean;
  onShowLineCounterChange: (v: boolean) => void;
  showLineGutter: boolean;
  onShowLineGutterChange: (v: boolean) => void;
  showWrapGuides: boolean;
  onShowWrapGuidesChange: (v: boolean) => void;
  autosaveEnabled: boolean;
  onAutosaveEnabledChange: (v: boolean) => void;
  autoUnlockCapsLock: boolean;
  onAutoUnlockCapsLockChange: (v: boolean) => void;
  autoUnlockCapsLockTimeout: number;
  onAutoUnlockCapsLockTimeoutChange: (v: number) => void;
  capsLockSound: string;
  onCapsLockSoundChange: (v: string) => void;
  capsLockSoundEnabled?: boolean;
  onCapsLockSoundEnabledChange?: (v: boolean) => void;
  capsLockSoundScope: string;
  onCapsLockSoundScopeChange: (v: string) => void;
  lockToast?: LockToastSettings;
  onLockToastChange?: (patch: Partial<LockToastSettings>) => void;
  onClose: () => void;
  onLock: () => void;
  onOpenAbout?: () => void;
  onOpenShortcuts?: (tab: Tab) => void;
  onOpenTrayPin?: (isAutomatic?: boolean) => void;
  tabsWidthMode: 'normal' | 'wide';
  onTabsWidthModeChange: (v: 'normal' | 'wide') => void;
  tabsMarqueeEnabled?: boolean;
  onTabsMarqueeEnabledChange?: (v: boolean) => void;
  editorFont?: EditorFontId;
  onEditorFontChange?: (font: EditorFontId) => void;
  showMinimap: boolean;
  onShowMinimapChange: (v: boolean) => void;
  showWordCounter: boolean;
  onShowWordCounterChange: (v: boolean) => void;
  showKeyboardIndicators: boolean;
  onShowKeyboardIndicatorsChange: (v: boolean) => void;
  showFloatingToolbar: boolean;
  onShowFloatingToolbarChange: (v: boolean) => void;
  showImageToolbar: boolean;
  onShowImageToolbarChange: (v: boolean) => void;
  showTableToolbar: boolean;
  onShowTableToolbarChange: (v: boolean) => void;
  hiddenToolbarIds: string[];
  onHiddenToolbarIdsChange: (ids: string[]) => void;
  initialTab?: Tab;
  focusSetting?: string | null;
}

export type Tab = 'general' | 'appearance' | 'floating' | 'lockKeys' | 'security' | 'maintenance' | 'stats';

/** Atajo global por defecto (misma fuente que electron/main.ts). */
const DEFAULT_TOGGLE_HOTKEY = 'Alt+Shift+N';
const DEFAULT_STICKY_TOGGLE_HOTKEY = 'Alt+Shift+F';

const DISMISSIBLE_CONFIRMATION_KEYS = [
  'confirm_move_note_to_trash_dismissed',
  'confirm_leave_note_dismissed',
  'close_choice_remembered',
] as const;

type SettingsIconTone = 'accent' | 'warning' | 'danger' | 'success';

function SettingsIcon({
  icon,
  tone = 'accent',
  variant = 'row',
}: {
  icon: ReactNode;
  tone?: SettingsIconTone;
  variant?: 'row' | 'heading';
}) {
  return (
    <span
      className={`settings-icon settings-icon-${variant} settings-icon-${tone}`}
      aria-hidden="true"
    >
      {icon}
    </span>
  );
}

/** 8912896 -> "8.5 MB" (los respaldos incluyen la copia de imágenes). */
function formatBackupSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function SettingsHeading({
  icon,
  tone = 'accent',
  children,
}: {
  icon: ReactNode;
  tone?: SettingsIconTone;
  children: ReactNode;
}) {
  return (
    <h3 className="settings-section-heading">
      <SettingsIcon icon={icon} tone={tone} variant="heading" />
      <span>{children}</span>
    </h3>
  );
}

function SettingsOptionCopy({
  icon,
  tone = 'accent',
  children,
}: {
  icon: ReactNode;
  tone?: SettingsIconTone;
  children: ReactNode;
}) {
  return (
    <div className="settings-option-copy">
      <SettingsIcon icon={icon} tone={tone} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
        {children}
      </div>
    </div>
  );
}

function UsageTiles({ stats, language }: { stats: UsageStats; language: Language }) {
  const locale = intlLocale(language);
  const fmt = (n: number) => new Intl.NumberFormat(locale).format(n);
  const fmt1 = (n: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(n);
  const tiles = [
    {
      icon: <Layers size={14} />, value: fmt(stats.createdTotal),
      label: TRANSLATIONS[language].sidebar.recentCreated,
      tip: TRANSLATIONS[language].settings.notesCreatedSinceCountingStarted,
    },
    {
      icon: <Type size={14} />, value: fmt(stats.totals.words),
      label: TRANSLATIONS[language].settings.words,
      tip: TRANSLATIONS[language].settings.wordsAcrossAllNotes,
    },
    {
      icon: <Folder size={14} />, value: fmt(stats.totals.folders),
      label: TRANSLATIONS[language].sidebar.folders,
      tip: TRANSLATIONS[language].settings.createdFolders,
    },
    {
      icon: <StickyNote size={14} />, value: fmt(stats.stickiesTotal),
      label: TRANSLATIONS[language].settings.floating,
      tip: TRANSLATIONS[language].settings.floatingNotesCreated,
    },
    {
      icon: <Image size={14} />, value: fmt(stats.totals.images),
      label: TRANSLATIONS[language].settings.images,
      tip: TRANSLATIONS[language].settings.imagesInYourNotes,
    },
    {
      icon: <Flame size={14} />, value: fmt(stats.currentStreak),
      label: TRANSLATIONS[language].settings.streakDays,
      sub: fill(TRANSLATIONS[language].settings.bestValue1, { value1: fmt(stats.longestStreak) }),
      tip: TRANSLATIONS[language].settings.consecutiveDaysOpeningTheApp,
    },
    {
      icon: <KeyRound size={14} />, value: fmt(stats.totalUnlocks),
      label: TRANSLATIONS[language].settings.unlocks,
      tip: TRANSLATIONS[language].settings.timesYouUnlockedTheApp,
    },
    {
      icon: <Sigma size={14} />, value: fmt1(stats.avgWords),
      label: TRANSLATIONS[language].settings.average,
      tip: TRANSLATIONS[language].settings.averageWordsPerNote,
    },
    {
      icon: <FilePlus2 size={14} />, value: fmt(stats.newWeek),
      label: TRANSLATIONS[language].settings.new7Days,
      tip: TRANSLATIONS[language].settings.notesCreatedInTheLast7Days,
    },
  ];
  const firstOpen = stats.firstOpen ? new Date(`${stats.firstOpen}T12:00:00`) : null;
  const firstOpenText = firstOpen && !Number.isNaN(firstOpen.getTime())
    ? firstOpen.toLocaleDateString(intlLocale(language), { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="settings-usage-grid">
        {tiles.map((tile) => (
          <Tooltip key={tile.label} placement="top" label={tile.tip}>
            <div
              style={{
                background: 'var(--bg-app)', border: '1px solid var(--border)',
                borderRadius: 'var(--radius-md)', padding: '10px 8px',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
              }}
            >
              <span style={{ color: 'var(--accent-light)', display: 'inline-flex', opacity: 0.9 }}>
                {tile.icon}
              </span>
              <span style={{ fontSize: 19, fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
                {tile.value}
              </span>
              <span style={{ fontSize: 10, color: 'var(--text-muted)', textAlign: 'center' }}>
                {tile.label}
              </span>
              {tile.sub && (
                <span style={{ fontSize: 9.5, color: 'var(--text-muted)', opacity: 0.8 }}>
                  {tile.sub}
                </span>
              )}
            </div>
          </Tooltip>
        ))}
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center' }}>
        {TRANSLATIONS[language].settings.inUseSince} {firstOpenText}
        {' · '}
        {fill(TRANSLATIONS[language].settings.value1ActiveDaysValue2Opens, { value1: fmt(stats.activeDays), value2: fmt(stats.totalOpens) })}
      </div>
    </div>
  );
}

/** Gestor del diccionario personal del corrector (palabras agregadas). */
function DictionaryWordsManager({ language }: { language: Language }) {
  const [words, setWords] = useState<string[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState('');
  const [newWord, setNewWord] = useState('');
  const inputMenu = useInputContextMenu(language);

  const load = useCallback(() => {
    window.cyberNotesAPI
      ?.listDictionaryWords?.()
      .then((res) => {
        if (res?.ok) {
          setWords([...(res.words || [])].sort((a, b) => a.localeCompare(b)));
          setLoadError(false);
        } else {
          setLoadError(true);
        }
      })
      .catch(() => setLoadError(true));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!words) return [];
    const q = query.trim().toLowerCase();
    if (!q) return words;
    return words.filter((w) => w.toLowerCase().includes(q));
  }, [words, query]);

  const handleRemove = useCallback((word: string) => {
    window.cyberNotesAPI
      ?.removeDictionaryWord?.(word)
      .then((res) => {
        if (res?.ok) setWords((prev) => (prev ? prev.filter((w) => w !== word) : prev));
      })
      .catch(() => {});
  }, []);

  const handleAdd = useCallback(() => {
    const clean = newWord.trim().slice(0, 100);
    if (!clean) return;
    window.cyberNotesAPI
      ?.addToDictionary?.(clean)
      .then(() => {
        setNewWord('');
        load();
      })
      .catch(() => {});
  }, [newWord, load]);

  if (!window.cyberNotesAPI?.listDictionaryWords) return null;

  const count = words?.length ?? 0;

  return (
    <div className="settings-card">
      <SettingsHeading icon={<BookOpen />}>
        {TRANSLATIONS[language].editor.spellChecker}
      </SettingsHeading>
      <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, margin: '-4px 0 12px' }}>
        {TRANSLATIONS[language].editor.spellCheckerDescription}
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          {TRANSLATIONS[language].settings.wordsYouAddedViaAddToDictionaryThe}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onContextMenu={inputMenu.onContextMenu}
            placeholder={TRANSLATIONS[language].settings.searchWords}
            aria-label={TRANSLATIONS[language].settings.searchWords2}
            style={{ flex: 1, fontSize: 12, background: 'var(--bg-app)' }}
          />
          <span style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
            {fill(TRANSLATIONS[language].settings.countWords, { count: count })}
          </span>
        </div>
        <div style={{
          display: 'flex', flexDirection: 'column', gap: 2,
          maxHeight: 180, overflowY: 'auto',
          background: 'var(--bg-app)',
          border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)',
          padding: words && words.length > 0 ? 4 : 0,
        }}>
          {words === null && !loadError && (
            <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
              {TRANSLATIONS[language].editor.loading}
            </div>
          )}
          {loadError && (
            <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--danger)', textAlign: 'center' }}>
              {TRANSLATIONS[language].settings.couldNotReadTheDictionary}
            </div>
          )}
          {words !== null && count === 0 && !loadError && (
            <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
              {TRANSLATIONS[language].settings.noWordsAddedYet}
            </div>
          )}
          {filtered.map((word) => (
            <div
              key={word}
              style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '5px 6px 5px 10px', fontSize: 12,
                borderRadius: 4, color: 'var(--text-primary)',
              }}
            >
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {word}
              </span>
              <Tooltip
                placement="left"
                label={fill(TRANSLATIONS[language].settings.removeWordFromDictionary, { word: word })}
              >
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => handleRemove(word)}
                  aria-label={fill(TRANSLATIONS[language].settings.removeWordFromDictionary2, { word: word })}
                  style={{ padding: 4, color: 'var(--text-muted)' }}
                >
                  <X size={13} />
                </button>
              </Tooltip>
            </div>
          ))}
          {words !== null && count > 0 && filtered.length === 0 && (
            <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
              {TRANSLATIONS[language].settings.noResults}
            </div>
          )}
        </div>
        <div className="settings-row-actions" style={{ display: 'flex', gap: 8 }}>
          <input
            className="input"
            value={newWord}
            onChange={(e) => setNewWord(e.target.value)}
            onContextMenu={inputMenu.onContextMenu}
            onKeyDown={(e) => { if (e.key === 'Enter') handleAdd(); }}
            placeholder={TRANSLATIONS[language].settings.newWord}
            aria-label={TRANSLATIONS[language].settings.newWord2}
            maxLength={100}
            style={{ flex: 1, fontSize: 12, background: 'var(--bg-app)' }}
          />
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleAdd}
            disabled={!newWord.trim()}
            style={{ gap: 4, fontSize: 12, padding: '6px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}
          >
            <Plus size={14} />
            {TRANSLATIONS[language].settings.add}
          </button>
        </div>
      </div>
      {inputMenu.menu}
    </div>
  );
}

/** Registro de accesos: últimos desbloqueos, intentos y cambios de clave. */
function AccessLogCard({ language }: { language: Language }) {
  const [events, setEvents] = useState<AccessLogEvent[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [logEnabled, setLogEnabled] = useState(true);

  const load = useCallback(() => {
    window.cyberNotesAPI
      ?.listAccessLog?.()
      .then((res) => {
        if (res?.ok) {
          setEvents(res.events || []);
          setLoadError(false);
        } else {
          setLoadError(true);
        }
      })
      .catch(() => setLoadError(true));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    window.cyberNotesAPI
      ?.getSetting?.('access_log_enabled')
      .then((v) => setLogEnabled(v !== 'false'))
      .catch(() => {});
  }, []);

  const handleToggleLog = useCallback(() => {
    const next = !logEnabled;
    setLogEnabled(next);
    void window.cyberNotesAPI
      ?.setSetting?.('access_log_enabled', next ? 'true' : 'false')
      .catch(() => {});
  }, [logEnabled]);

  const handleClear = useCallback(() => {
    window.cyberNotesAPI
      ?.clearAccessLog?.()
      .then((res) => {
        if (res?.ok) {
          setEvents([]);
          setLoadError(false);
        }
      })
      .catch(() => {});
  }, []);

  if (!window.cyberNotesAPI?.listAccessLog) return null;

  const labelOf = (event: string, detail: string): string => {
    const isPin = detail === 'pin';
    switch (event) {
      case 'unlock_ok':
        return TRANSLATIONS[language].settings.unlocked;
      case 'unlock_fail':
        return TRANSLATIONS[language].settings.failedAttempt;
      case 'auto_lock':
        return TRANSLATIONS[language].settings.autoLock;
      case 'password_changed':
        return isPin
          ? (TRANSLATIONS[language].settings.pINUpdated)
          : (TRANSLATIONS[language].settings.passwordUpdated);
      case 'password_removed':
        return TRANSLATIONS[language].settings.protectionRemoved;
      default:
        return event;
    }
  };

  const dotOf = (event: string): string => {
    switch (event) {
      case 'unlock_ok':
        return 'var(--success)';
      case 'unlock_fail':
        return 'var(--danger)';
      case 'auto_lock':
        return 'var(--warning, #f59e0b)';
      default:
        return 'var(--accent-light)';
    }
  };

  const formatWhen = (iso: string): string => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(intlLocale(language), {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
    });
  };

  const count = events?.length ?? 0;

  return (
    <div className="settings-card">
      <SettingsHeading icon={<Eye />}>
        {TRANSLATIONS[language].settings.accessLog}
      </SettingsHeading>
      <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, margin: '-4px 0 12px' }}>
        {TRANSLATIONS[language].settings.recentUnlocksFailedAttemptsAutoLocksAndCredential}
      </p>
      <button
        type="button"
        onClick={handleToggleLog}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%',
          padding: '6px 2px', marginBottom: 8, fontSize: 12, fontWeight: 600,
          background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left',
          color: 'var(--text-primary)',
        }}
      >
        <span>{TRANSLATIONS[language].settings.recordAccess}</span>
        <span className={`custom-switch ${logEnabled ? 'active' : ''}`} />
      </button>
      {!logEnabled && (
        <div style={{ fontSize: 11, color: 'var(--warning, #f59e0b)', lineHeight: 1.5, margin: '-4px 0 0' }}>
          {TRANSLATIONS[language].settings.logPausedNewEventsAreNotRecorded}
        </div>
      )}
      <div style={{
        display: 'flex', flexDirection: 'column', gap: 2,
        maxHeight: 180, overflowY: 'auto',
        background: 'var(--bg-app)',
        border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)',
        padding: events && events.length > 0 ? 4 : 0,
        opacity: logEnabled ? 1 : 0.45,
      }}>
        {events === null && !loadError && (
          <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
            {TRANSLATIONS[language].editor.loading}
          </div>
        )}
        {loadError && (
          <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--danger)', textAlign: 'center' }}>
            {TRANSLATIONS[language].settings.couldNotReadTheLog}
          </div>
        )}
        {events !== null && count === 0 && !loadError && (
          <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
            {TRANSLATIONS[language].settings.noEventsYet}
          </div>
        )}
        {(events || []).map((entry) => (
          <div
            key={entry.id}
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '5px 6px 5px 10px', fontSize: 12,
              borderRadius: 4, color: 'var(--text-primary)',
            }}
          >
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: dotOf(entry.event), flexShrink: 0 }} />
            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {labelOf(entry.event, entry.detail)}
            </span>
            <span style={{ fontSize: 10.5, color: 'var(--text-muted)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
              {formatWhen(entry.created_at)}
            </span>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
        <span style={{ flex: 1, fontSize: 11, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
          {fill(TRANSLATIONS[language].settings.countEvents, { count: count })}
        </span>
        <Tooltip label={TRANSLATIONS[language].settings.reload} placement="top">
          <button
            type="button"
            className="btn-icon"
            onClick={load}
            aria-label={TRANSLATIONS[language].settings.reload}
            style={{ padding: 6 }}
          >
            <RotateCcw size={13} />
          </button>
        </Tooltip>
        <Tooltip label={TRANSLATIONS[language].settings.clearLog} placement="top">
          <button
            type="button"
            className="btn-icon"
            onClick={handleClear}
            disabled={count === 0}
            aria-label={TRANSLATIONS[language].settings.clearLog}
            style={{ padding: 6, opacity: count === 0 ? 0.4 : 1 }}
          >
            <Trash2 size={13} />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}

export default function SettingsModal({
  language, displayName, onDisplayNameChange, onLanguageChange,
  accent = 'default', onAccentChange, currentTheme, onThemeChange, colorIntensity, onIntensityChange,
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
  const [highlightedSetting, setHighlightedSetting] = useState<string | null>(null);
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
  useEffect(() => {
    // Situar el foco de una vez en la barra de búsqueda al abrir la configuración
    if (!restorePickerOpen && !showRecDialog && !dialog) {
      searchInputRef.current?.focus();
    }
    // Focus once on open: later dialog changes must not steal it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (settingsContentRef.current) settingsContentRef.current.scrollTop = 0;
  }, [tab, searchQuery]);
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
  const [hasPassword, setHasPassword] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [pwdMessage, setPwdMessage] = useState('');
  const [pwdError, setPwdError] = useState(false);
  const [pwdLoading, setPwdLoading] = useState(false);
  const [recHas, setRecHas] = useState(false);
  const [recCode, setRecCode] = useState<string | null>(null);
  const [recAck, setRecAck] = useState(false);
  const [recHint, setRecHint] = useState('');
  const [recMessage, setRecMessage] = useState('');
  const [recError, setRecError] = useState(false);
  const [recLoading, setRecLoading] = useState(false);
  const [authMethod, setAuthMethod] = useState<'password' | 'pin'>('password');
  const [storedMethod, setStoredMethod] = useState<'password' | 'pin' | null>(null);
  const [showRecDialog, setShowRecDialog] = useState(false);
  const [recDialogMode, setRecDialogMode] = useState<'first' | 'regen'>('first');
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
  const [isCapturingHotkey, setIsCapturingHotkey] = useState(false);
  const [hotkeyError, setHotkeyError] = useState<string | null>(null);
  const [hotkeyPreview, setHotkeyPreview] = useState<string | null>(null);
  const hotkeyInputRef = useRef<HTMLInputElement>(null);
  const [stickyToggleHotkey, setStickyToggleHotkey] = useState(DEFAULT_STICKY_TOGGLE_HOTKEY);
  const [isCapturingStickyHotkey, setIsCapturingStickyHotkey] = useState(false);
  const [stickyHotkeyError, setStickyHotkeyError] = useState<string | null>(null);
  const [stickyHotkeyPreview, setStickyHotkeyPreview] = useState<string | null>(null);
  const stickyHotkeyInputRef = useRef<HTMLInputElement>(null);
  const [hasSavedChanges, setHasSavedChanges] = useState(false);
  // Bumped on every completed settings write so the nav-footer hairline
  // replays its green pulse per save action (suite standard).
  const [savePulse, setSavePulse] = useState(0);
  const savePulseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const markSaved = () => {
    setHasSavedChanges(true);
    setSavePulse((p) => p + 1);
    if (savePulseTimer.current) clearTimeout(savePulseTimer.current);
    savePulseTimer.current = setTimeout(() => setSavePulse(0), 1600);
  };
  const [loaded, setLoaded] = useState(false);
  const initialSnapshotRef = useRef<string | null>(null);

  const handleToggleStickyRestore = async (val: boolean) => {
    setStickyRestoreOnStartup(val);
    await window.cyberNotesAPI.setSetting('sticky_restore_on_startup', val ? 'true' : 'false');
  };

  const [showSuitePromo, setShowSuitePromo] = useState(true);

  const handleToggleSuitePromo = async (val: boolean) => {
    setShowSuitePromo(val);
    await window.cyberNotesAPI.setSetting('show_suite_promo', val ? 'true' : 'false');
  };

  const [usageStatsOn, setUsageStatsOn] = useState(true);
  const [usageStats, setUsageStats] = useState<UsageStats | null>(null);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState(false);
  const [usageExpanded, setUsageExpanded] = useState(false);

  const handleToggleUsageStats = async (val: boolean) => {
    setUsageStatsOn(val);
    await window.cyberNotesAPI.setSetting('usage_stats_enabled', val ? 'true' : 'false');
    if (!val) {
      await window.cyberNotesAPI.purgeUsageStats().catch(() => {});
      setUsageStats(null);
    }
  };

  const handleLoadUsageStats = useCallback(async () => {
    setUsageExpanded(true);
    await window.cyberNotesAPI.setSetting('usage_stats_expanded', 'true').catch(() => {});
    setUsageLoading(true);
    setUsageError(false);
    try {
      const res = await window.cyberNotesAPI.getUsageStats();
      if (res?.ok && res.stats) {
        setUsageStats(res.stats);
      } else {
        setUsageError(true);
      }
    } catch {
      setUsageError(true);
    } finally {
      setUsageLoading(false);
    }
  }, []);

  const handleHideUsageStats = useCallback(async () => {
    setUsageExpanded(false);
    setUsageStats(null);
    await window.cyberNotesAPI.setSetting('usage_stats_expanded', 'false').catch(() => {});
  }, []);

  const handleResetUsageStats = async () => {
    const proceed = await showDialog({
      variant: 'warning',
      confirm: true,
      title: TRANSLATIONS[language].settings.resetStatistics,
      message: TRANSLATIONS[language].settings.opensDaysStreaksAndAccumulatedTotalsWillBe,
      confirmLabel: TRANSLATIONS[language].settings.reset,
    });
    if (!proceed) return;
    await window.cyberNotesAPI.purgeUsageStats().catch(() => {});
    usageAutoRef.current = true;
    setUsageStats(null);
  };

  // Auto-mostrar al entrar a la pestaña si así quedó la última vez.
  const usageAutoRef = useRef(false);
  useEffect(() => {
    if (tab === 'stats' && usageStatsOn && usageExpanded && !usageStats && !usageLoading && !usageAutoRef.current) {
      usageAutoRef.current = true;
      void handleLoadUsageStats();
    }
  }, [tab, usageStatsOn, usageExpanded, usageStats, usageLoading, handleLoadUsageStats]);

  const handleToggleStickySkipTaskbar = async (val: boolean) => {
    setStickySkipTaskbar(val);
    await window.cyberNotesAPI.setSetting('sticky_skip_taskbar', val ? 'true' : 'false');
  };

  const handleChangeStickyLockAction = async (val: 'hide' | 'shield') => {
    setStickyLockAction(val);
    await window.cyberNotesAPI.setSetting('sticky_lock_action', val);
  };

  const handleChangeStickyDefaultColor = async (val: string) => {
    setStickyDefaultColor(val);
    await window.cyberNotesAPI.setSetting('sticky_default_color', val);
  };

  const handleChangeStickyDefaultOpacity = async (val: number) => {
    setStickyDefaultOpacity(val);
    await window.cyberNotesAPI.setSetting('sticky_default_opacity', String(val));
  };

  const handleToggleStickyDefaultPinned = async (val: boolean) => {
    setStickyDefaultPinned(val);
    await window.cyberNotesAPI.setSetting('sticky_default_pinned', val ? 'true' : 'false');
  };

  const handleChangeStickyDefaultZoom = async (val: number) => {
    setStickyDefaultZoom(val);
    await window.cyberNotesAPI.setSetting('sticky_default_zoom', String(val));
  };

  const handleChangeStickyDefaultSize = async (val: string) => {
    setStickyDefaultSize(val);
    await window.cyberNotesAPI.setSetting('sticky_default_size', val);
  };

  const handleRestoreDismissedConfirmations = async () => {
    await Promise.all(DISMISSIBLE_CONFIRMATION_KEYS.map((key) => window.cyberNotesAPI.setSetting(key, 'false')));
    setDismissedConfirmationCount(0);
    markSaved();
    setRestoreNoticesFeedback(true);
    if (restoreNoticesTimerRef.current) clearTimeout(restoreNoticesTimerRef.current);
    restoreNoticesTimerRef.current = setTimeout(() => {
      setRestoreNoticesFeedback(false);
      restoreNoticesTimerRef.current = null;
    }, 2200);
  };

  const handleToggleAutoBackup = async (val: boolean) => {
    setAutoBackupEnabled(val);
    await window.cyberNotesAPI.setSetting('auto_backup_enabled', val ? 'true' : 'false');
  };

  const handleAutoBackupHours = async (val: string) => {
    setAutoBackupHours(val);
    await window.cyberNotesAPI.setSetting('auto_backup_hours', val);
  };

  const handleAutoBackupKeep = async (val: string) => {
    setAutoBackupKeep(val);
    await window.cyberNotesAPI.setSetting('auto_backup_keep', val);
  };

  const handlePickBackupFolder = async () => {
    const picked = await window.cyberNotesAPI.pickBackupFolder();
    if (!picked) return;
    // El proceso principal valida la ruta (absoluta y creable); si la
    // rechaza, el ajuste queda como estaba.
    const ok = await window.cyberNotesAPI.setSetting('backup_folder', picked);
    if (ok) setBackupFolder(picked);
  };

  const handleResetBackupFolder = async () => {
    const ok = await window.cyberNotesAPI.setSetting('backup_folder', '');
    if (ok) setBackupFolder('');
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
      const res = await window.cyberNotesAPI.restoreBackup(restoreSelected);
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

  const formatBackupDate = (iso: string | null): string => {
    if (!iso) return TRANSLATIONS[language].settings.never;
    try {
      return new Intl.DateTimeFormat(intlLocale(language), {
        day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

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
      const usageExpandedVal = await window.cyberNotesAPI.getSetting('usage_stats_expanded');
      if (usageExpandedVal === 'true') setUsageExpanded(true);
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
        language, currentTheme, accent, colorIntensity, bgImage, glassBlur, bgOpacity,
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
      });
      setLoaded(true);
    };
    loadSettings();
    // Mount-only load of the persisted settings and the initial snapshot;
    // depending on the values it reads would reload them on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!loaded || !initialSnapshotRef.current) return;
    const currentSnapshot = JSON.stringify({
      language, currentTheme, accent, colorIntensity, bgImage, glassBlur, bgOpacity,
      autoLockMinutes, rememberLastNote, showLineCounter, showLineGutter, showWrapGuides,
      autosaveEnabled, autoUnlockCapsLock, autoUnlockCapsLockTimeout,
      capsLockSound, capsLockSoundEnabled, capsLockSoundScope, lockToast, tabsWidthMode, tabsMarqueeEnabled, editorFont, showMinimap, showWordCounter, showKeyboardIndicators, showFloatingToolbar, showImageToolbar, showTableToolbar,
      closeToTray, minimizeToTray, autoStart, toggleHotkey,
      stickyRestoreOnStartup, stickySkipTaskbar, stickyLockAction,
      stickyDefaultColor, stickyDefaultOpacity, stickyDefaultPinned, stickyDefaultZoom,
      stickyDefaultSize,
      stickyToggleHotkey,
    });
    if (currentSnapshot !== initialSnapshotRef.current) {
      markSaved();
    }
  }, [
    loaded,
    language, currentTheme, accent, colorIntensity, bgImage, glassBlur, bgOpacity,
    autoLockMinutes, rememberLastNote, showLineCounter, showLineGutter, showWrapGuides,
    autosaveEnabled, autoUnlockCapsLock, autoUnlockCapsLockTimeout,
    capsLockSound, capsLockSoundEnabled, capsLockSoundScope, lockToast, tabsWidthMode, tabsMarqueeEnabled, editorFont, showMinimap, showWordCounter, showKeyboardIndicators, showFloatingToolbar, showImageToolbar, showTableToolbar,
    closeToTray, minimizeToTray, autoStart, toggleHotkey,
    stickyRestoreOnStartup, stickySkipTaskbar, stickyLockAction,
    stickyDefaultColor, stickyDefaultOpacity, stickyDefaultPinned, stickyDefaultZoom,
    stickyDefaultSize,
    stickyToggleHotkey,
  ]);

  useEffect(() => {
    if (!isCapturingHotkey && !isCapturingStickyHotkey) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (isCapturingHotkey && hotkeyInputRef.current && !hotkeyInputRef.current.contains(e.target as Node)) {
        setIsCapturingHotkey(false);
        setHotkeyPreview(null);
      }
      if (isCapturingStickyHotkey && stickyHotkeyInputRef.current && !stickyHotkeyInputRef.current.contains(e.target as Node)) {
        setIsCapturingStickyHotkey(false);
        setStickyHotkeyPreview(null);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [isCapturingHotkey, isCapturingStickyHotkey]);

  // A prior key listener can trigger a render in the same event. Keep this
  // listener installed while still calling the latest parent close callback.
  const closeFromKey = useEffectEvent(onClose);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (dialog || restorePickerOpen || showRecDialog) return;
      if (isCapturingHotkey || isCapturingStickyHotkey) return;

      if (e.key === 'Escape') {
        closeFromKey();
        return;
      }

      if (e.key === 'Enter') {
        const target = e.target as HTMLElement | null;
        const isTextInput = target && (
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable
        );
        if (isTextInput) return;

        if (target?.closest('button')) return;

        e.preventDefault();
        closeFromKey();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isCapturingHotkey, isCapturingStickyHotkey, dialog, restorePickerOpen, showRecDialog]);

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
    await window.cyberNotesAPI.setSetting('close_to_tray', val.toString());
  };

  const handleToggleMinimizeToTray = async (val: boolean) => {
    setMinimizeToTray(val);
    await window.cyberNotesAPI.setSetting('minimize_to_tray', val.toString());
  };

  const handleToggleAutoStart = async (val: boolean) => {
    setAutoStart(val);
    await window.cyberNotesAPI.setAutoStart(val);
  };

  const handleSetHotkey = async (val: string) => {
    setHotkeyError(null);
    setHotkeyPreview(null);
    setToggleHotkey(val);
    await window.cyberNotesAPI.setSetting('toggle_hotkey', val.trim() || 'disabled');
    await window.cyberNotesAPI.setSetting('toggle_hotkey_enabled', val.trim() ? 'true' : 'false');
  };

  const handleClearHotkey = async () => {
    setHotkeyError(null);
    setHotkeyPreview(null);
    setToggleHotkey('');
    setIsCapturingHotkey(false);
    await window.cyberNotesAPI.setSetting('toggle_hotkey', 'disabled');
    await window.cyberNotesAPI.setSetting('toggle_hotkey_enabled', 'false');
  };

  const handleRestoreHotkey = async () => {
    setIsCapturingHotkey(false);
    await handleSetHotkey(DEFAULT_TOGGLE_HOTKEY);
  };

  /** Texto en vivo de los modificadores retenidos durante la captura. */
  const formatHeldHotkeyPreview = (e: React.KeyboardEvent<HTMLInputElement>): string | null => {
    const mods: string[] = [];
    if (e.ctrlKey) mods.push('Ctrl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    if (e.metaKey) mods.push('Meta');
    if (mods.length === 0) return null;
    return `${mods.join(' + ')} + …`;
  };

  const handleHotkeyKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isCapturingHotkey) return;
    e.preventDefault();
    e.stopPropagation();

    if (e.key === 'Escape') {
      setHotkeyError(null);
      setHotkeyPreview(null);
      setIsCapturingHotkey(false);
      return;
    }

    if (e.key === 'Backspace' || e.key === 'Delete') {
      handleClearHotkey();
      return;
    }

    const modKeys = ['Control', 'Alt', 'Shift', 'Meta', 'OS'];
    if (modKeys.includes(e.key)) {
      setHotkeyPreview(formatHeldHotkeyPreview(e));
      return;
    }

    const mods: string[] = [];
    if (e.ctrlKey) mods.push('Ctrl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    if (e.metaKey) mods.push('Meta');

    let key = e.key;
    if (key.length === 1) key = key.toUpperCase();
    else if (key.startsWith('Arrow')) key = key.replace('Arrow', '');
    else if (key === ' ') key = 'Space';

    // Un atajo global sin Ctrl/Alt/Win secuestra teclas de todas las apps.
    // Shift solo se acepta con teclas no imprimibles (F1-F12, flechas, etc.).
    const hasStrongModifier = e.ctrlKey || e.altKey || e.metaKey;
    const isNonPrintable = /^(F\d{1,2}|Up|Down|Left|Right|Home|End|PageUp|PageDown|Insert|Tab|Enter|Space)$/.test(key);
    if (!hasStrongModifier && !isNonPrintable) {
      setHotkeyError(TRANSLATIONS[language].settings.addCtrlAltOrWinShiftAloneIs);
      return;
    }

    const parts = mods.concat(key);
    const acc = parts.join('+');
    if (stickyToggleHotkey && acc.toLowerCase() === stickyToggleHotkey.toLowerCase()) {
      setHotkeyError(TRANSLATIONS[language].settings.thisShortcutIsAlreadyUsedForFloatingNotes);
      return;
    }

    const conflict = findShortcutConflict(acc, 'toggleWindow', {
      toggleWindow: toggleHotkey,
      toggleSticky: stickyToggleHotkey,
    });
    if (conflict) {
      const items = TRANSLATIONS[language].shortcuts.items as Record<string, string>;
      setHotkeyError(fill(TRANSLATIONS[language].settings.thisShortcutConflictsWithLabel, {
        label: items[conflict.entry.id] ?? conflict.entry.id,
        chord: conflict.chord,
      }));
      return;
    }

    handleSetHotkey(acc);
    setIsCapturingHotkey(false);
  };

  const handleHotkeyKeyUp = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isCapturingHotkey) return;
    setHotkeyPreview(formatHeldHotkeyPreview(e));
  };

  const handleSetStickyHotkey = async (val: string) => {
    setStickyHotkeyError(null);
    setStickyHotkeyPreview(null);
    setStickyToggleHotkey(val);
    await window.cyberNotesAPI.setSetting('sticky_toggle_hotkey', val.trim() || 'disabled');
    await window.cyberNotesAPI.setSetting('sticky_toggle_hotkey_enabled', val.trim() ? 'true' : 'false');
  };

  const handleClearStickyHotkey = async () => {
    setStickyHotkeyError(null);
    setStickyHotkeyPreview(null);
    setStickyToggleHotkey('');
    setIsCapturingStickyHotkey(false);
    await window.cyberNotesAPI.setSetting('sticky_toggle_hotkey', 'disabled');
    await window.cyberNotesAPI.setSetting('sticky_toggle_hotkey_enabled', 'false');
  };

  const handleRestoreStickyHotkey = async () => {
    setIsCapturingStickyHotkey(false);
    await handleSetStickyHotkey(DEFAULT_STICKY_TOGGLE_HOTKEY);
  };

  const handleStickyHotkeyKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isCapturingStickyHotkey) return;
    e.preventDefault();
    e.stopPropagation();

    if (e.key === 'Escape') {
      setStickyHotkeyError(null);
      setStickyHotkeyPreview(null);
      setIsCapturingStickyHotkey(false);
      return;
    }

    if (e.key === 'Backspace' || e.key === 'Delete') {
      handleClearStickyHotkey();
      return;
    }

    const modKeys = ['Control', 'Alt', 'Shift', 'Meta', 'OS'];
    if (modKeys.includes(e.key)) {
      setStickyHotkeyPreview(formatHeldHotkeyPreview(e));
      return;
    }

    const mods: string[] = [];
    if (e.ctrlKey) mods.push('Ctrl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    if (e.metaKey) mods.push('Meta');

    let key = e.key;
    if (key.length === 1) key = key.toUpperCase();
    else if (key.startsWith('Arrow')) key = key.replace('Arrow', '');
    else if (key === ' ') key = 'Space';

    const hasStrongModifier = e.ctrlKey || e.altKey || e.metaKey;
    const isNonPrintable = /^(F\d{1,2}|Up|Down|Left|Right|Home|End|PageUp|PageDown|Insert|Tab|Enter|Space)$/.test(key);
    if (!hasStrongModifier && !isNonPrintable) {
      setStickyHotkeyError(TRANSLATIONS[language].settings.addCtrlAltOrWinShiftAloneIs);
      return;
    }

    const parts = mods.concat(key);
    const acc = parts.join('+');
    if (toggleHotkey && acc.toLowerCase() === toggleHotkey.toLowerCase()) {
      setStickyHotkeyError(TRANSLATIONS[language].settings.thisShortcutIsAlreadyUsedForTheMain);
      return;
    }

    const conflict = findShortcutConflict(acc, 'toggleSticky', {
      toggleWindow: toggleHotkey,
      toggleSticky: stickyToggleHotkey,
    });
    if (conflict) {
      const items = TRANSLATIONS[language].shortcuts.items as Record<string, string>;
      setStickyHotkeyError(fill(TRANSLATIONS[language].settings.thisShortcutConflictsWithLabel, {
        label: items[conflict.entry.id] ?? conflict.entry.id,
        chord: conflict.chord,
      }));
      return;
    }

    handleSetStickyHotkey(acc);
    setIsCapturingStickyHotkey(false);
  };

  const handleStickyHotkeyKeyUp = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isCapturingStickyHotkey) return;
    setStickyHotkeyPreview(formatHeldHotkeyPreview(e));
  };

  const handleSetPassword = async () => {
    setPwdMessage('');
    setPwdError(false);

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
      const saved = await window.cyberNotesAPI.setPassword(newPwd, authMethod, hasPassword ? currentPwd : undefined);
      if (!saved) {
        setPwdMessage(TRANSLATIONS[language].settings.couldNotSaveCheckTheFormat);
        setPwdError(true);
        return;
      }
      setStoredMethod(authMethod);
      setHasPassword(true);
      setPwdMessage(TRANSLATIONS[language].settings.passwordSavedSuccessfully);
      markSaved();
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
    const removed = await window.cyberNotesAPI.removePassword(currentPwd);
    if (!removed) {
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
    markSaved();
    setPwdError(false);
    setCurrentPwd('');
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
      const ok = await window.cyberNotesAPI.setRecoveryCode(recCode);
      if (!ok) throw new Error('save failed');
      setRecHas(true);
      setRecCode(null);
      setRecAck(false);
      setRecMessage(TRANSLATIONS[language].settings.recoveryCodeSaved);
      setRecError(false);
      markSaved();
      return true;
    } catch {
      setRecMessage(TRANSLATIONS[language].settings.errorSavingTheCode);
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
    if (recDialogMode !== 'regen' || recLoading) return;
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
      await window.cyberNotesAPI.setSetting('password_hint', recHint.trim());
      setRecMessage(TRANSLATIONS[language].settings.hintSaved);
      setRecError(false);
      markSaved();
    } catch {
      setRecMessage(TRANSLATIONS[language].settings.errorSavingTheHint);
      setRecError(true);
    } finally {
      setRecLoading(false);
    }
  };

  return (
    <>
    <div className="panel-overlay" onClick={onClose}>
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
            <div className="settings-search">
              <Search size={13} aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                placeholder={TRANSLATIONS[language].settings.searchSettings}
                aria-label={TRANSLATIONS[language].settings.searchAllSettings}
                onChange={event => setSearchQuery(event.target.value)}
                onContextMenu={inputMenu.onContextMenu}
                onKeyDown={event => {
                  if (event.key === 'Escape' && searchQuery) {
                    event.preventDefault();
                    event.stopPropagation();
                    setSearchQuery('');
                  }
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="settings-header-close"
                  aria-label={TRANSLATIONS[language].noteList.clearSearch}
                  onClick={() => { setSearchQuery(''); searchInputRef.current?.focus(); }}
                ><X size={12} /></button>
              )}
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
                    onClick={() => { setSearchQuery(''); setTab(item.id); }}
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
              {hasSavedChanges && (
                <div className="config-autosave-pill" aria-live="polite">
                  <span className="config-autosave-dot" aria-hidden="true" />
                  <span>{TRANSLATIONS[language].editor.saved}</span>
                </div>
              )}
              <button type="button" className="settings-nav-close" onClick={onClose}>
                <span>{TRANSLATIONS[language].lockScreen.close}</span>
                <EscHint />
              </button>
            </div>
          </aside>

          <div className="settings-content" ref={settingsContentRef}>
          {!searching && (
            <div className="settings-tab-intro">
              <h2 className="settings-tab-title">{getTabLabel(tab)}</h2>
              <p className="settings-tab-description">{tabDescriptions[tab]}</p>
            </div>
          )}
          <SettingsSearch query={searchQuery} optionContent={SettingsOptionCopy} emptyMessage={TRANSLATIONS[language].settings.noMatchingSettingsFound}>

          {/* ── GENERAL ── */}
          {(searching || tab === 'general') && (
            <SettingsSearchGroup label={getTabLabel('general')}>
            <div className="settings-card settings-general-card">
                <SettingsHeading icon={<SlidersHorizontal />}>
                  {TRANSLATIONS[language].settings.behavior}
                </SettingsHeading>
                <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, margin: '-4px 0 12px' }}>
                  {TRANSLATIONS[language].settings.behaviorDescription}
                </p>
                <div className="settings-general-stack" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {/* Language Selector Dropdown */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    background: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                    gap: 12
                  }}>
                    <SettingsOptionCopy icon={<Languages />}>
                      <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                        {TRANSLATIONS[language].settings.languageSelect}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {TRANSLATIONS[language].settings.selectYourPreferredLanguageForTheApplicationUI}
                      </span>
                    </SettingsOptionCopy>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, position: 'relative' }}>
                      <Languages size={15} style={{ color: 'var(--accent)', opacity: 0.8 }} />
                      <CustomSelect
                        value={language}
                        onChange={(val) => onLanguageChange(val as Language)}
                        options={[...LANGUAGE_OPTIONS]}
                        ariaLabel={TRANSLATIONS[language].settings.languageSelect}
                        shellStyle={{ width: 130 }}
                      />
                    </div>
                  </div>

                  {/* Welcome name */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    background: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                    gap: 16,
                  }}>
                    <SettingsOptionCopy icon={<Type />}>
                      <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                        {TRANSLATIONS[language].settings.greetingName}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {TRANSLATIONS[language].settings.usedToPersonalizeCyberNotesGreetings}
                      </span>
                    </SettingsOptionCopy>
                    <div style={{ flex: '0 0 auto', alignSelf: 'stretch', display: 'flex', alignItems: 'center', justifyContent: 'flex-start' }}>
                    <input
                      className="input"
                      value={displayName || ''}
                      onChange={event => { void onDisplayNameChange?.(event.target.value); }}
                      onContextMenu={inputMenu.onContextMenu}
                      placeholder={TRANSLATIONS[language].settings.yourName}
                      aria-label={TRANSLATIONS[language].settings.greetingName}
                      style={{
                        width: 180,
                        maxWidth: '100%',
                        height: 32,
                        minHeight: 32,
                        maxHeight: 32,
                        background: 'var(--bg-app)',
                        padding: '7px 10px',
                        fontSize: 12,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    />
                    </div>
                  </div>

                  <label style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    background: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                    cursor: 'pointer'
                  }} onClick={() => handleToggleTray(!closeToTray)}>
                    <SettingsOptionCopy icon={<Archive />}>
                      <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>{TRANSLATIONS[language].settings.closeToSystemTray}</span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{TRANSLATIONS[language].settings.pressingXKeepsTheAppActiveInThe}</span>
                    </SettingsOptionCopy>
                    <div className={`custom-switch ${closeToTray ? 'active' : ''}`} />
                  </label>

                  <label style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    background: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                    cursor: 'pointer'
                  }} onClick={() => handleToggleMinimizeToTray(!minimizeToTray)}>
                    <SettingsOptionCopy icon={<Minus />}>
                      <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>{TRANSLATIONS[language].settings.minimizeToSystemTray}</span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{TRANSLATIONS[language].settings.minimizingHidesTheAppFromTheTaskbar}</span>
                    </SettingsOptionCopy>
                    <div className={`custom-switch ${minimizeToTray ? 'active' : ''}`} />
                  </label>

                  <label style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    background: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                    cursor: 'pointer'
                  }} onClick={() => handleToggleSuitePromo(!showSuitePromo)}>
                    <SettingsOptionCopy icon={<Sparkles />}>
                      <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>{TRANSLATIONS[language].settings.suiteRecommendations}</span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{TRANSLATIONS[language].settings.aboutStripAndTrayMenuEntry}</span>
                    </SettingsOptionCopy>
                    <div className={`custom-switch ${showSuitePromo ? 'active' : ''}`} />
                  </label>

                  {(closeToTray || minimizeToTray) && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => onOpenTrayPin?.(false)}
                      style={{
                        padding: '9px 14px',
                        fontSize: 12,
                        gap: 8,
                        justifyContent: 'flex-start',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-surface)',
                      }}
                    >
                      <Pin size={14} style={{ color: 'var(--accent)' }} />
                      <span>{TRANSLATIONS[language].settings.keepVisibleInTheSystemTray}</span>
                    </button>
                  )}

                  <label style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    background: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                    cursor: 'pointer'
                  }} onClick={() => handleToggleAutoStart(!autoStart)}>
                    <SettingsOptionCopy icon={<Power />}>
                      <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>{TRANSLATIONS[language].settings.startWithWindows}</span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{TRANSLATIONS[language].settings.theAppStartsMinimizedToTrayOnSystem}</span>
                    </SettingsOptionCopy>
                    <div className={`custom-switch ${autoStart ? 'active' : ''}`} />
                  </label>

                  <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    gap: 16, padding: '12px 16px',
                    background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                  }}>
                    <SettingsOptionCopy icon={<Download />}>
                      <span id="notes-update-notifications-title" style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>{updateCopy.autoUpdates}</span>
                      <span id="notes-update-notifications-desc" style={{ fontSize: 11, color: 'var(--text-muted)' }}>{updateCopy.autoUpdatesHint}</span>
                    </SettingsOptionCopy>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={updateNotifications === true}
                      aria-labelledby="notes-update-notifications-title"
                      aria-describedby="notes-update-notifications-desc"
                      disabled={updateNotifications === null}
                      onClick={() => changeUpdateNotifications(!updateNotifications)}
                      className={`custom-switch ${updateNotifications ? 'active' : ''}`}
                    />
                  </div>

                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 16,
                    padding: '12px 16px',
                    background: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                  }}>
                    <SettingsOptionCopy icon={<ShieldCheck />}>
                      <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                        {TRANSLATIONS[language].settings.dismissedWarnings}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {TRANSLATIONS[language].settings.showDismissedConfirmationsAndTheCloseWindowChoice}
                      </span>
                    </SettingsOptionCopy>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={handleRestoreDismissedConfirmations}
                      disabled={dismissedConfirmationCount === 0}
                      style={{
                        gap: 7,
                        fontSize: 'calc(12px * var(--ui-scale))',
                        flexShrink: 0,
                        padding: '7px 11px',
                        border: restoreNoticesFeedback
                          ? '1px solid color-mix(in srgb, var(--success) 55%, transparent)'
                          : '1px solid var(--border)',
                        borderRadius: 'var(--radius-md)',
                        background: restoreNoticesFeedback
                          ? 'color-mix(in srgb, var(--success) 14%, transparent)'
                          : 'var(--bg-surface)',
                        color: restoreNoticesFeedback ? 'var(--success)' : undefined,
                        boxShadow: restoreNoticesFeedback
                          ? '0 0 12px color-mix(in srgb, var(--success) 30%, transparent)'
                          : undefined,
                      }}
                    >
                      {restoreNoticesFeedback ? <Check size={14} /> : <RotateCcw size={14} />}
                      {restoreNoticesFeedback
                        ? (TRANSLATIONS[language].settings.warningsRestored)
                        : (TRANSLATIONS[language].settings.restoreWarnings)}
                    </button>
                  </div>

                  <div style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'space-between',
                    gap: 16,
                    padding: '12px 16px',
                    background: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                  }}>
                    <SettingsOptionCopy icon={<Keyboard />}>
                      <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                        {TRANSLATIONS[language].settings.globalWindowShortcut}
                      </span>
                      <span style={{ fontSize: 11, color: hotkeyError ? 'var(--danger)' : 'var(--text-muted)' }}>
                        {hotkeyError ?? (TRANSLATIONS[language].settings.globalShortcutToShowHideCyberNotesClickTo)}
                      </span>
                    </SettingsOptionCopy>
                    <div className="settings-hotkey-controls" style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      <input
                        ref={hotkeyInputRef}
                        type="text"
                        readOnly
                        value={isCapturingHotkey ? (hotkeyPreview ?? '') : (toggleHotkey || '')}
                        placeholder={
                          isCapturingHotkey
                            ? (TRANSLATIONS[language].settings.pressKeys)
                            : (toggleHotkey ? toggleHotkey : (TRANSLATIONS[language].settings.disabled))
                        }
                        onClick={() => { setHotkeyError(null); setHotkeyPreview(null); setIsCapturingHotkey(true); }}
                        onKeyDown={handleHotkeyKeyDown}
                        onKeyUp={handleHotkeyKeyUp}
                        style={{
                          background: 'var(--bg-app)',
                          color: toggleHotkey ? 'var(--accent-light)' : 'var(--text-muted)',
                          border: isCapturingHotkey ? '1px solid var(--accent)' : '1px solid var(--border)',
                          padding: '6px 10px',
                          fontFamily: 'var(--font-mono)',
                          fontSize: 11.5,
                          fontWeight: 600,
                          minWidth: 120,
                          maxWidth: 160,
                          borderRadius: 'var(--radius-sm)',
                          cursor: 'pointer',
                          textAlign: 'center',
                          letterSpacing: '0.04em',
                          outline: 'none',
                          boxShadow: isCapturingHotkey ? '0 0 12px var(--accent-glow)' : 'none',
                          transition: 'all 0.15s ease',
                        }}
                      />
                      <Tooltip label={`${TRANSLATIONS[language].settings.restoreDefaultShortcut} (${DEFAULT_TOGGLE_HOTKEY})`} placement="top">
                        <button type="button" className="btn btn-ghost settings-hotkey-button" onClick={handleRestoreHotkey}
                          aria-label={TRANSLATIONS[language].settings.restoreDefaultShortcut}>
                          <RotateCcw size={14} aria-hidden="true" />
                        </button>
                      </Tooltip>
                      <Tooltip label={TRANSLATIONS[language].settings.clearShortcut} placement="top">
                        <button type="button" className="btn btn-ghost settings-hotkey-button" onClick={handleClearHotkey}
                          aria-label={TRANSLATIONS[language].settings.clearShortcut}>
                          <BrushCleaning size={14} aria-hidden="true" />
                        </button>
                      </Tooltip>
                    </div>
                  </div>

                  <label style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    background: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                    cursor: 'pointer'
                  }} onClick={() => onRememberLastNoteChange(!rememberLastNote)}>
                    <SettingsOptionCopy icon={<Rows3 />}>
                      <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>{TRANSLATIONS[language].settings.restoreLatestTabsSession}</span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{TRANSLATIONS[language].settings.theAppReopensWithAllYourTabsAnd}</span>
                    </SettingsOptionCopy>
                    <div className={`custom-switch ${rememberLastNote ? 'active' : ''}`} />
                  </label>

                  <label style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    background: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                    cursor: 'pointer'
                  }} onClick={() => onAutosaveEnabledChange(!autosaveEnabled)}>
                    <SettingsOptionCopy icon={<Save />}>
                      <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>{TRANSLATIONS[language].settings.autosave}</span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{TRANSLATIONS[language].settings.saveChangesAutomaticallyAsYouTypeIfDisabled}</span>
                    </SettingsOptionCopy>
                    <div 
                      className={`custom-switch ${autosaveEnabled ? 'active' : ''}`}
                    />
                  </label>

                </div>
            </div>
            <div className="settings-card">
              <SettingsHeading icon={<Keyboard />}>
                {TRANSLATIONS[language].shortcuts.title}
              </SettingsHeading>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, margin: '-4px 0 12px' }}>
                {TRANSLATIONS[language].shortcuts.settingsHint}
              </p>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => onOpenShortcuts?.(tab)}
                style={{ gap: 8, fontSize: 'calc(12.5px * var(--ui-scale))', justifyContent: 'flex-start', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}
              >
                <Keyboard size={14} />
                {TRANSLATIONS[language].shortcuts.openButton}
              </button>
            </div>
            <SettingsSearchItem searchText={TRANSLATIONS[language].settings.personalDictionarySpellCheckerWords}>
              <DictionaryWordsManager language={language} />
            </SettingsSearchItem>
            </SettingsSearchGroup>
          )}

          {/* ── APPEARANCE ── */}
          {(searching || tab === 'appearance') && (
            <SettingsSearchGroup label={getTabLabel('appearance')}>
            <div className="settings-card settings-theme-card">
                <h3 className="settings-theme-heading">{TRANSLATIONS[language].onboarding.theme}</h3>
                <div className="settings-theme-grid" role="radiogroup" aria-label={TRANSLATIONS[language].onboarding.theme}>
                  {THEMES.map((theme) => {
                    const isCurrent = currentTheme === theme.id;
                    const palette = getThemeVars(theme.id, colorIntensity, accent);
                    const index = THEMES.findIndex((entry) => entry.id === theme.id);
                    const themeName = (TRANSLATIONS[language].settings.themeNames as Record<string, string>)[theme.id] || theme.name;
                    const description = (TRANSLATIONS[language].settings.themeDescriptions as Record<string, string>)[theme.id] || '';
                    return (
                      <button type="button" key={theme.id} role="radio" aria-checked={isCurrent}
                        aria-labelledby={`settings-theme-${theme.id}`} aria-describedby={`settings-theme-${theme.id}-desc`}
                        tabIndex={isCurrent ? 0 : -1}
                        className={`settings-theme-option${isCurrent ? ' is-active' : ''}`}
                        onClick={() => onThemeChange(theme.id)}
                        onKeyDown={event => {
                          const direction = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0;
                          if (!direction && event.key !== 'Home' && event.key !== 'End') return;
                          event.preventDefault();
                          const next = event.key === 'Home' ? 0 : event.key === 'End' ? THEMES.length - 1 : (index + direction + THEMES.length) % THEMES.length;
                          onThemeChange(THEMES[next].id);
                          event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
                        }}>
                        <span className="settings-theme-preview" aria-hidden="true"
                          style={{ background: palette['--bg-app'], borderColor: palette['--border'], color: palette['--accent'] }}>
                          <i style={{ background: theme.vars['--bg-surface'] }} />
                          <i style={theme.id === 'light' ? { background: '#bac3d2' } : undefined} />
                          <i />
                        </span>
                        <span className="settings-theme-name" id={`settings-theme-${theme.id}`}>{themeName}</span>
                        <span className="settings-theme-desc" id={`settings-theme-${theme.id}-desc`}>{description}</span>
                      </button>
                    );
                  })}
                </div>
            </div>

            <div className="settings-card">
              <SettingsHeading icon={<Palette />}>{TRANSLATIONS[language].settings.accent}</SettingsHeading>
              <p className="settings-accent-description">{TRANSLATIONS[language].settings.accentDescription}</p>
              <div className="settings-accent-options" role="group" aria-label={TRANSLATIONS[language].settings.accent}>
                {ACCENTS.map(option => (
                  <button type="button" key={option.id} className="settings-accent-option"
                    aria-pressed={accent === option.id}
                    onClick={() => onAccentChange?.(option.id)}>
                    <span className="settings-accent-swatch" style={{ background: option.color }} aria-hidden="true">
                      {accent === option.id && <Check size={14} />}
                    </span>
                    <span>{TRANSLATIONS[language].settings.accentNames[option.id]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="settings-card">
                <SettingsHeading icon={<Droplets />}>
                  {TRANSLATIONS[language].settings.intensity}
                </SettingsHeading>
                <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, margin: '-4px 0 12px' }}>
                  {TRANSLATIONS[language].settings.intensityDescription}
                </p>
              <div style={{
                opacity: isColorfulTheme(currentTheme) ? 1 : 0.4,
                pointerEvents: isColorfulTheme(currentTheme) ? 'auto' : 'none',
                transition: 'opacity var(--transition)',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>{TRANSLATIONS[language].settings.intensity2}</span>
                  <span style={{ fontSize: 13, color: 'var(--accent-light)', fontWeight: 700, background: 'var(--accent-dim)', padding: '2px 8px', borderRadius: 4 }}>
                    {colorIntensity}%
                  </span>
                </div>
                <input 
                  type="range" className="cfg-range" min="0" max="100" step="5" 
                  value={colorIntensity}
                  onChange={(e) => onIntensityChange(parseInt(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--accent)' }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                  <span>{TRANSLATIONS[language].settings.intensitySoft}</span>
                  <span>{TRANSLATIONS[language].settings.vibrant}</span>
                </div>
                {!isColorfulTheme(currentTheme) && (
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8, fontStyle: 'italic' }}>
                    {fill(TRANSLATIONS[language].settings.notApplicableFor, {
                      theme: (TRANSLATIONS[language].settings.themeNames as Record<string, string>)[currentTheme],
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="settings-card">
                <SettingsHeading icon={<Image />}>
                  {TRANSLATIONS[language].settings.customBg}
                </SettingsHeading>
                <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, margin: '-4px 0 12px' }}>
                  {TRANSLATIONS[language].settings.customBgDescription}
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                    <div style={{
                      width: 80,
                      height: 50,
                      borderRadius: 8,
                      background: bgImage ? `url("${bgImage}")` : 'var(--bg-surface)',
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      border: '1px solid var(--border)',
                      flexShrink: 0
                    }} />
                    <div className="settings-row-actions" style={{ flex: 1, display: 'flex', gap: 8 }}>
                      <button 
                        className="btn btn-primary" 
                        style={{ flex: 1, fontSize: 12 }}
                        onClick={async () => {
                          const url = await window.cyberNotesAPI.selectAndSaveImage();
                          if (url) onBgImageChange(url);
                        }}
                      >
                        {TRANSLATIONS[language].settings.changeImage2}
                      </button>
                      {bgImage && (
                        <button 
                          className="btn btn-danger" 
                          style={{ padding: '8px 12px' }}
                          onClick={() => onBgImageChange(null)}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                        <span style={{ color: 'var(--text-primary)' }}>{TRANSLATIONS[language].settings.glassBlurEffect}</span>
                        <span style={{ color: 'var(--accent-light)' }}>{glassBlur}px</span>
                      </div>
                      <input 
                        type="range" className="cfg-range" min="0" max="40" step="1" 
                        value={glassBlur} onChange={(e) => onBlurChange(parseInt(e.target.value))}
                        style={{ width: '100%', accentColor: 'var(--accent)' }}
                      />
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                        <span style={{ color: 'var(--text-primary)' }}>{TRANSLATIONS[language].settings.opacityOverlay}</span>
                        <span style={{ color: 'var(--accent-light)' }}>{Math.round(bgOpacity * 100)}%</span>
                      </div>
                      <input 
                        type="range" className="cfg-range" min="0" max="0.95" step="0.05" 
                        value={bgOpacity} onChange={(e) => onOpacityChange(parseFloat(e.target.value))}
                        style={{ width: '100%', accentColor: 'var(--accent)' }}
                      />
                    </div>
                  </div>
                </div>
            </div>

            <div className="settings-card settings-editor-card">
              <SettingsHeading icon={<PanelLeft />}>
                {TRANSLATIONS[language].settings.editor}
              </SettingsHeading>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, margin: '-4px 0 12px' }}>
                {TRANSLATIONS[language].settings.editorDescription}
              </p>
              <div className="settings-option-stack">
                <div className="settings-option-row">
                  <SettingsOptionCopy icon={<PanelLeft />}>
                    <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                      {TRANSLATIONS[language].settings.tabWidth}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {TRANSLATIONS[language].settings.chooseTheHorizontalSizeOfTabsInThe}
                    </span>
                  </SettingsOptionCopy>
                  <CustomSelect
                    value={tabsWidthMode}
                    onChange={(val) => onTabsWidthModeChange(val as 'normal' | 'wide')}
                    options={[
                      { value: 'normal', label: TRANSLATIONS[language].settings.normal },
                      { value: 'wide', label: TRANSLATIONS[language].settings.wide30 },
                    ]}
                    ariaLabel={TRANSLATIONS[language].settings.tabWidth}
                    className="settings-option-select"
                  />
                </div>

                <label className="settings-option-row" onClick={() => onTabsMarqueeEnabledChange?.(!tabsMarqueeEnabled)}>
                  <SettingsOptionCopy icon={<Rows3 />}>
                    <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                      {TRANSLATIONS[language].settings.tabTitleMarquee}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {TRANSLATIONS[language].settings.scrollLongTabTitlesOnHover}
                    </span>
                  </SettingsOptionCopy>
                  <div className={`custom-switch ${tabsMarqueeEnabled ? 'active' : ''}`} />
                </label>

                <label className="settings-option-row" onClick={() => onShowLineCounterChange(!showLineCounter)}>
                  <SettingsOptionCopy icon={<Rows3 />}>
                    <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                      {TRANSLATIONS[language].settings.showLineCounter2}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {TRANSLATIONS[language].settings.displayCurrentLineAndColumnInTheEditor}
                    </span>
                  </SettingsOptionCopy>
                  <div className={`custom-switch ${showLineCounter ? 'active' : ''}`} />
                </label>

                <label className="settings-option-row" onClick={() => onShowLineGutterChange(!showLineGutter)}>
                  <SettingsOptionCopy icon={<Hash />}>
                    <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                      {TRANSLATIONS[language].settings.lineNumbersGutter}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {TRANSLATIONS[language].settings.showLineNumbersOnTheLeftSideOf}
                    </span>
                  </SettingsOptionCopy>
                  <div className={`custom-switch ${showLineGutter ? 'active' : ''}`} />
                </label>

                <label className="settings-option-row" onClick={() => onShowWrapGuidesChange(!showWrapGuides)}>
                  <SettingsOptionCopy icon={<WrapText />}>
                    <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                      {TRANSLATIONS[language].settings.wrappedLineGuides}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {TRANSLATIONS[language].settings.markWrappedContinuationRowsInTheGutter}
                    </span>
                  </SettingsOptionCopy>
                  <div className={`custom-switch ${showWrapGuides ? 'active' : ''}`} />
                </label>

                <label className="settings-option-row" onClick={() => onShowMinimapChange(!showMinimap)}>
                  <SettingsOptionCopy icon={<Map />}>
                    <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                      {TRANSLATIONS[language].settings.minimap}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {TRANSLATIONS[language].settings.showADocumentMinimapForQuickNavigation}
                    </span>
                  </SettingsOptionCopy>
                  <div className={`custom-switch ${showMinimap ? 'active' : ''}`} />
                </label>

                <label className="settings-option-row" onClick={() => onShowWordCounterChange(!showWordCounter)}>
                  <SettingsOptionCopy icon={<Hash />}>
                    <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                      {TRANSLATIONS[language].settings.wordCounter}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {TRANSLATIONS[language].settings.showWordsCharactersAndReadingTimeInThe}
                    </span>
                  </SettingsOptionCopy>
                  <div className={`custom-switch ${showWordCounter ? 'active' : ''}`} />
                </label>

                <label className="settings-option-row" onClick={() => onShowKeyboardIndicatorsChange(!showKeyboardIndicators)}>
                  <SettingsOptionCopy icon={<Keyboard />}>
                    <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                      {TRANSLATIONS[language].settings.keyboardIndicators}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {TRANSLATIONS[language].settings.showCAPSNUMAndINSInTheEditor}
                    </span>
                  </SettingsOptionCopy>
                  <div className={`custom-switch ${showKeyboardIndicators ? 'active' : ''}`} />
                </label>

                <button type="button" role="switch" aria-checked={showFloatingToolbar} className="settings-option-row settings-toolbar-switch" onClick={() => onShowFloatingToolbarChange(!showFloatingToolbar)}>
                  <SettingsOptionCopy icon={<Sparkles />}>
                    <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                      {TRANSLATIONS[language].settings.floatingTextToolbar}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {TRANSLATIONS[language].settings.showTheMiniToolbarWhenSelectingTextIn}
                    </span>
                  </SettingsOptionCopy>
                  <div className={`custom-switch ${showFloatingToolbar ? 'active' : ''}`} />
                </button>
                <button type="button" role="switch" aria-checked={showImageToolbar} className="settings-option-row settings-toolbar-switch" onClick={() => onShowImageToolbarChange(!showImageToolbar)}>
                  <SettingsOptionCopy icon={<Image />}>
                    <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                      {TRANSLATIONS[language].settings.imageToolbar}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {TRANSLATIONS[language].settings.showAlignmentAndSizeControlsWhenSelectingAn}
                    </span>
                  </SettingsOptionCopy>
                  <div className={`custom-switch ${showImageToolbar ? 'active' : ''}`} />
                </button>
                <button type="button" role="switch" aria-checked={showTableToolbar} className="settings-option-row settings-toolbar-switch" onClick={() => onShowTableToolbarChange(!showTableToolbar)}>
                  <SettingsOptionCopy icon={<LayoutGrid />}>
                    <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                      {TRANSLATIONS[language].settings.tableToolbar}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {TRANSLATIONS[language].settings.showRowColumnAndHeaderControlsWhenEditing}
                    </span>
                  </SettingsOptionCopy>
                  <div className={`custom-switch ${showTableToolbar ? 'active' : ''}`} />
                </button>
              </div>
            </div>

            <div className="settings-card settings-toolbar-card">
              <SettingsHeading icon={<SlidersHorizontal />}>
                {TRANSLATIONS[language].settings.toolbar}
              </SettingsHeading>
              <p className="settings-toolbar-help">{TRANSLATIONS[language].settings.checkTheButtonsYouWantInTheToolbar}</p>
              {(() => {
                const hidden = new Set(hiddenToolbarIds.filter((id): id is ToolbarItemDef['id'] => TOOLBAR_ITEMS.some(item => item.id === id)));
                const groups: { key: keyof typeof TRANSLATIONS.en.settings.toolbarGroups; ids: ToolbarItemDef['id'][] }[] = [
                  { key: 'editing', ids: ['undo', 'redo', 'copy', 'paste', 'find'] },
                  { key: 'text', ids: ['fontFamily', 'fontSize', 'changeCase', 'clearFormat'] },
                  { key: 'formatting', ids: ['bold', 'italic', 'underline', 'strike', 'highlight', 'h1', 'h2'] },
                  { key: 'listsAndAlignment', ids: ['bullet', 'ordered', 'alignLeft', 'alignCenter', 'alignRight', 'alignJustify'] },
                  { key: 'blocks', ids: ['quote', 'code'] },
                  { key: 'insert', ids: ['link', 'image', 'table', 'video', 'characters', 'emojis'] },
                ];
                return <>
                  <div className="settings-toolbar-summary">
                    <span role="status">{fill(TRANSLATIONS[language].settings.inToolbarSizeInMoreValue2, { size: TOOLBAR_ITEMS.length - hidden.size, value2: hidden.size })}</span>
                    <button type="button" className="btn btn-ghost" disabled={!hidden.size} onClick={() => onHiddenToolbarIdsChange([])}>
                      <RotateCcw size={13} />{TRANSLATIONS[language].settings.showAll}
                    </button>
                  </div>
                  <div className="settings-toolbar-groups">
                    {groups.map(group => <fieldset key={group.key}>
                      <legend>{TRANSLATIONS[language].settings.toolbarGroups[group.key]}</legend>
                      {group.ids.map(id => {
                        const item = TOOLBAR_ITEMS.find(entry => entry.id === id)!;
                        const Icon = item.icon;
                        return <label key={id} className="settings-toolbar-item">
                          <input type="checkbox" checked={!hidden.has(id)} onChange={event => onHiddenToolbarIdsChange(event.target.checked
                            ? hiddenToolbarIds.filter(value => value !== id) : [...hiddenToolbarIds, id])} />
                          <Icon size={15} aria-hidden="true" />
                          <span>{toolbarLabel(item.id, language)}</span>
                        </label>;
                      })}
                    </fieldset>)}
                  </div>
                </>;
              })()}
            </div>

            <div className="settings-card">
              <SettingsHeading icon={<Type />}>
                {TRANSLATIONS[language].settings.editorTypography}
              </SettingsHeading>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, margin: '-4px 0 12px' }}>
                {TRANSLATIONS[language].settings.baseFontForTheWholeEditorAppliesTo}
              </p>
              {(() => {
                const activeFont = EDITOR_FONTS.find(f => f.id === (editorFont || DEFAULT_EDITOR_FONT)) || EDITOR_FONTS[0];
                return (
                  <>
                    <div role="radiogroup" aria-label={TRANSLATIONS[language].settings.editorTypography} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {EDITOR_FONTS.map(font => {
                        const isCurrent = (editorFont || DEFAULT_EDITOR_FONT) === font.id;
                        const fontName = (TRANSLATIONS[language].settings.fontNames as Record<string,string>)[font.id] || font.name;
                        const categoryLabel = (TRANSLATIONS[language].settings.fontCategories as Record<string,string>)[font.id] || '';

                        return (
                          <button
                            key={font.id}
                            type="button"
                            role="radio"
                            className="settings-font-option"
                            aria-checked={isCurrent}
                            onClick={() => onEditorFontChange?.(font.id)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 10,
                              width: '100%',
                              padding: '8px 12px',
                              borderRadius: 'var(--radius-md)',
                              border: isCurrent ? '1px solid var(--accent)' : '1px solid var(--border)',
                              background: isCurrent ? 'var(--accent-dim)' : 'var(--bg-surface)',
                              boxShadow: isCurrent ? '0 0 10px var(--accent-glow)' : 'none',
                              cursor: 'pointer',
                              textAlign: 'left',
                              transition: 'all var(--transition)',
                            }}
                          >
                            <span
                              aria-hidden="true"
                              style={{
                                width: 8,
                                height: 8,
                                flexShrink: 0,
                                borderRadius: '50%',
                                background: isCurrent ? 'var(--accent-light)' : 'transparent',
                                border: isCurrent ? 'none' : '1px solid var(--text-muted)',
                                boxShadow: isCurrent ? '0 0 6px var(--accent-glow)' : 'none',
                              }}
                            />
                            <span className="settings-font-name" style={{
                              flex: 1,
                              minWidth: 0,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              fontFamily: font.family,
                              fontSize: 14,
                              fontWeight: 600,
                              color: 'var(--text-primary)',
                            }}>
                              {fontName}
                            </span>
                            <span style={{
                              flexShrink: 0,
                              fontSize: 10,
                              fontWeight: 700,
                              padding: '1px 6px',
                              borderRadius: 4,
                              background: isCurrent ? 'var(--accent)' : 'rgba(255, 255, 255, 0.08)',
                              color: isCurrent ? 'var(--text-on-accent)' : 'var(--text-muted)',
                              textTransform: 'uppercase',
                              letterSpacing: '0.04em',
                            }}>
                              {categoryLabel}
                            </span>
                            <span style={{ flexShrink: 0, fontSize: 11, color: isCurrent ? 'var(--accent-light)' : 'var(--text-muted)' }}>
                              {isCurrent ? (TRANSLATIONS[language].settings.active2) : (TRANSLATIONS[language].settings.select)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <div style={{
                      marginTop: 10,
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border)',
                      background: 'var(--inset-bg, rgba(0, 0, 0, 0.25))',
                    }}>
                      <div style={{
                        fontFamily: activeFont.family,
                        fontSize: 16,
                        color: 'var(--text-primary)',
                      }}>
                        {activeFont.sample}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.4, marginTop: 6 }}>
                        {(TRANSLATIONS[language].settings.fontDescriptions as Record<string,string>)[activeFont.id] || ''}
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
            </SettingsSearchGroup>
          )}

          {/* ── NOTAS FLOTANTES / FLOATING NOTES ── */}
          {(searching || tab === 'floating') && (
            <SettingsSearchGroup label={getTabLabel('floating')}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Card 1: Comportamiento / Behavior */}
                <div className="settings-card settings-floating-card">
                  <SettingsHeading icon={<StickyNote />}>
                    {TRANSLATIONS[language].settings.floatingNotesBehavior}
                  </SettingsHeading>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, margin: '-4px 0 12px' }}>
                    {TRANSLATIONS[language].settings.floatingNotesBehaviorDescription}
                  </p>
                  <div className="settings-option-stack">
                    <label className="settings-option-row" onClick={() => handleToggleStickyRestore(!stickyRestoreOnStartup)}>
                      <SettingsOptionCopy icon={<History />}>
                        <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                          {TRANSLATIONS[language].settings.stickyRestoreOnStartup}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {TRANSLATIONS[language].settings.reopensActiveDesktopFloatingNotesWhenCyberNotesStarts}
                        </span>
                      </SettingsOptionCopy>
                      <div className={`custom-switch ${stickyRestoreOnStartup ? 'active' : ''}`} />
                    </label>

                    <label className="settings-option-row" onClick={() => handleToggleStickySkipTaskbar(!stickySkipTaskbar)}>
                      <SettingsOptionCopy icon={<LayoutGrid />}>
                        <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                          {TRANSLATIONS[language].settings.stickySkipTaskbar}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {TRANSLATIONS[language].settings.stickySkipTaskbarDesc}
                        </span>
                      </SettingsOptionCopy>
                      <div className={`custom-switch ${stickySkipTaskbar ? 'active' : ''}`} />
                    </label>

                    <div className="settings-option-row">
                      <SettingsOptionCopy icon={<ShieldCheck />}>
                        <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                          {TRANSLATIONS[language].settings.stickyLockAction}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {TRANSLATIONS[language].settings.chooseWhetherNotesAreHiddenOrRemainVisible}
                        </span>
                      </SettingsOptionCopy>
                      <CustomSelect
                        value={stickyLockAction}
                        onChange={(val) => handleChangeStickyLockAction(val as 'hide' | 'shield')}
                        options={[
                          { value: 'hide', label: TRANSLATIONS[language].settings.hideWhileLocked },
                          { value: 'shield', label: TRANSLATIONS[language].settings.keepVisibleWithAnOpaqueBlurredLayer },
                        ]}
                        ariaLabel={TRANSLATIONS[language].settings.stickyLockAction}
                        className="settings-option-select"
                      />
                    </div>

                    {/* Global floating notes shortcut */}
                    <div className="settings-option-row" style={{ alignItems: 'center' }}>
                      <SettingsOptionCopy icon={<Keyboard />}>
                        <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                          {TRANSLATIONS[language].settings.globalFloatingNotesShortcut}
                        </span>
                        <span style={{ fontSize: 11, color: stickyHotkeyError ? 'var(--danger)' : 'var(--text-muted)' }}>
                          {stickyHotkeyError ?? (TRANSLATIONS[language].settings.globalShortcutToShowHideAllActiveFloating)}
                        </span>
                      </SettingsOptionCopy>
                      <div className="settings-hotkey-controls" style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                        <input
                          ref={stickyHotkeyInputRef}
                          type="text"
                          readOnly
                          value={isCapturingStickyHotkey ? (stickyHotkeyPreview ?? '') : (stickyToggleHotkey || '')}
                          placeholder={
                            isCapturingStickyHotkey
                              ? (TRANSLATIONS[language].settings.pressKeys)
                              : (stickyToggleHotkey ? stickyToggleHotkey : (TRANSLATIONS[language].settings.disabled))
                          }
                          onClick={() => { setStickyHotkeyError(null); setStickyHotkeyPreview(null); setIsCapturingStickyHotkey(true); }}
                          onKeyDown={handleStickyHotkeyKeyDown}
                          onKeyUp={handleStickyHotkeyKeyUp}
                          style={{
                            background: 'var(--bg-app)',
                            color: stickyToggleHotkey ? 'var(--accent-light)' : 'var(--text-muted)',
                            border: isCapturingStickyHotkey ? '1px solid var(--accent)' : '1px solid var(--border)',
                            padding: '6px 10px',
                            fontFamily: 'var(--font-mono)',
                            fontSize: 11.5,
                            fontWeight: 600,
                            minWidth: 120,
                            maxWidth: 160,
                            borderRadius: 'var(--radius-sm)',
                            cursor: 'pointer',
                            textAlign: 'center',
                            letterSpacing: '0.04em',
                            outline: 'none',
                            boxShadow: isCapturingStickyHotkey ? '0 0 12px var(--accent-glow)' : 'none',
                            transition: 'all 0.15s ease',
                          }}
                        />
                        <Tooltip label={`${TRANSLATIONS[language].settings.restoreDefaultShortcut} (${DEFAULT_STICKY_TOGGLE_HOTKEY})`} placement="top">
                          <button type="button" className="btn btn-ghost settings-hotkey-button" onClick={handleRestoreStickyHotkey}
                            aria-label={TRANSLATIONS[language].settings.restoreDefaultShortcut}>
                            <RotateCcw size={14} aria-hidden="true" />
                          </button>
                        </Tooltip>
                        <Tooltip label={TRANSLATIONS[language].settings.clearShortcut} placement="top">
                          <button type="button" className="btn btn-ghost settings-hotkey-button" onClick={handleClearStickyHotkey}
                            aria-label={TRANSLATIONS[language].settings.clearShortcut}>
                            <BrushCleaning size={14} aria-hidden="true" />
                          </button>
                        </Tooltip>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card 2: Valores predeterminados / Defaults for new notes */}
                <div className="settings-card">
                  <SettingsHeading icon={<Sparkles />}>
                    {TRANSLATIONS[language].settings.defaultsForNewNotes}
                  </SettingsHeading>
                  <p className="setting-desc" style={{ marginBottom: 16 }}>
                    {TRANSLATIONS[language].settings.configureTheInitialAppearanceAndBehaviorForNewly}
                  </p>
                  <div className="settings-option-stack">
                    {/* Default Color */}
                    <div className="settings-option-row">
                      <SettingsOptionCopy icon={<Palette />}>
                        <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                          {TRANSLATIONS[language].settings.stickyDefaultColor}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {TRANSLATIONS[language].settings.stickyDefaultColorDesc}
                        </span>
                      </SettingsOptionCopy>
                      <CustomSelect
                        value={stickyDefaultColor}
                        onChange={(val) => handleChangeStickyDefaultColor(val)}
                        options={[
                          {
                            value: 'random',
                            label: TRANSLATIONS[language].settings.stickyColorRandom,
                            icon: <span style={{ fontSize: 13, lineHeight: 1 }}>🎲</span>,
                          },
                          {
                            value: 'cyber-yellow',
                            label: TRANSLATIONS[language].editor.stickyColors.yellow,
                            icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS['cyber-yellow'], boxShadow: `0 0 5px ${STICKY_ACCENTS['cyber-yellow']}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                          },
                          {
                            value: 'neon-cyan',
                            label: TRANSLATIONS[language].editor.stickyColors.cyan,
                            icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS['neon-cyan'], boxShadow: `0 0 5px ${STICKY_ACCENTS['neon-cyan']}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                          },
                          {
                            value: 'matrix-green',
                            label: TRANSLATIONS[language].editor.stickyColors.green,
                            icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS['matrix-green'], boxShadow: `0 0 5px ${STICKY_ACCENTS['matrix-green']}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                          },
                          {
                            value: 'midnight-purple',
                            label: TRANSLATIONS[language].editor.stickyColors.purple,
                            icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS['midnight-purple'], boxShadow: `0 0 5px ${STICKY_ACCENTS['midnight-purple']}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                          },
                          {
                            value: 'cyber-pink',
                            label: TRANSLATIONS[language].editor.stickyColors.pink,
                            icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS['cyber-pink'], boxShadow: `0 0 5px ${STICKY_ACCENTS['cyber-pink']}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                          },
                          {
                            value: 'graphite',
                            label: TRANSLATIONS[language].editor.stickyColors.dark,
                            icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS.graphite, boxShadow: `0 0 5px ${STICKY_ACCENTS.graphite}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                          },
                          {
                            value: 'electric-blue',
                            label: TRANSLATIONS[language].editor.stickyColors.blue,
                            icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS['electric-blue'], boxShadow: `0 0 5px ${STICKY_ACCENTS['electric-blue']}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                          },
                          {
                            value: 'cyber-orange',
                            label: TRANSLATIONS[language].editor.stickyColors.orange,
                            icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS['cyber-orange'], boxShadow: `0 0 5px ${STICKY_ACCENTS['cyber-orange']}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                          },
                          {
                            value: 'acid-lime',
                            label: TRANSLATIONS[language].editor.stickyColors.lime,
                            icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS['acid-lime'], boxShadow: `0 0 5px ${STICKY_ACCENTS['acid-lime']}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                          },
                          {
                            value: 'cyber-red',
                            label: TRANSLATIONS[language].editor.stickyColors.red,
                            icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS['cyber-red'], boxShadow: `0 0 5px ${STICKY_ACCENTS['cyber-red']}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                          },
                        ]}
                        ariaLabel={TRANSLATIONS[language].settings.stickyDefaultColor}
                        className="settings-option-select"
                      />
                    </div>

                    {/* Default Opacity */}
                    <div className="settings-option-row">
                      <SettingsOptionCopy icon={<Droplets />}>
                        <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                          {TRANSLATIONS[language].settings.stickyDefaultOpacity}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {TRANSLATIONS[language].settings.stickyDefaultOpacityDesc}
                        </span>
                      </SettingsOptionCopy>
                      <CustomSelect
                        value={String(stickyDefaultOpacity)}
                        onChange={(val) => handleChangeStickyDefaultOpacity(Number(val))}
                        options={[
                          { value: '1', label: `100% (${TRANSLATIONS[language].settings.opaqueDefault})` },
                          { value: '0.9', label: '90%' },
                          { value: '0.8', label: '80%' },
                          { value: '0.7', label: '70%' },
                          { value: '0.6', label: `60% (${TRANSLATIONS[language].settings.maxTransparency})` },
                        ]}
                        ariaLabel={TRANSLATIONS[language].settings.stickyDefaultOpacity}
                        className="settings-option-select"
                      />
                    </div>

                    {/* Always on top by default */}
                    <label className="settings-option-row" onClick={() => handleToggleStickyDefaultPinned(!stickyDefaultPinned)}>
                      <SettingsOptionCopy icon={<Pin />}>
                        <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                          {TRANSLATIONS[language].settings.stickyDefaultPinned}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {TRANSLATIONS[language].settings.stickyDefaultPinnedDesc}
                        </span>
                      </SettingsOptionCopy>
                      <div className={`custom-switch ${stickyDefaultPinned ? 'active' : ''}`} />
                    </label>

                    {/* Default Zoom */}
                    <div className="settings-option-row">
                      <SettingsOptionCopy icon={<SlidersHorizontal />}>
                        <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                          {TRANSLATIONS[language].settings.stickyDefaultZoom}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {TRANSLATIONS[language].settings.stickyDefaultZoomDesc}
                        </span>
                      </SettingsOptionCopy>
                      <CustomSelect
                        value={String(stickyDefaultZoom)}
                        onChange={(val) => handleChangeStickyDefaultZoom(Number(val))}
                        options={[
                          { value: '0.9', label: '90%' },
                          { value: '1', label: `100% (${TRANSLATIONS[language].settings.normalDefault})` },
                          { value: '1.1', label: '110%' },
                          { value: '1.2', label: '120%' },
                          { value: '1.3', label: '130%' },
                        ]}
                        ariaLabel={TRANSLATIONS[language].settings.stickyDefaultZoom}
                        className="settings-option-select"
                      />
                    </div>

                    {/* Default Window Size */}
                    <div className="settings-option-row">
                      <SettingsOptionCopy icon={<Maximize2 />}>
                        <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                          {TRANSLATIONS[language].settings.stickyDefaultSize}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {TRANSLATIONS[language].settings.stickyDefaultSizeDesc}
                        </span>
                      </SettingsOptionCopy>
                      <CustomSelect
                        value={stickyDefaultSize}
                        onChange={(val) => handleChangeStickyDefaultSize(val)}
                        options={[
                          { value: 'compact', label: TRANSLATIONS[language].settings.stickySizeCompact },
                          { value: 'standard', label: TRANSLATIONS[language].settings.standard320360Default },
                          { value: 'large', label: TRANSLATIONS[language].settings.stickySizeLarge },
                        ]}
                        ariaLabel={TRANSLATIONS[language].settings.stickyDefaultSize}
                        className="settings-option-select"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </SettingsSearchGroup>
          )}

          {/* ── TECLAS DE BLOQUEO / LOCK KEYS ── */}
          {(searching || tab === 'lockKeys') && (
            <SettingsSearchGroup label={getTabLabel('lockKeys')}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Card: auto-unlock Caps Lock */}
                <div
                  className={`settings-card settings-lock-keys-card${highlightedSetting === 'auto-unlock-caps-lock' ? ' settings-target-highlight' : ''}`}
                  data-setting-id="auto-unlock-caps-lock"
                >
                  <SettingsHeading icon={<Keyboard />}>
                    {TRANSLATIONS[language].settings.lockKeysAutoUnlockTitle}
                  </SettingsHeading>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, margin: '-4px 0 12px' }}>
                    {TRANSLATIONS[language].settings.lockKeysAutoUnlockDescription}
                  </p>
                  <div className="settings-option-stack">
                    <label
                      className="settings-option-row"
                      style={{ cursor: 'pointer' }}
                      onClick={() => onAutoUnlockCapsLockChange(!autoUnlockCapsLock)}
                    >
                      <SettingsOptionCopy icon={<Keyboard />}>
                        <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                          {TRANSLATIONS[language].settings.autoUnlockCapsLockOnInactivity}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {TRANSLATIONS[language].settings.physicallyTurnsOffCapsLockAfterAConfigurable}
                        </span>
                      </SettingsOptionCopy>
                      <div className={`custom-switch ${autoUnlockCapsLock ? 'active' : ''}`} />
                    </label>

                    {autoUnlockCapsLock && (
                      <div className="settings-option-row">
                        <SettingsOptionCopy icon={<Clock3 />}>
                          <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                            {TRANSLATIONS[language].settings.inactivityTimeout}
                          </span>
                        </SettingsOptionCopy>
                        <div className="settings-lock-keys-timeout">
                          <input
                            type="range"
                            className="cfg-range"
                            min="0"
                            max="16"
                            step="1"
                            value={(() => {
                              const CAPS_LOCK_STEPS = [5, 10, 15, 30, 45, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400];
                              const idx = CAPS_LOCK_STEPS.indexOf(autoUnlockCapsLockTimeout);
                              return idx !== -1 ? idx : 6;
                            })()}
                            onChange={(e) => {
                              const CAPS_LOCK_STEPS = [5, 10, 15, 30, 45, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400];
                              const idx = parseInt(e.target.value);
                              onAutoUnlockCapsLockTimeoutChange(CAPS_LOCK_STEPS[idx]);
                            }}
                            aria-label={TRANSLATIONS[language].settings.inactivityTimeout}
                            style={{ flex: '1 1 auto', minWidth: 0, accentColor: 'var(--accent)', cursor: 'pointer' }}
                          />
                          <span className="settings-lock-keys-timeout-value">
                            {(() => {
                              const CAPS_LOCK_STEPS = [5, 10, 15, 30, 45, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400];
                              // Relative units are the same in every language.
                              const CAPS_LOCK_LABELS = ['5s', '10s', '15s', '30s', '45s', '1m', '2m', '5m', '10m', '15m', '30m', '1h', '2h', '3h', '6h', '12h', '24h'];
                              const idx = CAPS_LOCK_STEPS.indexOf(autoUnlockCapsLockTimeout);
                              return idx !== -1 ? CAPS_LOCK_LABELS[idx] : '2m';
                            })()}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Card: notified keys (shared by the toast and the sound) */}
                <div
                  className={`settings-card settings-lock-keys-card${highlightedSetting === 'lock-keys-keys' ? ' settings-target-highlight' : ''}`}
                  data-setting-id="lock-keys-keys"
                >
                  <SettingsHeading icon={<Keyboard />}>
                    {TRANSLATIONS[language].settings.lockToastKeys}
                  </SettingsHeading>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, margin: '-4px 0 12px' }}>
                    {TRANSLATIONS[language].settings.lockToastKeysDescription}
                  </p>
                  <div className="settings-option-stack">
                    <div className="settings-option-row">
                      <SettingsOptionCopy icon={<Keyboard />}>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {TRANSLATIONS[language].settings.lockToastKeysDesc}
                        </span>
                      </SettingsOptionCopy>
                      <div
                        className="settings-lock-key-group"
                        role="group"
                        aria-label={TRANSLATIONS[language].settings.lockToastKeys}
                      >
                        {LOCK_KEY_IDS.map(key => {
                          const keyLabel = key === 'caps'
                            ? TRANSLATIONS[language].settings.lockToastKeyCaps
                            : key === 'num'
                              ? TRANSLATIONS[language].settings.lockToastKeyNum
                              : key === 'scroll'
                                ? TRANSLATIONS[language].settings.lockToastKeyScroll
                                : TRANSLATIONS[language].settings.lockToastKeyInsert;
                          const active = lockToast.keys.includes(key);
                          return (
                            <button
                              key={key}
                              type="button"
                              className={`settings-lock-key-toggle${active ? ' is-active' : ''}`}
                              aria-pressed={active}
                              onClick={() => {
                                const next = active
                                  ? lockToast.keys.filter(item => item !== key)
                                  : [...lockToast.keys, key];
                                onLockToastChange?.({ keys: LOCK_KEY_IDS.filter(item => next.includes(item)) });
                              }}
                            >
                              {keyLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card: on-screen toast */}
                <div
                  className={`settings-card settings-lock-toast-card${highlightedSetting === 'caps-lock-toast' ? ' settings-target-highlight' : ''}`}
                  data-setting-id="caps-lock-toast"
                >
                  <SettingsHeading icon={<Bell />}>
                    {TRANSLATIONS[language].settings.lockToastTitle}
                  </SettingsHeading>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, margin: '-4px 0 12px' }}>
                    {TRANSLATIONS[language].settings.lockToastDescription}
                  </p>
                  <div className="settings-option-stack">
                    <label
                      className="settings-option-row"
                      style={{ cursor: 'pointer' }}
                      onClick={() => onLockToastChange?.({ enabled: !lockToast.enabled })}
                    >
                      <SettingsOptionCopy icon={<Bell />}>
                        <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                          {TRANSLATIONS[language].settings.lockToastEnabled}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {TRANSLATIONS[language].settings.lockToastEnabledDesc}
                        </span>
                      </SettingsOptionCopy>
                      <div className={`custom-switch ${lockToast.enabled ? 'active' : ''}`} />
                    </label>

                    {lockToast.enabled && (
                      <>
                        <div className="settings-option-row">
                          <SettingsOptionCopy icon={<MapPin />}>
                            <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                              {TRANSLATIONS[language].settings.lockToastPosition}
                            </span>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {TRANSLATIONS[language].settings.lockToastPositionDesc}
                            </span>
                            {anchorTargetLabel && (
                              <span className="settings-anchor-target" style={{ fontSize: 11, color: 'var(--accent-light)' }}>
                                {fill(TRANSLATIONS[language].settings.lockToastPositionTarget, { monitor: anchorTargetLabel })}
                              </span>
                            )}
                          </SettingsOptionCopy>
                          <div
                            className="settings-anchor-grid"
                            role="group"
                            aria-label={TRANSLATIONS[language].settings.lockToastPosition}
                            onPointerEnter={() => { void refreshAnchorTarget(); }}
                          >
                            {TOAST_ANCHOR_GRID.map((anchor, index) => {
                              if (!anchor) {
                                return <span key={`center-${index}`} className="settings-anchor-dot" aria-hidden="true" />;
                              }
                              const anchorLabels: Record<ToastAnchor, string> = {
                                'top-left': TRANSLATIONS[language].settings.lockToastAnchorTopLeft,
                                'top-center': TRANSLATIONS[language].settings.lockToastAnchorTopCenter,
                                'top-right': TRANSLATIONS[language].settings.lockToastAnchorTopRight,
                                'center-left': TRANSLATIONS[language].settings.lockToastAnchorCenterLeft,
                                'center-right': TRANSLATIONS[language].settings.lockToastAnchorCenterRight,
                                'bottom-left': TRANSLATIONS[language].settings.lockToastAnchorBottomLeft,
                                'bottom-center': TRANSLATIONS[language].settings.lockToastAnchorBottomCenter,
                                'bottom-right': TRANSLATIONS[language].settings.lockToastAnchorBottomRight,
                              };
                              const active = effectiveToastAnchor === anchor;
                              return (
                                <button
                                  key={anchor}
                                  type="button"
                                  className={`settings-anchor-cell${active ? ' is-active' : ''}`}
                                  aria-pressed={active}
                                  aria-label={anchorLabels[anchor]}
                                  onClick={() => {
                                    if (window.cyberNotesAPI?.setLockToastAnchor) {
                                      void window.cyberNotesAPI.setLockToastAnchor(anchor);
                                    } else {
                                      onLockToastChange?.({ anchor });
                                    }
                                  }}
                                >
                                  <span className="settings-anchor-pin" aria-hidden="true" />
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="settings-option-row">
                          <SettingsOptionCopy icon={<Monitor />}>
                            <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                              {TRANSLATIONS[language].settings.lockToastMonitor}
                            </span>
                          </SettingsOptionCopy>
                          <CustomSelect
                            value={lockToast.monitor}
                            onChange={(val) => onLockToastChange?.({ monitor: parseToastMonitor(val) })}
                            options={[
                              { value: 'cursor', label: TRANSLATIONS[language].settings.lockToastMonitorCursor },
                              { value: 'primary', label: TRANSLATIONS[language].settings.lockToastMonitorPrimary },
                            ]}
                            ariaLabel={TRANSLATIONS[language].settings.lockToastMonitor}
                            shellStyle={{ width: '100%', maxWidth: 320 }}
                          />
                        </div>

                        <div className="settings-option-row">
                          <SettingsOptionCopy icon={<Clock3 />}>
                            <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                              {TRANSLATIONS[language].settings.lockToastDuration}
                            </span>
                          </SettingsOptionCopy>
                          <CustomSelect
                            value={lockToast.durationMs}
                            onChange={(val) => onLockToastChange?.({ durationMs: parseToastDurationMs(val) })}
                            options={[
                              ...[1500, 2500, 4000, 6000].map(ms => ({
                                value: ms,
                                label: `${new Intl.NumberFormat(intlLocale(language), { maximumFractionDigits: 1 }).format(ms / 1000)} s`,
                              })),
                              { value: 0, label: TRANSLATIONS[language].settings.lockToastDurationPersistent },
                            ]}
                            ariaLabel={TRANSLATIONS[language].settings.lockToastDuration}
                            shellStyle={{ width: '100%', maxWidth: 320 }}
                          />
                        </div>

                        <div className="settings-option-row">
                          <SettingsOptionCopy icon={<Droplets />}>
                            <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                              {TRANSLATIONS[language].settings.lockToastOpacity}
                            </span>
                          </SettingsOptionCopy>
                          <div className="settings-lock-toast-slider">
                            <input
                              type="range"
                              className="cfg-range"
                              min={TOAST_OPACITY_MIN}
                              max={TOAST_OPACITY_MAX}
                              step={5}
                              value={lockToast.opacity}
                              aria-label={TRANSLATIONS[language].settings.lockToastOpacity}
                              onChange={(e) => onLockToastChange?.({ opacity: parseToastOpacity(e.target.value) })}
                            />
                            <span>{lockToast.opacity}%</span>
                          </div>
                        </div>

                        <label
                          className="settings-option-row"
                          style={{ cursor: 'pointer' }}
                          onClick={() => onLockToastChange?.({ showSettingsButton: !lockToast.showSettingsButton })}
                        >
                          <SettingsOptionCopy icon={<Settings />}>
                            <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                              {TRANSLATIONS[language].settings.lockToastShowSettingsButton}
                            </span>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {TRANSLATIONS[language].settings.lockToastShowSettingsButtonDesc}
                            </span>
                          </SettingsOptionCopy>
                          <div className={`custom-switch ${lockToast.showSettingsButton ? 'active' : ''}`} />
                        </label>

                        <label
                          className="settings-option-row"
                          style={{ cursor: 'pointer' }}
                          onClick={() => onLockToastChange?.({ animations: !lockToast.animations })}
                        >
                          <SettingsOptionCopy icon={<Sparkles />}>
                            <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                              {TRANSLATIONS[language].settings.lockToastAnimations}
                            </span>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {TRANSLATIONS[language].settings.lockToastAnimationsDesc}
                            </span>
                          </SettingsOptionCopy>
                          <div className={`custom-switch ${lockToast.animations ? 'active' : ''}`} />
                        </label>

                        <label
                          className="settings-option-row"
                          style={{ cursor: 'pointer' }}
                          onClick={() => onLockToastChange?.({ hideFullscreen: !lockToast.hideFullscreen })}
                        >
                          <SettingsOptionCopy icon={<Monitor />}>
                            <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                              {TRANSLATIONS[language].settings.lockToastHideFullscreen}
                            </span>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {TRANSLATIONS[language].settings.lockToastHideFullscreenDesc}
                            </span>
                          </SettingsOptionCopy>
                          <div className={`custom-switch ${lockToast.hideFullscreen ? 'active' : ''}`} />
                        </label>
                      </>
                    )}

                    <div className="settings-lock-toast-preview-row">
                      <button
                        type="button"
                        className="btn btn-ghost settings-lock-toast-preview"
                        onClick={() => {
                          void window.cyberNotesAPI.previewLockKeyToast?.();
                        }}
                      >
                        <Bell size={14} aria-hidden="true" />
                        {TRANSLATIONS[language].settings.lockToastPreview}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Card: shared sound for auto-unlock and notifications */}
                <div
                  className={`settings-card settings-lock-keys-card${highlightedSetting === 'lock-keys-sound' ? ' settings-target-highlight' : ''}`}
                  data-setting-id="lock-keys-sound"
                >
                  <SettingsHeading icon={<Volume2 />}>
                    {TRANSLATIONS[language].settings.lockKeysSoundTitle}
                  </SettingsHeading>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, margin: '-4px 0 12px' }}>
                    {TRANSLATIONS[language].settings.lockKeysSoundDescription}
                  </p>
                  <div className="settings-option-stack">
                    <label
                      className="settings-option-row"
                      style={{ cursor: 'pointer' }}
                      onClick={() => {
                        const next = !capsLockSoundEnabled;
                        onCapsLockSoundEnabledChange?.(next);
                        // Confirmation sound so turning the switch on is audible right away.
                        if (next) playSynthSound(soundPreset);
                      }}
                    >
                      <SettingsOptionCopy icon={<Volume2 />}>
                        <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                          {TRANSLATIONS[language].settings.lockKeysSoundEnabled}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {TRANSLATIONS[language].settings.lockKeysSoundEnabledDesc}
                        </span>
                      </SettingsOptionCopy>
                      <div className={`custom-switch ${capsLockSoundEnabled ? 'active' : ''}`} />
                    </label>
                    {capsLockSoundEnabled && (
                      <>
                        <div className="settings-option-row">
                          <SettingsOptionCopy icon={<Volume2 />}>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {TRANSLATIONS[language].settings.lockKeysSoundDesc}
                            </span>
                          </SettingsOptionCopy>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                            <CustomSelect
                              value={soundPreset}
                              onChange={(val) => onCapsLockSoundChange(val)}
                              options={[
                                { value: 'mechanical-click', label: TRANSLATIONS[language].settings.soundPresets.click },
                                { value: 'cyber-beep', label: TRANSLATIONS[language].settings.soundPresets.beep },
                                { value: 'digital-chime', label: TRANSLATIONS[language].settings.soundPresets.chime },
                                { value: 'glitch-blip', label: TRANSLATIONS[language].settings.soundPresets.glitch },
                              ]}
                              ariaLabel={TRANSLATIONS[language].settings.capsLockSound}
                              shellStyle={{ flex: '1 1 auto', minWidth: 0 }}
                            />
                            <button
                              type="button"
                              className="btn btn-ghost"
                              onClick={() => playSynthSound(soundPreset)}
                              style={{ gap: 4, fontSize: 12, padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)', flexShrink: 0 }}
                            >
                              <Volume2 size={14} />
                              {TRANSLATIONS[language].settings.soundPreview}
                            </button>
                          </div>
                        </div>
                        <div className="settings-option-row">
                          <SettingsOptionCopy icon={<Volume2 />}>
                            <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                              {TRANSLATIONS[language].settings.soundScope}
                            </span>
                          </SettingsOptionCopy>
                          <CustomSelect
                            value={capsLockSoundScope}
                            onChange={(val) => onCapsLockSoundScopeChange(val)}
                            options={[
                              { value: 'app', label: TRANSLATIONS[language].settings.scopeApp },
                              { value: 'global', label: TRANSLATIONS[language].settings.scopeGlobal },
                            ]}
                            ariaLabel={TRANSLATIONS[language].settings.soundScope}
                            shellStyle={{ width: '100%', maxWidth: 320 }}
                          />
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </SettingsSearchGroup>
          )}

          {/* ── SECURITY ── */}
          {(searching || tab === 'security') && (
            <SettingsSearchGroup label={getTabLabel('security')}>
            <div className="settings-card">
              <SettingsHeading icon={<LockKeyhole />}>
                {TRANSLATIONS[language].lockScreen.placeholderPassword}
              </SettingsHeading>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, margin: '-4px 0 12px' }}>
                {hasPassword
                  ? (TRANSLATIONS[language].settings.thePasswordProtectsAccessToTheAppEnter)
                  : (TRANSLATIONS[language].settings.thePasswordProtectsAccessToTheAppSet)}
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: 'var(--text-secondary)' }}>
                  <span>{TRANSLATIONS[language].settings.unlockMethod}</span>
                  <CustomSelect
                    value={authMethod}
                    onChange={(val) => setAuthMethod(val === 'pin' ? 'pin' : 'password')}
                    options={[
                      { value: 'password', label: TRANSLATIONS[language].lockScreen.placeholderPassword },
                      { value: 'pin', label: TRANSLATIONS[language].settings.pIN4To8Digits },
                    ]}
                    ariaLabel={TRANSLATIONS[language].settings.unlockMethod}
                  />
                </div>
                {hasPassword && (
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showPwd ? 'text' : 'password'}
                      value={currentPwd}
                      onChange={e => setCurrentPwd(storedMethod === 'pin' ? e.target.value.replace(/\D/g, '').slice(0, 8) : e.target.value)}
                      inputMode={storedMethod === 'pin' ? 'numeric' : undefined}
                      placeholder={storedMethod === 'pin'
                        ? (TRANSLATIONS[language].settings.currentPIN)
                        : (TRANSLATIONS[language].settings.currentPassword)}
                      className="input"
                      style={{ paddingRight: 36 }}
                      onContextMenu={inputMenu.onContextMenu}
                    />
                    <button
                      type="button"
                      className="btn-icon"
                      onClick={() => setShowPwd(!showPwd)}
                      style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)' }}
                      tabIndex={-1}
                    >
                      {showPwd ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                )}

                <input
                  type={showPwd ? 'text' : 'password'}
                  value={newPwd}
                  onChange={e => setNewPwd(authMethod === 'pin' ? e.target.value.replace(/\D/g, '').slice(0, 8) : e.target.value)}
                  inputMode={authMethod === 'pin' ? 'numeric' : undefined}
                  placeholder={authMethod === 'pin'
                    ? (TRANSLATIONS[language].lockScreen.newPIN4To8Digits)
                    : (TRANSLATIONS[language].lockScreen.recoveryNewPassword)}
                  className="input"
                  onContextMenu={inputMenu.onContextMenu}
                />

                <input
                  type={showPwd ? 'text' : 'password'}
                  value={confirmPwd}
                  onChange={e => setConfirmPwd(authMethod === 'pin' ? e.target.value.replace(/\D/g, '').slice(0, 8) : e.target.value)}
                  inputMode={authMethod === 'pin' ? 'numeric' : undefined}
                  placeholder={authMethod === 'pin'
                    ? (TRANSLATIONS[language].lockScreen.confirmPIN)
                    : (TRANSLATIONS[language].lockScreen.recoveryConfirmPassword)}
                  className="input"
                  onKeyDown={e => { if (e.key === 'Enter') handleSetPassword(); }}
                  onContextMenu={inputMenu.onContextMenu}
                />

                {pwdMessage && (
                  <div style={{
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: pwdError ? 'var(--danger-dim)' : 'rgba(var(--success-rgb, 34, 197, 94), 0.12)',
                    color: pwdError ? 'var(--danger)' : 'var(--success)',
                    fontSize: 12,
                  }}>
                    {pwdMessage}
                  </div>
                )}

                <div className="settings-row-actions" style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="btn btn-primary"
                    onClick={handleSetPassword}
                    disabled={pwdLoading}
                    style={{ flex: 1, gap: 6 }}
                  >
                    <Lock size={14} />
                    {pwdLoading
                      ? (TRANSLATIONS[language].editor.saving)
                      : (authMethod === 'pin'
                        ? (TRANSLATIONS[language].settings.savePIN)
                        : (TRANSLATIONS[language].security.savePassword))}
                  </button>
                  {hasPassword && (
                    <Tooltip
                      label={TRANSLATIONS[language].settings.deletePassword}
                      placement="top"
                    >
                    <button
                      className="btn btn-danger"
                      onClick={handleRemovePassword}
                      aria-label={TRANSLATIONS[language].settings.deletePassword}
                      style={{ gap: 6 }}
                    >
                      <Trash2 size={14} />
                      {TRANSLATIONS[language].security.removePassword}
                    </button>
                    </Tooltip>
                  )}
                </div>
              </div>

              {hasPassword && (
                <>
                  <div style={{ height: 1, background: 'var(--border)', margin: '14px 0' }} />

                  <button
                    className="btn btn-ghost"
                    onClick={() => { onClose(); onLock(); }}
                    style={{ gap: 8, fontSize: 'calc(13px * var(--ui-scale))', justifyContent: 'flex-start', width: '100%', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}
                  >
                    <Lock size={14} />
                    {TRANSLATIONS[language].security.lockAppNow}
                  </button>
                </>
              )}
            </div>

            <div className="settings-card">
              <SettingsHeading icon={<KeyRound />}>
                {TRANSLATIONS[language].lockScreen.recoveryCodePlaceholder}
              </SettingsHeading>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, margin: '-4px 0 12px' }}>
                {TRANSLATIONS[language].settings.ifYouForgetYourPasswordThisCodeIs}
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {!hasPassword && (
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, margin: 0 }}>
                    {TRANSLATIONS[language].settings.setAPasswordOrPINAboveFirstTo}
                  </p>
                )}

                {hasPassword && !recHas && (
                  <button
                    className="btn btn-ghost"
                    onClick={handleGenerateRecoveryCode}
                    disabled={recLoading}
                    style={{ gap: 6, justifyContent: 'flex-start', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}
                  >
                    <KeyRound size={14} />
                    {TRANSLATIONS[language].settings.generateRecoveryCode}
                  </button>
                )}

                {recHas && (
                  <>
                    <div style={{ fontSize: 12, color: 'var(--success)', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Check size={14} />
                      {TRANSLATIONS[language].settings.recoveryCodeConfigured}
                    </div>
                    <button
                      className="btn btn-ghost"
                      onClick={handleGenerateRecoveryCode}
                      disabled={recLoading}
                      style={{ gap: 6, justifyContent: 'flex-start', fontSize: 12, border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}
                    >
                      <RotateCcw size={14} />
                      {TRANSLATIONS[language].settings.regenerateCode}
                    </button>
                  </>
                )}

                <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />

                <input
                  value={recHint}
                  onChange={e => setRecHint(e.target.value)}
                  maxLength={120}
                  placeholder={TRANSLATIONS[language].settings.optionalHintShownAtLogin}
                  aria-label={TRANSLATIONS[language].settings.passwordHint}
                  className="input"
                  onContextMenu={inputMenu.onContextMenu}
                />
                <button
                  className="btn btn-ghost"
                  onClick={handleSaveHint}
                  disabled={recLoading}
                  style={{ gap: 6, alignSelf: 'flex-start', fontSize: 12, border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)', padding: '6px 12px' }}
                >
                  <Save size={14} />
                  {TRANSLATIONS[language].settings.saveHint}
                </button>

                {recMessage && (
                  <div style={{
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: recError ? 'var(--danger-dim)' : 'rgba(var(--success-rgb, 34, 197, 94), 0.12)',
                    color: recError ? 'var(--danger)' : 'var(--success)',
                    fontSize: 12,
                  }}>
                    {recMessage}
                  </div>
                )}
              </div>
            </div>

            <SettingsSearchItem searchText={TRANSLATIONS[language].settings.accessLogHistoryLocksUnlocksSecurity}>
              <AccessLogCard language={language} />
            </SettingsSearchItem>

            <div className="settings-card">
                <SettingsHeading icon={<ShieldCheck />}>
                  {TRANSLATIONS[language].security.autoLockTitle}
                </SettingsHeading>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ color: 'var(--accent)', opacity: 0.8 }}><Shield size={18} /></div>
                    <CustomSelect
                      value={autoLockMinutes}
                      onChange={(val) => onAutoLockChange(parseInt(val, 10))}
                      options={[
                        { value: '0', label: TRANSLATIONS[language].security.autoLockOptions.never },
                        { value: '1', label: TRANSLATIONS[language].security.autoLockOptions.m1 },
                        { value: '5', label: TRANSLATIONS[language].security.autoLockOptions.m5 },
                        { value: '15', label: TRANSLATIONS[language].security.autoLockOptions.m15 },
                        { value: '30', label: TRANSLATIONS[language].security.autoLockOptions.m30 },
                        { value: '60', label: TRANSLATIONS[language].security.autoLockOptions.h1 },
                        { value: '120', label: TRANSLATIONS[language].security.autoLockOptions.h2 },
                        { value: '240', label: TRANSLATIONS[language].security.autoLockOptions.h4 },
                        { value: '480', label: TRANSLATIONS[language].security.autoLockOptions.h8 },
                        { value: '720', label: TRANSLATIONS[language].security.autoLockOptions.h12 },
                        { value: '1440', label: TRANSLATIONS[language].security.autoLockOptions.h24 },
                      ]}
                      ariaLabel={TRANSLATIONS[language].security.autoLockTitle}
                      shellStyle={{ flex: 1 }}
                    />
                  </div>
                  <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: 0 }}>
                    {TRANSLATIONS[language].settings.theApplicationWillLockAutomaticallyIfNoMouse}
                  </p>
                </div>
            </div>
            </SettingsSearchGroup>
          )}

          {/* ── ESTADÍSTICAS / STATISTICS ── */}
          {(searching || tab === 'stats') && (
            <SettingsSearchGroup label={getTabLabel('stats')}>
            <div className="settings-card">
              <SettingsHeading icon={<BarChart3 />}>
                {TRANSLATIONS[language].settings.usageStatistics}
                <Tooltip
                  label={TRANSLATIONS[language].settings.yourStatsNeverLeaveThisAppNoAccounts}
                  placement="top"
                >
                  <span
                    style={{ display: 'inline-flex', marginLeft: 7, color: 'var(--text-muted)', cursor: 'help', verticalAlign: '1px' }}
                    onMouseEnter={e => { e.currentTarget.style.color = 'var(--accent-light)'; }}
                    onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-muted)'; }}
                  >
                    <Info size={13} />
                  </span>
                </Tooltip>
              </SettingsHeading>
              <label style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                background: 'var(--bg-surface)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border)',
                cursor: 'pointer',
                marginBottom: 10,
              }} onClick={() => handleToggleUsageStats(!usageStatsOn)}>
                <SettingsOptionCopy icon={<BarChart3 />}>
                  <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>{TRANSLATIONS[language].settings.countStatistics}</span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{TRANSLATIONS[language].settings.opensAndActiveDays}</span>
                </SettingsOptionCopy>
                <div className={`custom-switch ${usageStatsOn ? 'active' : ''}`} />
              </label>

              {usageStatsOn && (
                !usageStats ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'stretch' }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={handleLoadUsageStats}
                      disabled={usageLoading}
                      style={{ gap: 6, border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}
                    >
                      <BarChart3 size={14} />
                      {usageLoading
                        ? (TRANSLATIONS[language].settings.calculating)
                        : (TRANSLATIONS[language].settings.showStatistics)}
                    </button>
                    {usageError && (
                      <div style={{
                        padding: '8px 12px', borderRadius: 'var(--radius-sm)',
                        background: 'var(--danger-dim)', color: 'var(--danger)', fontSize: 12,
                      }}>
                        {TRANSLATIONS[language].settings.couldNotCalculate}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <UsageTiles stats={usageStats} language={language} />
                    <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={handleHideUsageStats}
                        style={{ gap: 6, fontSize: 12, border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)', padding: '6px 12px' }}
                      >
                        {TRANSLATIONS[language].editor.hide}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={handleResetUsageStats}
                        style={{ gap: 6, fontSize: 12, border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)', padding: '6px 12px' }}
                      >
                        <RotateCcw size={14} />
                        {TRANSLATIONS[language].settings.resetStatistics}
                      </button>
                    </div>
                  </>
                )
              )}

              {!usageStatsOn && (
                <p style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5, margin: 0 }}>
                  {TRANSLATIONS[language].settings.disabledNothingIsRecordedAndSavedHistoryWas}
                </p>
              )}
            </div>
            </SettingsSearchGroup>
          )}

          {/* ── RESPALDO Y DATOS / BACKUP & DATA ── */}
          {(searching || tab === 'maintenance') && (
            <SettingsSearchGroup label={getTabLabel('maintenance')}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>              {/* Card 1: Copias de seguridad (Exportar / Importar) */}
              <div className="settings-card">
                <SettingsHeading icon={<Database />}>
                  {TRANSLATIONS[language].settings.manualBackup}
                </SettingsHeading>
                <p className="setting-desc" style={{ marginBottom: 16 }}>
                  {TRANSLATIONS[language].settings.exportOrRestoreAllYourNotesFoldersAnd}
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {/* Export Item */}
                  <div className="settings-data-row" style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 16,
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border)',
                  }}>
                    <div className="settings-row-copy" style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1 }}>
                      <span style={{ fontSize: 'calc(13px * var(--ui-scale))', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {TRANSLATIONS[language].settings.exportBackup2}
                      </span>
                      <span style={{ fontSize: 'calc(11.5px * var(--ui-scale))', color: 'var(--text-secondary)' }}>
                        {TRANSLATIONS[language].settings.createAPortableJSONFileWithNotesFolders}
                      </span>
                    </div>
                    <button
                      className="btn btn-ghost"
                      onClick={async () => {
                        const ok = await window.cyberNotesAPI.exportData();
                        if (ok) await showDialog({
                          variant: 'success',
                          title: TRANSLATIONS[language].settings.exportComplete,
                          message: TRANSLATIONS[language].settings.dataSuccessfullyExportedIncludingTheImages,
                        });
                      }}
                      style={{ gap: 8, fontSize: 'calc(12.5px * var(--ui-scale))', flexShrink: 0, padding: '8px 14px', color: 'var(--warning)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}
                    >
                      <Upload size={15} />
                      {TRANSLATIONS[language].settings.export}
                    </button>
                  </div>

                  {/* Import Item */}
                  <div className="settings-data-row" style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 16,
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border)',
                  }}>
                    <div className="settings-row-copy" style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1 }}>
                      <span style={{ fontSize: 'calc(13px * var(--ui-scale))', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {TRANSLATIONS[language].settings.importBackup2}
                      </span>
                      <span style={{ fontSize: 'calc(11.5px * var(--ui-scale))', color: 'var(--text-secondary)' }}>
                        {TRANSLATIONS[language].settings.mergeNotesAndFoldersFromAPreviousJSON}
                      </span>
                    </div>
                    <button
                      className="btn btn-ghost"
                      style={{ gap: 8, fontSize: 'calc(12.5px * var(--ui-scale))', flexShrink: 0, padding: '8px 14px', color: 'var(--warning)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}
                      onClick={async () => {
                        const proceed = await showDialog({
                          variant: 'warning',
                          confirm: true,
                          title: TRANSLATIONS[language].settings.importBackup3,
                          message: TRANSLATIONS[language].settings.importingABackupWillMergeDataWithCurrent,
                        });
                        if (!proceed) return;
                        const ok = await window.cyberNotesAPI.importData();
                        if (ok) {
                          await showDialog({
                            variant: 'success',
                            title: TRANSLATIONS[language].settings.importComplete,
                            message: TRANSLATIONS[language].settings.dataSuccessfullyImportedTheApplicationWillReload,
                          });
                          window.location.reload();
                        }
                      }}
                    >
                      <Download size={15} />
                      {TRANSLATIONS[language].settings.import}
                    </button>
                  </div>
                </div>
              </div>

              {/* Card 2: Respaldo automático programado */}
              <div className="settings-card">
                <SettingsHeading icon={<Archive />}>
                  {TRANSLATIONS[language].settings.automaticBackups}
                </SettingsHeading>
                <p className="setting-desc" style={{ marginBottom: 16 }}>
                  {TRANSLATIONS[language].settings.createsBackupsInTheBackupsFolderOnA}
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <label style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    background: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                    cursor: 'pointer'
                  }} onClick={() => handleToggleAutoBackup(!autoBackupEnabled)}>
                    <SettingsOptionCopy icon={<Archive />}>
                      <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                        {TRANSLATIONS[language].settings.scheduledBackup}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {TRANSLATIONS[language].settings.createCopiesAutomaticallyInTheBackground}
                      </span>
                    </SettingsOptionCopy>
                    <div className={`custom-switch ${autoBackupEnabled ? 'active' : ''}`} />
                  </label>

                  <div className="settings-data-row" style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '12px 16px',
                    background: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                  }}>
                    <SettingsOptionCopy icon={<Clock3 />}>
                      <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                        {TRANSLATIONS[language].settings.frequency}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {TRANSLATIONS[language].settings.howOftenACopyIsCreated}
                      </span>
                    </SettingsOptionCopy>
                    <CustomSelect
                      ariaLabel={TRANSLATIONS[language].settings.backupFrequency}
                      value={autoBackupHours}
                      onChange={(val) => handleAutoBackupHours(val)}
                      options={[
                        { value: '6', label: TRANSLATIONS[language].settings.every6Hours },
                        { value: '12', label: TRANSLATIONS[language].settings.every12Hours },
                        { value: '24', label: TRANSLATIONS[language].settings.everyDay },
                        { value: '168', label: TRANSLATIONS[language].settings.everyWeek },
                      ]}
                      disabled={!autoBackupEnabled}
                      className="settings-row-select"
                    />
                  </div>

                  <div className="settings-data-row" style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '12px 16px',
                    background: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                  }}>
                    <SettingsOptionCopy icon={<Database />}>
                      <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                        {TRANSLATIONS[language].settings.copiesKept}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {TRANSLATIONS[language].settings.oldestOnesAreDeletedAutomatically}
                      </span>
                    </SettingsOptionCopy>
                    <CustomSelect
                      ariaLabel={TRANSLATIONS[language].settings.copiesKept}
                      value={autoBackupKeep}
                      onChange={(val) => handleAutoBackupKeep(val)}
                      options={[
                        { value: '1', label: '1' },
                        { value: '3', label: '3' },
                        { value: '5', label: '5' },
                        { value: '7', label: '7' },
                      ]}
                      disabled={!autoBackupEnabled}
                      className="settings-row-select"
                    />
                  </div>

                  <div className="settings-data-row" style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 16,
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border)',
                  }}>
                    <div className="settings-row-copy" style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1 }}>
                      <span style={{ fontSize: 'calc(13px * var(--ui-scale))', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {TRANSLATIONS[language].settings.lastBackup}
                      </span>
                      <span style={{ fontSize: 'calc(11.5px * var(--ui-scale))', color: 'var(--text-secondary)' }}>
                        {formatBackupDate(autoBackupLast)}
                      </span>
                    </div>
                    <div className="settings-row-actions" style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                      <button
                      className="btn btn-ghost"
                      onClick={handleBackupNow}
                      disabled={backupBusy}
                      style={{ gap: 8, fontSize: 'calc(12.5px * var(--ui-scale))', padding: '8px 14px', color: 'var(--warning)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}
                      >
                        <Upload size={15} />
                        {backupBusy
                          ? (TRANSLATIONS[language].settings.backingUp)
                          : (TRANSLATIONS[language].settings.backUpNow)}
                      </button>
                      <button
                      className="btn btn-ghost"
                      onClick={handleOpenRestorePicker}
                      disabled={restoreBusy || backupBusy}
                      style={{ gap: 8, fontSize: 'calc(12.5px * var(--ui-scale))', padding: '8px 14px', color: 'var(--warning)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}
                      >
                        <History size={15} />
                        {restoreBusy
                          ? (TRANSLATIONS[language].settings.restoring)
                          : (TRANSLATIONS[language].settings.restore)}
                      </button>
                    </div>
                  </div>

                  <div style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    padding: '12px 16px',
                    background: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ color: 'var(--accent)', opacity: 0.8 }}><FolderOpen size={18} /></div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 0 }}>
                        <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                          {TRANSLATIONS[language].settings.backupsFolder}
                        </span>
                        <span
                          style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }}
                        >
                          {backupFolder
                            ? backupFolder
                            : (TRANSLATIONS[language].settings.defaultCyberNotesDataFolder)}
                        </span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => window.cyberNotesAPI.openBackupsFolder()}
                        style={{ gap: 6, fontSize: 'calc(12px * var(--ui-scale))', padding: '7px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-app)', color: 'var(--text-primary)' }}
                      >
                        <FolderOpen size={13} style={{ color: 'var(--accent)' }} />
                        {TRANSLATIONS[language].settings.openFolder}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={handlePickBackupFolder}
                        style={{ gap: 6, fontSize: 'calc(12px * var(--ui-scale))', padding: '7px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-app)', color: 'var(--text-primary)' }}
                      >
                        <FolderOpen size={13} />
                        {TRANSLATIONS[language].settings.change}
                      </button>
                      {backupFolder && (
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={handleResetBackupFolder}
                          style={{ gap: 6, fontSize: 'calc(12px * var(--ui-scale))', padding: '7px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-app)', color: 'var(--text-muted)' }}
                        >
                          {TRANSLATIONS[language].settings.useDefault}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 3: Almacenamiento Local */}
              <div className="settings-card">
                <SettingsHeading icon={<HardDrive />}>
                  {TRANSLATIONS[language].settings.localStorage}
                </SettingsHeading>
                <p className="setting-desc" style={{ marginBottom: 16 }}>
                  {TRANSLATIONS[language].settings.cyberNotesStoresAllYourInformationLocallyOnYour}
                </p>

                <div className="settings-data-row" style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                }}>
                  <div className="settings-row-copy" style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1 }}>
                    <span style={{ fontSize: 'calc(13px * var(--ui-scale))', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {TRANSLATIONS[language].settings.applicationDataFolder}
                    </span>
                    <span style={{ fontSize: 'calc(11.5px * var(--ui-scale))', color: 'var(--text-secondary)' }}>
                      {TRANSLATIONS[language].settings.directlyAccessSQLiteDatabaseFilesAndLocalImages}
                    </span>
                  </div>
                  <button
                    className="btn btn-ghost"
                    onClick={() => window.cyberNotesAPI.openDataFolder()}
                    style={{ gap: 8, fontSize: 'calc(12.5px * var(--ui-scale))', flexShrink: 0, padding: '8px 14px', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}
                  >
                    <FolderOpen size={15} />
                    {TRANSLATIONS[language].settings.openFolder}
                  </button>
                </div>
              </div>

              {/* Card 4: Danger Zone */}
              <div className="settings-card">
                <SettingsHeading icon={<RotateCcw />} tone="danger">
                  {TRANSLATIONS[language].settings.dangerZone}
                </SettingsHeading>
                <p className="setting-desc" style={{ marginBottom: 16 }}>
                  {TRANSLATIONS[language].settings.irreversibleActionsResetAppPreferencesOrPermanentlyDelete}
                </p>

                <div style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}>
                <div className="settings-data-row" style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                }}>
                  <div className="settings-row-copy" style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1 }}>
                    <span style={{ fontSize: 'calc(13px * var(--ui-scale))', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {TRANSLATIONS[language].settings.resetToFactoryDefaults}
                    </span>
                    <span style={{ fontSize: 'calc(11.5px * var(--ui-scale))', color: 'var(--text-secondary)' }}>
                      {TRANSLATIONS[language].settings.themeInterfaceShortcutsAndPreferencesWillReturnTo}
                    </span>
                  </div>
                  <button
                    className="btn btn-danger"
                    onClick={async () => {
                      const proceed = await showDialog({
                        variant: 'warning',
                        confirm: true,
                        title: TRANSLATIONS[language].settings.resetSettings,
                        message: TRANSLATIONS[language].settings.areYouSureYouWantToResetAll,
                      });
                      if (!proceed) return;
                      await window.cyberNotesAPI.resetSettings?.();
                      window.location.reload();
                    }}
                    style={{ gap: 8, fontSize: 'calc(12.5px * var(--ui-scale))', flexShrink: 0, padding: '8px 14px' }}
                  >
                    <RotateCcw size={15} />
                    {TRANSLATIONS[language].settings.reset}
                  </button>
                </div>

                <div className="settings-data-row" style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-surface)',
                  border: '1px solid color-mix(in srgb, var(--danger) 35%, var(--border))',
                }}>
                  <div className="settings-row-copy" style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1 }}>
                    <span style={{ fontSize: 'calc(13px * var(--ui-scale))', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {TRANSLATIONS[language].settings.deleteAllData}
                    </span>
                    <span style={{ fontSize: 'calc(11.5px * var(--ui-scale))', color: 'var(--text-secondary)' }}>
                      {TRANSLATIONS[language].settings.deletesNotesFoldersStickyNotesImagesStatisticsAnd}
                    </span>
                  </div>
                  <button
                    className="btn btn-danger"
                    onClick={async () => {
                      const proceed = await showDialog({
                        variant: 'warning',
                        confirm: true,
                        confirmLabel: TRANSLATIONS[language].settings.yesDeleteEverything,
                        title: TRANSLATIONS[language].settings.deleteAllData,
                        message: TRANSLATIONS[language].settings.areYouSureYouWantToPERMANENTLYDelete,
                      });
                      if (!proceed) return;
                      const result = await window.cyberNotesAPI.wipeAllData?.();
                      if (!result?.ok) {
                        await showDialog({
                          variant: 'warning',
                          title: TRANSLATIONS[language].settings.deleteAllData,
                          message: fill(TRANSLATIONS[language].settings.theDataCouldNotBeDeletedValue1, { value1: result?.error ? ` (${result.error})` : '' }),
                        });
                        return;
                      }
                      window.location.reload();
                    }}
                    style={{ gap: 8, fontSize: 'calc(12.5px * var(--ui-scale))', flexShrink: 0, padding: '8px 14px' }}
                  >
                    <Trash2 size={15} />
                    {TRANSLATIONS[language].settings.deleteAll}
                  </button>
                </div>
                </div>
              </div>
            </div>
            </SettingsSearchGroup>
          )}

          </SettingsSearch>
          </div>
        </div>
        <Tooltip
          label={TRANSLATIONS[language].about.title}
          placement="top"
        >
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
            <img className="config-brand-icon" src="icon.png" alt="" aria-hidden="true" draggable={false} />
            <span>CyberNotes{appVersion && <> <span className="config-brand-version">v{appVersion}</span></>}</span>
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
              <p>{recDialogMode === 'regen'
                ? (TRANSLATIONS[language].settings.thisCodeWillReplaceThePreviousOneOn)
                : (TRANSLATIONS[language].settings.itIsTheOnlyWayBackInIf)}</p>
              <div className="settings-recovery-code">{recCode}</div>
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
              {recDialogMode === 'regen' && <button type="button" className="modal-action-btn is-cancel" disabled={recLoading} onClick={closeRecoveryDialog}>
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
                        {formatBackupDate(entry.mtime)}
                        {legacy && (
                          <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>
                            {' · '}{TRANSLATIONS[language].settings.databaseOnly}
                          </span>
                        )}
                      </span>
                      <span style={{
                        fontSize: 11, color: 'var(--text-muted)',
                        overflowWrap: 'anywhere', lineHeight: 1.5,
                      }}>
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
    </>
  );
}
