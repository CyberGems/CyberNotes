import { logError } from '../utils/logging';
import type { AccentId } from '../themes';
import { lazy, Suspense, useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { Folder, Note, NoteDraft, ThemeId } from '../types';
import { Language, TRANSLATIONS, fill, intlLocale } from '../languages';
import { EditorFontId, applyEditorFont, DEFAULT_EDITOR_FONT } from '../fonts';
import TitleBar from './TitleBar';
import Sidebar from './Sidebar';
import { FOLDER_COLORS } from '../utils/folderPalette';
import { zVar } from '../utils/zLayers';
import NoteList from './NoteList';
import { LEGACY_HIDDEN_TOOLBAR_IDS } from '../../shared/toolbarDefaults';
import { DEFAULT_LOCK_TOAST_SETTINGS, LOCK_TOAST_SETTING_KEYS, parseLockToastSetting, parseLockToastSettings, serializeLockToastSetting, type LockToastSettings } from '../../shared/toast';
import NoteEditor, { type NoteExportActions, type NoteActionHandlers, isToolbarItemId } from './NoteEditor';
import { SETTINGS_TABS, type SettingsTab } from '../utils/settingsTabs';
const SettingsModal = lazy(() => import('./SettingsModal'));
const AboutModal = lazy(() => import('./AboutModal'));
const ShortcutsModal = lazy(() => import('./ShortcutsModal'));
import ConfirmDialog from './ConfirmDialog';
import { EnterGlyph, KeyHint, modalCardMotion, modalOverlayMotion, modalOverlayStyle, useModalKeys, useDialogFocusTrap } from './ModalActions';
import { AlertTriangle, Download, Power, ShieldCheck, X } from 'lucide-react';
import Tooltip from './Tooltip';
import { motion, AnimatePresence } from 'motion/react';
import { toNoteMeta, extractThumb, clampNoteTitle, NOTE_TITLE_MAX_LENGTH } from '../utils/notes';
import { setWindowTitle } from '../utils/windowTitle';
import { tabSwitchStart, tabSwitchResolve } from '../utils/tabPerf';
import UpdaterBanner, { type UpdateNoticeRequest } from './UpdaterBanner';
import { FILTER_COLORS } from './FolderIcon';
import { restoreFocusWithoutTooltip } from '../utils/focusModality';
import { getLastPointerPosition, recordPointerEvent } from '../utils/pointerState';

const SIDEBAR_RAIL_BREAKPOINT = 1100;
// Fase 2 responsive: bajo este ancho lógico, una sola columna (lista O
// editor) en lugar de comprimir las tres.
const SINGLE_COLUMN_BREAKPOINT = 850;

const isSettingsTab = (value: string | undefined): value is SettingsTab =>
  value !== undefined && (SETTINGS_TABS as readonly string[]).includes(value);

function neighborAfterClosing(ids: string[], activeId: string, closing: ReadonlySet<string>): string | null {
  const index = ids.indexOf(activeId);
  if (index < 0) return null;
  return ids.slice(0, index).reverse().find(id => !closing.has(id))
    ?? ids.slice(index + 1).find(id => !closing.has(id))
    ?? null;
}

function insertTabAfter(ids: string[], newId: string, afterId: string | null | undefined): string[] {
  if (ids.includes(newId)) return ids;
  if (!afterId) return [...ids, newId];
  const idx = ids.indexOf(afterId);
  if (idx === -1) return [...ids, newId];
  const next = ids.slice();
  next.splice(idx + 1, 0, newId);
  return next;
}

function reorderTabs(ids: string[], fromId: string, toId: string, edge: 'before' | 'after'): string[] {
  if (fromId === toId) return ids;
  const fromIdx = ids.indexOf(fromId);
  const toIdx = ids.indexOf(toId);
  if (fromIdx < 0 || toIdx < 0) return ids;
  const next = ids.filter(id => id !== fromId);
  let insertAt = next.indexOf(toId);
  if (insertAt < 0) return ids;
  if (edge === 'after') insertAt += 1;
  next.splice(insertAt, 0, fromId);
  if (next.length === ids.length && next.every((id, i) => id === ids[i])) return ids;
  return next;
}

// Mapeo de emojis antiguos a nombres de iconos nuevos
const EMOJI_TO_ICON_MAP: Record<string, string> = {
  '📁': 'folder',
  '📝': 'file-text',
  '💼': 'briefcase',
  '🏠': 'home',
  '🚀': 'zap',
  '💡': 'lightbulb',
  '🎨': 'palette',
  '📚': 'book',
  '🔬': 'microscope',
  '🎯': 'target',
  '❤️': 'heart',
  '⭐': 'star',
};

// Función para migrar iconos emoji a nombres
const migrateIcon = (icon: string): string => {
  return EMOJI_TO_ICON_MAP[icon] || icon;
};

/** Texto plano (para comparar y contar) desde HTML del editor. */
function plainTextOf(html: string, max = 400): string {
  try {
    const tmp = document.createElement('div');
    tmp.innerHTML = html || '';
    return ((tmp.textContent || '').replace(/\s+/g, ' ').trim()).slice(0, max);
  } catch {
    return '';
  }
}

function countWordsOf(text: string): number {
  const m = text.match(/\S+/g);
  return m ? m.length : 0;
}

function formatRecoveryWhen(iso: string, language: Language): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const locale = intlLocale(language);
  return d.toLocaleString(locale, {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

interface Props {
  language: Language;
  displayName?: string | null;
  onWelcomeSaved?: (changes: Partial<import('../types').WelcomePreferences>) => void;
  onDisplayNameChange?: (name: string) => void | Promise<void>;
  onLanguageChange: (l: Language) => void | Promise<void>;
  accent?: AccentId;
  onAccentChange?: (accent: AccentId) => void | Promise<void>;
  currentTheme: ThemeId;
  onThemeChange: (t: ThemeId) => void | Promise<void>;
  colorIntensity: number;
  onIntensityChange: (v: number) => void | Promise<void>;
  onLock: () => void;
  onRegisterLockPreparation?: (handler: () => Promise<void>) => () => void;
  autoLockMinutes: number;
  onAutoLockChange: (v: number) => void | Promise<void>;
  hasPassword?: boolean;
}

type DraftEntry = Pick<NoteDraft, 'title' | 'content'> & {
  baseUpdatedAt: string;
  updatedAt: string;
};

export default function MainApp({
  language,
  displayName,
  onWelcomeSaved, onDisplayNameChange,
  onLanguageChange,
  accent, onAccentChange,
  currentTheme,
  onThemeChange,
  colorIntensity,
  onIntensityChange,
  onLock,
  onRegisterLockPreparation,
  autoLockMinutes,
  onAutoLockChange,
  hasPassword = false,
}: Props) {
  useDialogFocusTrap();
  const [folders, setFolders] = useState<Folder[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [allNotes, setAllNotes] = useState<Note[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  /** Nota abierta con content completo (listas solo llevan meta). */
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);
  const [focusTitleNoteId, setFocusTitleNoteId] = useState<string | null>(null);
  /** True hasta conocer si hay sesión que restaurar / content listo (evita flash de bienvenida). */
  const [sessionReady, setSessionReady] = useState(false);
  /** True mientras se pide content a disco (cambio de nota sin cache). */
  const [noteLoading, setNoteLoading] = useState(true);
  const [initialLoadError, setInitialLoadError] = useState(false);
  const [noteLoadError, setNoteLoadError] = useState(false);
  const [openNoteIds, setOpenNoteIds] = useState<string[]>([]);
  const [closedTabHistory, setClosedTabHistory] = useState<string[]>([]);
  const [openStickyIds, setOpenStickyIds] = useState<string[]>([]);
  const [trashCount, setTrashCount] = useState(0);
  const [draftCache, setDraftCache] = useState<Record<string, DraftEntry>>({});
  const [draftRecoveryQueue, setDraftRecoveryQueue] = useState<NoteDraft[]>([]);
  const [draftRecoveryNonce, setDraftRecoveryNonce] = useState(0);
  const [noteToCloseWithDraft, setNoteToCloseWithDraft] = useState<Note | null>(null);
  const [pendingBatchCloseIds, setPendingBatchCloseIds] = useState<string[] | null>(null);
  const [pendingNavNoteId, setPendingNavNoteId] = useState<{ id: string | null } | null>(null);
  const [confirmLeaveDismissed, setConfirmLeaveDismissed] = useState(false);
  const [dontAskChecked, setDontAskChecked] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [encrypted, setEncrypted] = useState(false);
  const [noticeVisible, setNoticeVisible] = useState(false);
  const [noticeError, setNoticeError] = useState(false);
  useEffect(() => {
    if (showSettings) return;
    let active = true;
    const api = window.cyberNotesAPI;
    if (!api.encryptionStatus) return;
    Promise.all([api.encryptionStatus(), api.getSetting('encryption_notice_seen')])
      .then(([enabled, seen]) => {
        if (!active) return;
        setEncrypted(enabled);
        setNoticeVisible(!enabled && seen !== 'true');
      }).catch(error => logError('Could not load encryption status', error));
    return () => { active = false; };
  }, [showSettings]);
  const dismissNotice = async () => {
    try {
      if (!await window.cyberNotesAPI.setSetting('encryption_notice_seen', 'true')) throw Error('Preference rejected');
      setNoticeVisible(false);
    } catch {
      setNoticeError(true);
    }
  };
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  const [settingsFocus, setSettingsFocus] = useState<string | null>(null);
  // Settings opened from the toast gear or tray has no in-window opener, so
  // closing it returns focus to the editor instead of leaving it on <body>.
  const settingsOpenedFromSystemRef = useRef(false);
  const [showAbout, setShowAbout] = useState(false);
  const [aboutCheckNonce, setAboutCheckNonce] = useState(0);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [shortcutsOrigin, setShortcutsOrigin] = useState<'app' | 'about' | 'settings'>('app');
  const [showUnsavedExitDialog, setShowUnsavedExitDialog] = useState(false);
  const [showFirstCloseDialog, setShowFirstCloseDialog] = useState(false);
  const [firstCloseRemember, setFirstCloseRemember] = useState(false);

  const chooseFirstClose = useCallback((action: 'tray' | 'quit') => {
    setShowFirstCloseDialog(false);
    if (firstCloseRemember) setCloseToTray(action === 'tray');
    void window.cyberNotesAPI.respondFirstClose(action, firstCloseRemember);
  }, [firstCloseRemember]);

  useModalKeys({
    enabled: showFirstCloseDialog,
    // Sin botón Cancelar para no saturar: Esc desestima (se queda en la app).
    onEsc: () => setShowFirstCloseDialog(false),
    onEnter: () => chooseFirstClose('tray'),
  });

  // Espacio = Salir (mapa CyberPaste). Se omite si el foco está en un control
  // para no pelear con su comportamiento nativo (checkbox, botones).
  useEffect(() => {
    if (!showFirstCloseDialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' && (e as any).code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      e.preventDefault();
      chooseFirstClose('quit');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showFirstCloseDialog, chooseFirstClose]);
  const [layoutMode, setLayoutMode] = useState<1 | 2 | 3>(3);
  const handleToggleLayout = useCallback(() => {
    setLayoutMode(prev => prev === 1 ? 3 : (prev - 1 as 1 | 2 | 3));
  }, []);
  const [sidebarWidth, setSidebarWidth] = useState(240);
  // En ancho angosto usa automáticamente el rail de iconos. El usuario puede
  // alternarlo manualmente mientras quiera recuperar espacio para el editor.
  const [isSidebarNarrow, setIsSidebarNarrow] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < SIDEBAR_RAIL_BREAKPOINT,
  );
  const [sidebarRailOverride, setSidebarRailOverride] = useState<boolean | null>(null);
  const isSidebarRail = sidebarRailOverride ?? isSidebarNarrow;
  useEffect(() => {
    const onResize = () => setIsSidebarNarrow(window.innerWidth < SIDEBAR_RAIL_BREAKPOINT);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [isSingleColumn, setIsSingleColumn] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < SINGLE_COLUMN_BREAKPOINT,
  );
  useEffect(() => {
    const onResize = () => setIsSingleColumn(window.innerWidth < SINGLE_COLUMN_BREAKPOINT);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  // En columna única se muestra lista o editor (sin desmontar: display que
  // preserva el editor y su historial). Volver atrás conserva la selección;
  // cualquier selección nueva vuelve al editor.
  const [singleBackToList, setSingleBackToList] = useState(false);
  useEffect(() => {
    setSingleBackToList(false);
  }, [selectedNoteId]);
  const singleColumnActive = isSingleColumn && layoutMode === 3;
  const showingSingleEditor = !singleColumnActive || (!!selectedNoteId && !singleBackToList);
  const showingSingleList = !singleColumnActive || !showingSingleEditor;
  const [noteListWidth, setNoteListWidth] = useState(300);
  const [uiScale, setUiScale] = useState(1.0);
  const [bgImage, setBgImage] = useState<string | null>(null);
  const [glassBlur, setGlassBlur] = useState(0);
  const [bgOpacity, setBgOpacity] = useState(0.5);
  const [statusBarUrl, setStatusBarUrl] = useState<string | null>(null);
  const [updateNoticeVersion, setUpdateNoticeVersion] = useState<string | null>(null);
  const [updateNoticeRequest, setUpdateNoticeRequest] = useState<UpdateNoticeRequest | null>(null);
  const openUpdateNotice = useCallback((version: string) => setUpdateNoticeRequest({ version }), []);
  // The value is not rendered; the setter still tracks the native context menu state.
  const [, setContextMenu] = useState<{
    x: number;
    y: number;
    linkHref?: string;
    suggestions: string[];
    misspelledWord?: string;
  } | null>(null);
  const [rememberLastNote, setRememberLastNote] = useState(false);
  const [minimizeToTray, setMinimizeToTray] = useState(false);
  const [closeToTray, setCloseToTray] = useState(false);
  const [showLineCounter, setShowLineCounter] = useState(false);
  const [showLineGutter, setShowLineGutter] = useState(false);
  const [showWrapGuides, setShowWrapGuides] = useState(true);
  const [autosaveEnabled, setAutosaveEnabled] = useState(false);
  const [autoUnlockCapsLock, setAutoUnlockCapsLock] = useState(true);
  const [autoUnlockCapsLockTimeout, setAutoUnlockCapsLockTimeout] = useState(120);
  const [capsStatus, setCapsStatus] = useState<{ active: boolean; timeLeft: number }>({ active: false, timeLeft: 0 });
  const [capsLockSound, setCapsLockSound] = useState('cyber-beep');
  const [capsLockSoundEnabled, setCapsLockSoundEnabled] = useState(true);
  const [capsLockSoundScope, setCapsLockSoundScope] = useState('app');
  const [lockToast, setLockToast] = useState<LockToastSettings>(DEFAULT_LOCK_TOAST_SETTINGS);
  const [tabsWidthMode, setTabsWidthMode] = useState<'normal' | 'wide'>('normal');
  const [tabsMarqueeEnabled, setTabsMarqueeEnabled] = useState(true);
  const [editorFont, setEditorFont] = useState<EditorFontId>(DEFAULT_EDITOR_FONT);
  const [showMinimap, setShowMinimap] = useState(false);
  const [showWordCounter, setShowWordCounter] = useState(false);
  const [showKeyboardIndicators, setShowKeyboardIndicators] = useState(true);
  const [showFloatingToolbar, setShowFloatingToolbar] = useState(true);
  const [showImageToolbar, setShowImageToolbar] = useState(true);
  const [showTableToolbar, setShowTableToolbar] = useState(true);
  // New profiles persist their defaults in the main process. Keep the old
  // implicit selection for existing profiles that never saved this setting.
  const [hiddenToolbarIds, setHiddenToolbarIds] = useState<string[]>([...LEGACY_HIDDEN_TOOLBAR_IDS]);
  const [recentClearedAt, setRecentClearedAt] = useState(0);
  const [openedHistory, setOpenedHistory] = useState<Record<string, number>>({});
  const [triggerNewFolderSignal, setTriggerNewFolderSignal] = useState(0);
  const isLoadedRef = useRef(false);
  const settingsLoadedRef = useRef(false);
  const retryInitialLoadRef = useRef<() => Promise<void>>(async () => {});
  const contentCacheRef = useRef<Record<string, string>>({});
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchRequestRef = useRef(0);
  const statusBarUrlRef = useRef<string | null>(null);
  const rootStyleRef = useRef<HTMLDivElement | null>(null);
  const selectedNoteIdRef = useRef<string | null>(null);
  const selectedNoteRef = useRef<Note | null>(null);
  const selectedFolderIdRef = useRef<string | null>(null);
  const allNotesRef = useRef<Note[]>([]);
  const notesRef = useRef<Note[]>([]);
  const openStickyIdsRef = useRef<string[]>([]);
  const draftCacheRef = useRef<Record<string, DraftEntry>>({});
  const openedHistoryRef = useRef<Record<string, number>>({});
  const openedHistoryPersistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const justRecordedHistoryRef = useRef<string | null>(null);
  const draftFlushRef = useRef<(() => Promise<boolean>) | null>(null);
  const draftWriteChainsRef = useRef<Record<string, Promise<boolean>>>({});
  const editorExportActionsRef = useRef<NoteExportActions | null>(null);
  const persistedDraftsRef = useRef<NoteDraft[]>([]);
  const draftsLoadedRef = useRef(false);
  const allNotesLoadedRef = useRef(false);
  selectedNoteIdRef.current = selectedNoteId;
  selectedNoteRef.current = selectedNote;
  selectedFolderIdRef.current = selectedFolderId;
  allNotesRef.current = allNotes;
  notesRef.current = notes;
  openStickyIdsRef.current = openStickyIds;
  draftCacheRef.current = draftCache;
  openedHistoryRef.current = openedHistory;

  useEffect(() => {
    const draft = selectedNoteId ? draftCache[selectedNoteId] : undefined;
    setWindowTitle(draft?.title || selectedNote?.title || null, !!draft);
  }, [selectedNoteId, selectedNote?.title, draftCache]);

  const registerEditorExportActions = useCallback((actions: NoteExportActions | null) => {
    editorExportActionsRef.current = actions;
  }, []);

  const noteActionsRef = useRef<NoteActionHandlers | null>(null);
  const registerNoteActions = useCallback((actions: NoteActionHandlers | null) => {
    noteActionsRef.current = actions;
  }, []);

  const openShortcuts = useCallback((origin: 'app' | 'about' | 'settings' = 'app') => {
    if (origin === 'about') {
      setShowAbout(false);
      setAboutCheckNonce(0);
    } else if (origin === 'settings') {
      setShowSettings(false);
      setSettingsFocus(null);
    }
    setShortcutsOrigin(origin);
    setShowShortcuts(true);
  }, []);

  const closeShortcuts = useCallback(() => {
    setShowShortcuts(false);
    if (shortcutsOrigin === 'about') {
      setShortcutsOrigin('app');
      setShowAbout(true);
      return;
    }
    if (shortcutsOrigin === 'settings') {
      setShortcutsOrigin('app');
      setShowSettings(true);
      return;
    }
    window.setTimeout(() => {
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (noteActionsRef.current?.focusEditor()) return;
      const fallback = document.querySelector<HTMLElement>('.note-item[aria-selected="true"], [data-notelist-container]');
      if (fallback) restoreFocusWithoutTooltip(fallback);
    }, 0);
  }, [shortcutsOrigin]);

  const closeSettings = useCallback(() => {
    setShowSettings(false);
    setSettingsFocus(null);
    if (!settingsOpenedFromSystemRef.current) return;
    settingsOpenedFromSystemRef.current = false;
    window.setTimeout(() => {
      // Another dialog (About, lock screen) may have taken over meanwhile.
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (noteActionsRef.current?.focusEditor()) return;
      const fallback = document.querySelector<HTMLElement>('.note-item[aria-selected="true"], [data-notelist-container]');
      if (fallback) restoreFocusWithoutTooltip(fallback);
    }, 0);
  }, []);

  useEffect(() => {
    const handleExportShortcut = (event: KeyboardEvent) => {
      if (event.repeat) return;

      const ctrl = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      let action: (() => void | Promise<void>) | undefined;

      // Single-modifier export shortcuts: no combination of two modifiers.
      if (event.altKey && !ctrl) {
        if (key === 'p') action = editorExportActionsRef.current?.pdf;
        else if (key === 'k') action = editorExportActionsRef.current?.markdown;
        else if (key === 'x') action = editorExportActionsRef.current?.text;
        else if (key === 'w') action = editorExportActionsRef.current?.html;
      } else if (ctrl && !event.altKey && key === 'p') {
        action = editorExportActionsRef.current?.print;
      }

      if (!action) return;
      event.preventDefault();
      void action();
    };

    window.addEventListener('keydown', handleExportShortcut);
    return () => window.removeEventListener('keydown', handleExportShortcut);
  }, []);

  useEffect(() => {
    const trackMouse = (e: MouseEvent) => recordPointerEvent(e);
    window.addEventListener('mousedown', trackMouse, true);
    window.addEventListener('contextmenu', trackMouse, true);
    
    const runInitialLoad = async () => {
      setInitialLoadError(false);
      setNoteLoadError(false);
      settingsLoadedRef.current = false;
      try {
        await Promise.all([
          loadFolders(),
          loadAllNotes(),
          loadNotesRef.current(null),
          loadSettingsRef.current(),
        ]);
      } catch (err) {
        logError('[MainApp] Error loading initial data:', err);
        settingsLoadedRef.current = false;
        setInitialLoadError(true);
      }
    };
    retryInitialLoadRef.current = runInitialLoad;
    void runInitialLoad();
    window.cyberNotesAPI.getTrashCount().then(setTrashCount).catch((err) => {
      logError('[MainApp] Error loading trash count:', err);
    });

    // Escuchar el menú contextual desde Electron de forma global
    const unregisterContext = window.cyberNotesAPI.onContextMenuData((data) => {
      const mousePos = getLastPointerPosition({ x: data.x, y: data.y });
      let safeY = mousePos.y;
      if (safeY + 300 > window.innerHeight) safeY = window.innerHeight - 300;
      
      setContextMenu({
        x: mousePos.x,
        y: safeY,
        linkHref: data.linkURL,
        suggestions: data.suggestions || [],
        misspelledWord: data.misspelledWord || ''
      });
    });

    const unregisterSettingChanged = window.cyberNotesAPI.onSettingChanged((data) => {
      if (data.key === 'auto_unlock_caps_lock') {
        setAutoUnlockCapsLock(data.value === 'true');
      }
      if (data.key === 'confirm_leave_note_dismissed') {
        setConfirmLeaveDismissed(data.value === 'true');
      }
      if (data.key === 'minimize_to_tray') setMinimizeToTray(data.value === 'true');
      if (data.key === 'close_to_tray') setCloseToTray(data.value === 'true');
      const lockToastPatch = parseLockToastSetting(data.key, data.value);
      if (lockToastPatch) setLockToast(prev => ({ ...prev, ...lockToastPatch }));
    });

    const unregisterOpenSettings = window.cyberNotesAPI.onOpenSettings((tab?: string, focus?: string) => {
      if (isSettingsTab(tab)) {
        setSettingsTab(tab);
      }
      setSettingsFocus(typeof focus === 'string' && /^[a-z0-9-]{1,64}$/.test(focus) ? focus : null);
      settingsOpenedFromSystemRef.current = true;
      setShowSettings(true);
    });

  const unregisterOpenAbout = window.cyberNotesAPI.onOpenAbout((opts) => {
    setShowAbout(true);
    if (opts?.checkUpdates) setAboutCheckNonce((n) => n + 1);
  });

    const unregisterOpenShortcuts = window.cyberNotesAPI.onOpenShortcuts?.(() => {
      setShowSettings(false);
      setSettingsFocus(null);
      setShowAbout(false);
      setAboutCheckNonce(0);
      openShortcuts('app');
    });

    const unregisterUnsavedExit = window.cyberNotesAPI.onConfirmUnsavedExit(() => {
      setShowUnsavedExitDialog(true);
    });

    const unregisterFirstClose = window.cyberNotesAPI.onConfirmFirstClose(() => {
      setFirstCloseRemember(false);
      setShowFirstCloseDialog(true);
    });

    const unregisterNoteUpdated = window.cyberNotesAPI.onNoteUpdated?.((updatedNote) => {
      if (updatedNote.deleted_at) return;
      const meta = toNoteMeta(updatedNote);
      persistedDraftsRef.current = persistedDraftsRef.current.filter(draft => draft.note_id !== updatedNote.id);
      setDraftRecoveryQueue(prev => prev.filter(draft => draft.note_id !== updatedNote.id));
      setAllNotes(prev => {
        const exists = prev.some(n => n.id === updatedNote.id);
        if (exists) return prev.map(n => n.id === updatedNote.id ? { ...n, ...meta } : n);
        return [updatedNote, ...prev];
      });
      setNotes(prev => {
        if (selectedFolderIdRef.current === 'trash') return prev.filter(n => n.id !== updatedNote.id);
        const exists = prev.some(n => n.id === updatedNote.id);
        if (exists) return prev.map(n => n.id === updatedNote.id ? { ...n, ...meta } : n);
        return [updatedNote, ...prev];
      });
      setSelectedNote(prev => {
        if (!prev || prev.id !== updatedNote.id) return prev;
        return selectedFolderIdRef.current === 'trash' ? null : updatedNote;
      });
    });

    const unregisterNoteDeleted = window.cyberNotesAPI.onNoteDeleted?.((deletedId) => {
      setAllNotes(prev => prev.filter(n => n.id !== deletedId));
      setNotes(prev => prev.filter(n => n.id !== deletedId));
      setOpenNoteIds(prev => prev.filter(id => id !== deletedId));
      setSelectedNote(prev => (prev && prev.id === deletedId ? null : prev));
      setSelectedNoteId(prev => (prev === deletedId ? null : prev));
      delete draftCacheRef.current[deletedId];
      setDraftCache(prev => {
        if (!(deletedId in prev)) return prev;
        const next = { ...prev };
        delete next[deletedId];
        return next;
      });
      persistedDraftsRef.current = persistedDraftsRef.current.filter(draft => draft.note_id !== deletedId);
      setDraftRecoveryQueue(prev => prev.filter(draft => draft.note_id !== deletedId));
      setTrashCount(prev => prev + 1);
      if (selectedFolderIdRef.current === 'trash') {
        window.cyberNotesAPI.getTrashNotes().then(trash => setNotes(trash.map(toNoteMeta)));
      }
    });

    const unregisterStickyFocus = window.cyberNotesAPI.onStickyFocusNote?.((targetNoteId) => {
      setSelectedNoteId(targetNoteId);
      setOpenNoteIds(prev => prev.includes(targetNoteId) ? prev : [...prev, targetNoteId]);
    });

    let stickyListenerActive = true;
    window.cyberNotesAPI.getOpenStickyNotes().then((ids) => {
      if (stickyListenerActive && Array.isArray(ids)) {
        openStickyIdsRef.current = ids;
        setOpenStickyIds(ids);
      }
    });
    const unregisterStickyList = window.cyberNotesAPI.onStickyListChanged((ids) => {
      if (stickyListenerActive && Array.isArray(ids)) {
        openStickyIdsRef.current = ids;
        setOpenStickyIds(ids);
      }
    });

    const closeMenu = () => setContextMenu(null);
    window.addEventListener('click', closeMenu);

    return () => {
      window.removeEventListener('mousedown', trackMouse, true);
      window.removeEventListener('contextmenu', trackMouse, true);
      window.removeEventListener('click', closeMenu);
      if (unregisterContext) unregisterContext();
      if (unregisterSettingChanged) unregisterSettingChanged();
      if (unregisterOpenSettings) unregisterOpenSettings();
      if (unregisterOpenAbout) unregisterOpenAbout();
      if (unregisterOpenShortcuts) unregisterOpenShortcuts();
      if (unregisterUnsavedExit) unregisterUnsavedExit();
      if (unregisterFirstClose) unregisterFirstClose();
      if (unregisterNoteUpdated) unregisterNoteUpdated();
      if (unregisterNoteDeleted) unregisterNoteDeleted();
      if (unregisterStickyFocus) unregisterStickyFocus();
      stickyListenerActive = false;
      unregisterStickyList();
    };
  }, [openShortcuts]);



  // Detector de links vía mousemove (throttled con rAF)
  useEffect(() => {
    let raf = 0;
    const handleMouseMove = (e: MouseEvent) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const link = el?.closest('a');
        let next: string | null = null;
        if (link && link.href) {
          const url = link.href;
          if (url.startsWith('http') || url.startsWith('https') || url.startsWith('mailto:') || url.includes('www.')) {
            next = url;
          }
        }
        if (statusBarUrlRef.current !== next) {
          statusBarUrlRef.current = next;
          setStatusBarUrl(next);
        }
      });
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // Guardar última nota y sesión de pestañas si la opción está activa
  useEffect(() => {
    if (isLoadedRef.current && rememberLastNote) {
      window.cyberNotesAPI.setSetting('last_note_id', selectedNoteId ?? '');
    }
  }, [selectedNoteId, rememberLastNote]);

  useEffect(() => {
    if (isLoadedRef.current && rememberLastNote) {
      window.cyberNotesAPI.setSetting('open_note_ids', openNoteIds.join(','));
    }
  }, [openNoteIds, rememberLastNote]);

  // Sincronizar selectedNoteId con openNoteIds
  useEffect(() => {
    if (selectedNoteId && selectedFolderId !== 'trash') {
      setOpenNoteIds(prev => {
        if (prev.includes(selectedNoteId)) return prev;
        return [...prev, selectedNoteId];
      });
    }
  }, [selectedNoteId, selectedFolderId]);

  // Registrar el momento en que se abre cada nota (para el panel de recientes → "Abiertas").
  // El estado se actualiza de inmediato (la UI lo necesita), pero el stringify +
  // escritura a disco va con debounce fuera del camino crítico de cada click.
  // El click ya registra en su propio batch; este efecto cubre las demás vías
  // (restaurar sesión, cerrar pestaña, lista) y se salta el caso ya registrado.
  useEffect(() => {
    if (!isLoadedRef.current || !selectedNoteId || selectedFolderId === 'trash') return;
    if (justRecordedHistoryRef.current === selectedNoteId) {
      justRecordedHistoryRef.current = null;
      return;
    }
    setOpenedHistory(prev => ({ ...prev, [selectedNoteId]: Date.now() }));
    if (openedHistoryPersistTimer.current) clearTimeout(openedHistoryPersistTimer.current);
    openedHistoryPersistTimer.current = setTimeout(() => {
      openedHistoryPersistTimer.current = null;
      window.cyberNotesAPI
        .setSetting('opened_history', JSON.stringify(openedHistoryRef.current))
        .catch(() => {});
    }, 1500);
  }, [selectedNoteId, selectedFolderId]);

  // Al cerrar la app, vaciar un persist pendiente para no perder el último tramo.
  useEffect(() => () => {
    if (openedHistoryPersistTimer.current) {
      clearTimeout(openedHistoryPersistTimer.current);
      openedHistoryPersistTimer.current = null;
      window.cyberNotesAPI
        .setSetting('opened_history', JSON.stringify(openedHistoryRef.current))
        .catch(() => {});
    }
  }, []);

  const loadSettings = async () => {
    // Anti-doble ejecución (StrictMode en dev monta los efectos dos veces):
    // la segunda copia llegaba tarde con setNoteLoading(true) cuando la primera
    // ya había resuelto, y como la nota no cambiaba el loader quedaba infinito.
    if (settingsLoadedRef.current) return;
    settingsLoadedRef.current = true;
    await loadDrafts();
    const s = await window.cyberNotesAPI.getSettings([
      'ui_scale', 'bg_image', 'glass_blur', 'bg_opacity', 'auto_lock_minutes',
      'remember_last_note', 'minimize_to_tray', 'close_to_tray', 'show_line_counter', 'show_line_gutter', 'show_wrap_guides', 'autosave_enabled',
      'confirm_leave_note_dismissed', 'auto_unlock_caps_lock', 'auto_unlock_caps_lock_timeout',
      'caps_lock_sound', 'caps_lock_sound_scope', 'caps_lock_sound_enabled', 'tabs_width_mode', 'tabs_marquee_enabled', 'show_minimap',
      'caps_lock_toast_enabled', 'caps_lock_toast_keys', 'caps_lock_toast_anchor', 'caps_lock_toast_anchors', 'caps_lock_toast_monitor',
      'caps_lock_toast_duration_ms', 'caps_lock_toast_opacity', 'caps_lock_toast_show_settings_button', 'caps_lock_toast_animations',
      'caps_lock_toast_hide_fullscreen',
      'show_word_counter', 'show_keyboard_indicators', 'show_floating_toolbar', 'show_image_toolbar', 'show_table_toolbar', 'toolbar_hidden_ids', 'recent_cleared_at', 'opened_history', 'open_note_ids', 'last_note_id',
      'editor_font',
    ]);

    if (s.ui_scale) setUiScale(parseFloat(s.ui_scale));
    if (s.bg_image) setBgImage(s.bg_image);
    if (s.glass_blur) setGlassBlur(parseFloat(s.glass_blur));
    if (s.bg_opacity) setBgOpacity(parseFloat(s.bg_opacity));

    const isRemember = s.remember_last_note === 'true';
    setRememberLastNote(isRemember);
    setMinimizeToTray(s.minimize_to_tray === 'true');
    setCloseToTray(s.close_to_tray === 'true');

    setShowLineGutter(s.show_line_gutter === 'true');
    if (s.show_wrap_guides === null) setShowWrapGuides(true);
    else setShowWrapGuides(s.show_wrap_guides === 'true');
    setShowLineCounter(s.show_line_counter === 'true');
    setAutosaveEnabled(s.autosave_enabled === 'true');
    setConfirmLeaveDismissed(s.confirm_leave_note_dismissed === 'true');
    setAutoUnlockCapsLock(s.auto_unlock_caps_lock === 'true');
    if (s.auto_unlock_caps_lock_timeout) setAutoUnlockCapsLockTimeout(parseInt(s.auto_unlock_caps_lock_timeout));
    const storedCapsSound = s.caps_lock_sound || 'cyber-beep';
    if (storedCapsSound === 'off') {
      // Older builds stored "off" as a preset; migrate it to the sound toggle.
      setCapsLockSound('cyber-beep');
      setCapsLockSoundEnabled(false);
      void window.cyberNotesAPI.setSetting('caps_lock_sound', 'cyber-beep').catch(() => {});
      void window.cyberNotesAPI.setSetting('caps_lock_sound_enabled', 'false').catch(() => {});
    } else {
      setCapsLockSound(storedCapsSound);
      setCapsLockSoundEnabled(s.caps_lock_sound_enabled !== 'false');
    }
    setCapsLockSoundScope(s.caps_lock_sound_scope || 'app');
    setLockToast(parseLockToastSettings(s));
    if (s.tabs_width_mode) setTabsWidthMode(s.tabs_width_mode as 'normal' | 'wide');
    setTabsMarqueeEnabled(s.tabs_marquee_enabled !== 'false');
    if (s.editor_font) {
      setEditorFont(s.editor_font as EditorFontId);
      applyEditorFont(s.editor_font);
    }
    if (s.show_minimap) setShowMinimap(s.show_minimap === 'true');
    setShowWordCounter(s.show_word_counter === 'true');
    setShowKeyboardIndicators(s.show_keyboard_indicators !== 'false');
    if (s.show_floating_toolbar === null) setShowFloatingToolbar(true);
    else setShowFloatingToolbar(s.show_floating_toolbar === 'true');
    setShowImageToolbar(s.show_image_toolbar !== 'false');
    setShowTableToolbar(s.show_table_toolbar !== 'false');
    if (s.toolbar_hidden_ids) {
      try {
        const parsed: unknown = JSON.parse(s.toolbar_hidden_ids);
        if (Array.isArray(parsed)) {
          setHiddenToolbarIds(parsed.filter((x): x is string => typeof x === 'string' && isToolbarItemId(x)));
        }
      } catch {
        /* ignorar JSON corrupto */
      }
    }
    if (s.recent_cleared_at) setRecentClearedAt(parseInt(s.recent_cleared_at));
    if (s.opened_history) {
      try { setOpenedHistory(JSON.parse(s.opened_history)); } catch { /* ignorar JSON corrupto */ }
    }

    if (isRemember) {
      const savedIdsStr = s.open_note_ids;
      if (savedIdsStr) {
        const savedIds = savedIdsStr.split(',').filter(id => id.trim() !== '');
        if (savedIds.length > 0) {
          setOpenNoteIds(savedIds);
          const lastId = s.last_note_id;
          if (lastId && savedIds.includes(lastId)) {
            setSelectedNoteId(lastId);
          } else if (lastId === '') {
            setSelectedNoteId(null);
          } else {
            setSelectedNoteId(savedIds[0]);
          }
          // loadFullNote pondrá noteLoading=false al terminar
          setNoteLoading(lastId !== '');
        } else {
          setNoteLoading(false);
        }
      } else if (s.last_note_id) {
        setOpenNoteIds([s.last_note_id]);
        setSelectedNoteId(s.last_note_id);
        setNoteLoading(true);
      } else {
        setNoteLoading(false);
      }
    } else {
      setNoteLoading(false);
    }
    // Marcar que la carga inicial de base de datos ha concluido con éxito
    isLoadedRef.current = true;
    setSessionReady(true);
  };

  const loadFolders = async () => {
    const f = await window.cyberNotesAPI.getFolders();
    // Migrar iconos antiguos (emoji) a nuevos nombres
    const migratedFolders = f.map(folder => ({
      ...folder,
      icon: migrateIcon(folder.icon),
    }));
    setFolders(migratedFolders);
    
    // Guardar cambios migridos si es necesario
    const needsMigration = f.some(folder => EMOJI_TO_ICON_MAP[folder.icon]);
    if (needsMigration) {
      for (const folder of migratedFolders) {
        await window.cyberNotesAPI.updateFolder(folder);
      }
    }
  };

  const loadAllNotes = async () => {
    const all = await window.cyberNotesAPI.getAllNotes();
    const metas = all.map(toNoteMeta);
    allNotesLoadedRef.current = true;
    allNotesRef.current = metas;
    setAllNotes(metas);
    if (draftsLoadedRef.current) {
      setDraftRecoveryQueue(
        persistedDraftsRef.current.filter(draft => all.some(note => note.id === draft.note_id && !note.deleted_at))
      );
    }
  };

  const loadDrafts = async () => {
    try {
      const drafts = await window.cyberNotesAPI.getDrafts();
      persistedDraftsRef.current = drafts;
      draftsLoadedRef.current = true;
      if (allNotesLoadedRef.current) {
        setDraftRecoveryQueue(
          drafts.filter(draft => allNotesRef.current.some(note => note.id === draft.note_id && !note.deleted_at))
        );
      }
    } catch (err) {
      logError('[MainApp] Error loading drafts:', err);
    }
  };

  const loadNotes = async (folderId: string | null) => {
    let n: Note[];
    if (folderId === 'trash') {
      n = searchQuery
        ? await window.cyberNotesAPI.searchTrashNotes(searchQuery)
        : await window.cyberNotesAPI.getTrashNotes();
    } else if (searchQuery) {
      n = await window.cyberNotesAPI.searchNotes(searchQuery);
    } else {
      n = await window.cyberNotesAPI.getNotesByFolder(folderId);
    }
    setNotes(n.map(toNoteMeta));
  };

  // La vista de adhesivas depende de ventanas abiertas, no de la carpeta de la nota.
  useEffect(() => {
    if (selectedFolderId !== 'sticky' || searchQuery) return;
    const stickyNotes = allNotes.filter(note => openStickyIds.includes(note.id));
    setNotes(stickyNotes);
  }, [selectedFolderId, searchQuery, allNotes, openStickyIds]);

  /** Carga content completo de una nota (cache en memoria para pestañas abiertas). */
  // Latest-value refs: the mount subscription below registers once but must
  // call the current loaders, which read the latest state.
  const loadNotesRef = useRef(loadNotes);
  loadNotesRef.current = loadNotes;
  const loadSettingsRef = useRef(loadSettings);
  loadSettingsRef.current = loadSettings;

  const loadFullNote = useCallback(async (id: string | null) => {
    setNoteLoadError(false);
    if (!id) {
      setSelectedNote(null);
      setNoteLoading(false);
      return;
    }
    const meta = allNotesRef.current.find(n => n.id === id) || notesRef.current.find(n => n.id === id);
    const activeDraft = draftCacheRef.current[id];
    if (activeDraft && meta) {
      contentCacheRef.current[id] = activeDraft.content;
      setSelectedNote({ ...meta, title: activeDraft.title, content: activeDraft.content });
      setNoteLoading(false);
      return;
    }
    const cached = contentCacheRef.current[id];
    if (cached !== undefined && meta) {
      setSelectedNote({ ...meta, content: cached });
      setNoteLoading(false);
      return;
    }
    // Mantener la nota anterior en pantalla; solo marcar carga
    setNoteLoading(true);
    let full: Note | null | undefined;
    try {
      full = await window.cyberNotesAPI.getNoteById(id);
    } catch (err) {
      logError('[MainApp] Error loading note:', err);
      if (selectedNoteIdRef.current === id) {
        setNoteLoading(false);
        setNoteLoadError(true);
      }
      return;
    }
    if (!full || selectedNoteIdRef.current !== id) {
      // Otra navegación ganó la carrera: no apagar loading aquí si el id ya cambió.
      // Si la nota ya no existe, limpiar la selección: quedarse con el loader
      // infinito sería peor que volver a la bienvenida.
      if (selectedNoteIdRef.current === id) {
        setSelectedNoteId(null);
        setSelectedNote(null);
        setNoteLoading(false);
      }
      return;
    }
    const latestDraft = draftCacheRef.current[id];
    if (latestDraft) {
      contentCacheRef.current[id] = latestDraft.content;
      setSelectedNote({
        ...toNoteMeta(full),
        title: latestDraft.title,
        content: latestDraft.content,
      });
      setNoteLoading(false);
      return;
    }
    contentCacheRef.current[id] = full.content || '';
    setSelectedNote({ ...toNoteMeta(full), content: full.content || '' });
    setNoteLoading(false);
  }, []);

  /** Intento síncrono de resolver la nota desde cache (borrador o contenido de
      pestañas abiertas). Devuelve cómo se resolvió (o null si hay que ir a disco),
      para que el click no pase por el estado de loading intermedio. */
  const applyCachedNote = useCallback((id: string | null): 'draft' | 'cache' | 'cleared' | null => {
    if (!id) {
      setSelectedNote(null);
      setNoteLoading(false);
      return 'cleared';
    }
    const meta = allNotesRef.current.find(n => n.id === id) || notesRef.current.find(n => n.id === id);
    if (!meta) return null;
    const activeDraft = draftCacheRef.current[id];
    if (activeDraft) {
      contentCacheRef.current[id] = activeDraft.content;
      setSelectedNote({ ...meta, title: activeDraft.title, content: activeDraft.content });
      setNoteLoading(false);
      return 'draft';
    }
    const cached = contentCacheRef.current[id];
    if (cached !== undefined) {
      setSelectedNote({ ...meta, content: cached });
      setNoteLoading(false);
      return 'cache';
    }
    return null;
  }, []);

  // useLayoutEffect: con cache, actualiza selectedNote antes del paint (sin flash a bienvenida)
  // Fast path síncrono para pestañas abiertas: evita el render intermedio con
  // overlay de loading (backdrop-blur) cuando el contenido ya está en memoria.
  useLayoutEffect(() => {
    if (selectedNoteRef.current?.id === selectedNoteId) {
      if (!selectedNoteId) setSelectedNote(null);
      setNoteLoading(false);
      if (selectedNoteId) tabSwitchResolve(selectedNoteId, 'sync-other');
      return;
    }
    const applied = applyCachedNote(selectedNoteId);
    if (applied) {
      if (selectedNoteId) tabSwitchResolve(selectedNoteId, applied);
      return;
    }
    if (selectedNoteId) tabSwitchResolve(selectedNoteId, 'async-miss');
    let cancelled = false;
    (async () => {
      if (cancelled) return;
      await loadFullNote(selectedNoteId);
    })();
    return () => { cancelled = true; };
  }, [selectedNoteId, applyCachedNote, loadFullNote]);

  const queueDraftWrite = useCallback((id: string, draft: DraftEntry) => {
    const note = allNotesRef.current.find(item => item.id === id);
    if (!note) return Promise.resolve(false);

    const payload: NoteDraft = {
      note_id: id,
      title: draft.title,
      content: draft.content,
      base_updated_at: draft.baseUpdatedAt || note.updated_at,
      updated_at: draft.updatedAt,
    };
    const previous = draftWriteChainsRef.current[id] ?? Promise.resolve(true);
    const next = previous
      .catch(() => false)
      .then(() => window.cyberNotesAPI?.saveDraft?.(payload) ?? false);
    draftWriteChainsRef.current[id] = next;
    next.catch(err => {
      logError(`[MainApp] Error saving draft ${id}:`, err);
    }).finally(() => {
      if (draftWriteChainsRef.current[id] === next) {
        delete draftWriteChainsRef.current[id];
      }
    });
    return next;
  }, []);

  const registerDraftFlush = useCallback((flush: (() => Promise<boolean>) | null) => {
    draftFlushRef.current = flush;
  }, []);

  const clearDraftState = useCallback((id: string, removeFromRecoveryQueue = true, keepContentCache = false) => {
    delete draftCacheRef.current[id];
    // OJO: al guardar (keepContentCache) se conserva contentCache porque ya trae
    // lo recién persistido. Evictarla ahí forzaba recarga desde disco + loader
    // con blur cada vez que se volvía a una pestaña ya visitada. Al descartar,
    // cerrar o eliminar se evicta para no servir contenido obsoleto.
    if (!keepContentCache) {
      delete contentCacheRef.current[id];
    }
    persistedDraftsRef.current = persistedDraftsRef.current.filter(draft => draft.note_id !== id);
    setDraftCache(prev => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (removeFromRecoveryQueue) {
      setDraftRecoveryQueue(prev => prev.filter(draft => draft.note_id !== id));
    }
  }, []);

  const prepareForLock = useCallback(async () => {
    try {
      await draftFlushRef.current?.();
      await Promise.all(Object.values(draftWriteChainsRef.current));

      const finalWrites = Object.entries(draftCacheRef.current).map(([id, draft]) => {
        const note = allNotesRef.current.find(item => item.id === id);
        if (!note) return Promise.resolve(false);
        return window.cyberNotesAPI.saveDraft({
          note_id: id,
          title: draft.title,
          content: draft.content,
          base_updated_at: draft.baseUpdatedAt || note.updated_at,
          updated_at: draft.updatedAt,
        }, true);
      });
      await Promise.all(finalWrites);
    } catch (err) {
      logError('[MainApp] Error preparing drafts before lock:', err);
    }
  }, []);

  useEffect(() => {
    if (!onRegisterLockPreparation) return;
    return onRegisterLockPreparation(prepareForLock);
  }, [onRegisterLockPreparation, prepareForLock]);

  const handleSelectFolder = async (folderId: string | null) => {
    setSelectedFolderId(folderId);
    setSearchQuery('');
    if (folderId === 'sticky') {
      const stickyNotes = allNotesRef.current.filter(note => openStickyIdsRef.current.includes(note.id));
      setNotes(stickyNotes);
      return;
    }
    if (folderId === 'trash') {
      const trash = await window.cyberNotesAPI.getTrashNotes();
      setNotes(trash.map(toNoteMeta));
      setSelectedNoteId(null);
      setSelectedNote(null);
      return;
    }
    const n = await window.cyberNotesAPI.getNotesByFolder(folderId);
    setNotes(n.map(toNoteMeta));
  };

  const patchNoteMeta = useCallback((updated: Note) => {
    const meta = toNoteMeta(updated);
    setNotes(prev => prev.map(n => n.id === meta.id ? { ...n, ...meta } : n));
    setAllNotes(prev => prev.map(n => n.id === meta.id ? { ...n, ...meta } : n));
  }, []);

  const handleRenameNote = async (id: string, title: string) => {
    const note = allNotes.find(n => n.id === id);
    if (!note) return;
    title = clampNoteTitle(title);
    
    // Si la nota posee borrador en caché, actualizamos el título del borrador
    if (draftCache[id]) {
      setDraftCache(prev => ({
        ...prev,
        [id]: { ...prev[id], title }
      }));
    }
    
    const content = contentCacheRef.current[id] ?? (await window.cyberNotesAPI.getNoteById(id))?.content ?? '';
    contentCacheRef.current[id] = content;
    const updated = { ...note, title, content, updated_at: new Date().toISOString() };
    patchNoteMeta(updated);
    if (selectedNoteId === id) {
      setSelectedNote(prev => prev ? { ...prev, title, updated_at: updated.updated_at } : prev);
    }
    await window.cyberNotesAPI.saveNote(updated);
    clearDraftState(id);
  };

  const handleSearch = useCallback((q: string) => {
    setSearchQuery(q);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    const requestId = ++searchRequestRef.current;
    const folderId = selectedFolderId;
    searchTimerRef.current = setTimeout(async () => {
      if (requestId !== searchRequestRef.current) return;
      if (!q) {
        if (folderId === 'sticky') {
          setNotes(allNotesRef.current.filter(note => openStickyIdsRef.current.includes(note.id)));
          return;
        }
        if (folderId === 'trash') {
          const trash = await window.cyberNotesAPI.getTrashNotes();
          if (requestId !== searchRequestRef.current) return;
          setNotes(trash.map(toNoteMeta));
          return;
        }
        const n = await window.cyberNotesAPI.getNotesByFolder(folderId);
        if (requestId !== searchRequestRef.current) return;
        setNotes(n.map(toNoteMeta));
        return;
      }
      const n = folderId === 'trash'
        ? await window.cyberNotesAPI.searchTrashNotes(q)
        : await window.cyberNotesAPI.searchNotes(q);
      if (requestId !== searchRequestRef.current) return;
      const visible = folderId === 'sticky'
        ? n.filter(note => openStickyIdsRef.current.includes(note.id))
        : n;
      setNotes(visible.map(toNoteMeta));
    }, 250);
  }, [selectedFolderId]);

  // A folder change cancels any in-flight search for the previous folder.
  useEffect(() => () => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    searchRequestRef.current += 1;
  }, [selectedFolderId]);

  const handleCreateNote = useCallback(async (kind: 'note' | 'floating' | 'favorite' = 'note') => {
    const createFloating = kind === 'floating';
    if (createFloating) {
      try {
        const newId = await window.cyberNotesAPI.createAndOpenStickyNote();
        if (newId) {
          const now = new Date().toISOString();
          const meta = toNoteMeta({
            id: newId,
            folder_id: null,
            title: TRANSLATIONS[language].noteList.newFloatingNote,
            content: '',
            preview: '',
            thumb: '',
            pinned: 0,
            created_at: now,
            updated_at: now,
          });
          contentCacheRef.current[newId] = '';
          setAllNotes(prev => prev.some(n => n.id === newId) ? prev : [meta, ...prev]);
          setNotes(prev => prev.some(n => n.id === newId) ? prev : [meta, ...prev]);
          setOpenNoteIds(prev => insertTabAfter(prev, newId, selectedNoteIdRef.current));
          setSelectedNote({ ...meta, content: '' });
          setSelectedNoteId(newId);
        }
      } catch (err) {
        logError('[MainApp] Error creating sticky note:', err);
      }
      return;
    }

    const createFavorite = kind === 'favorite';
    const now = new Date().toISOString();
    const newNote: Note = {
      id: window.crypto.randomUUID(),
      folder_id: (selectedFolderId === 'floating' || selectedFolderId === 'favorites' || selectedFolderId === 'sticky')
        ? null
        : selectedFolderId,
      title: TRANSLATIONS[language].emptyState.newNote,
      content: '',
      preview: '',
      thumb: '',
      pinned: createFavorite ? 1 : 0,
      created_at: now,
      updated_at: now,
    };
    try {
      const saved = await window.cyberNotesAPI.saveNote(newNote);
      contentCacheRef.current[saved.id] = saved.content || '';
      const meta = toNoteMeta(saved);
      setNotes(prev => [meta, ...prev]);
      setAllNotes(prev => [meta, ...prev]);
      setOpenNoteIds(prev => insertTabAfter(prev, saved.id, selectedNoteIdRef.current));
      setSelectedNote({ ...meta, content: saved.content || '' });
      if (selectedFolderId === 'sticky' || selectedFolderId === 'favorites' || selectedFolderId === 'floating') {
        setSelectedFolderId(null);
      }
      setFocusTitleNoteId(saved.id);
      setSelectedNoteId(saved.id);
    } catch (err) {
      logError('[MainApp] Error creating note:', err);
    }
  }, [selectedFolderId, language]);

  /** Duplica una nota como gemela idéntica (carpeta, favorito y flotante) y la abre. */
  const handleDuplicateNote = useCallback(async (id: string) => {
    const meta = allNotesRef.current.find(n => n.id === id) || notesRef.current.find(n => n.id === id);
    if (!meta) return;
    const full = await window.cyberNotesAPI.getNoteById(id).catch(() => null);
    const now = new Date().toISOString();
    const baseTitle = full?.title ?? meta.title;
    const copy: Note = {
      id: window.crypto.randomUUID(),
      folder_id: full?.folder_id ?? meta.folder_id,
      title: `${baseTitle} ${TRANSLATIONS[language].main.copy}`.slice(0, NOTE_TITLE_MAX_LENGTH),
      content: full?.content ?? '',
      preview: full?.preview ?? meta.preview ?? '',
      thumb: full?.thumb ?? meta.thumb ?? '',
      pinned: full?.pinned ?? meta.pinned ?? 0,
      created_at: now,
      updated_at: now,
    };
    await window.cyberNotesAPI.saveNote(copy);
    const copyMeta = toNoteMeta(copy);
    contentCacheRef.current[copy.id] = copy.content || '';
    setAllNotes(prev => [copyMeta, ...prev]);
    setNotes(prev => [copyMeta, ...prev]);
    setOpenNoteIds(prev => insertTabAfter(prev, copy.id, selectedNoteIdRef.current));
    setSelectedNote({ ...copyMeta, content: copy.content || '' });
    setSelectedNoteId(copy.id);
    if (openStickyIdsRef.current.includes(id)) {
      await window.cyberNotesAPI.openStickyNote(copy.id).catch(() => {});
    }
  }, [language]);

  const handleSaveNote = useCallback(async (note: Note) => {
    const thumb = note.thumb || extractThumb(note.content);
    const updated = { ...note, thumb, updated_at: new Date().toISOString() };
    contentCacheRef.current[updated.id] = updated.content || '';
    patchNoteMeta(updated);
    setSelectedNote(prev => (prev && prev.id === updated.id ? updated : prev));
    const pendingDraftWrite = draftWriteChainsRef.current[updated.id];
    if (pendingDraftWrite) await pendingDraftWrite.catch(() => false);
    await window.cyberNotesAPI.saveNote(updated);

    if (selectedFolderId === 'favorites' && updated.pinned !== 1 && !searchQuery) {
      setNotes(prev => prev.filter(n => n.id !== updated.id));
    }
    
    // Al guardar exitosamente, eliminamos la nota del caché de borradores sucios
    // (conservando el contenido en cache: la pestaña sigue abierta).
    clearDraftState(updated.id, true, true);
  }, [clearDraftState, patchNoteMeta, selectedFolderId, searchQuery]);

  const handleEditDraft = useCallback((id: string, title: string, content: string) => {
    const previous = draftCacheRef.current[id];
    const note = allNotesRef.current.find(item => item.id === id);
    const draft: DraftEntry = {
      title,
      content,
      baseUpdatedAt: previous?.baseUpdatedAt || note?.updated_at || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    contentCacheRef.current[id] = content;
    draftCacheRef.current = { ...draftCacheRef.current, [id]: draft };
    setDraftCache(prev => {
      const cur = prev[id];
      if (cur && cur.title === title && cur.content === content) return prev;
      return { ...prev, [id]: draft };
    });
    return queueDraftWrite(id, draft).then(() => undefined);
  }, [queueDraftWrite]);

  const handleDiscardDraft = useCallback(async (id: string) => {
    const pendingDraftWrite = draftWriteChainsRef.current[id];
    if (pendingDraftWrite) await pendingDraftWrite.catch(() => false);
    const deleted = await window.cyberNotesAPI.deleteDraft(id);
    if (!deleted) return;
    clearDraftState(id);
    if (selectedNoteIdRef.current === id) {
      setDraftRecoveryNonce(prev => prev + 1);
    }
  }, [clearDraftState]);

  const resolveDraftRecovery = useCallback(async (continueDraft: boolean) => {
    const draft = draftRecoveryQueue[0];
    if (!draft) return;

    const note = allNotesRef.current.find(item => item.id === draft.note_id);
    if (!note) {
      await window.cyberNotesAPI.deleteDraft(draft.note_id);
      clearDraftState(draft.note_id, false);
      setDraftRecoveryQueue(prev => prev.slice(1));
      return;
    }

    if (continueDraft) {
      const entry: DraftEntry = {
        title: draft.title,
        content: draft.content,
        baseUpdatedAt: draft.base_updated_at,
        updatedAt: draft.updated_at,
      };
      draftCacheRef.current = { ...draftCacheRef.current, [draft.note_id]: entry };
      contentCacheRef.current[draft.note_id] = draft.content;
      setDraftCache(prev => ({ ...prev, [draft.note_id]: entry }));
      setSelectedNote(prev => (
        prev && prev.id === draft.note_id
          ? { ...prev, title: draft.title, content: draft.content }
          : prev
      ));
      setDraftRecoveryNonce(prev => prev + 1);
      setSelectedFolderId(prev => prev === 'sticky' ? prev : note.folder_id);
      setOpenNoteIds(prev => prev.includes(draft.note_id) ? prev : [...prev, draft.note_id]);
      setSelectedNoteId(draft.note_id);
    } else {
      await window.cyberNotesAPI.deleteDraft(draft.note_id);
      clearDraftState(draft.note_id, false);
      if (selectedNoteIdRef.current === draft.note_id) {
        setDraftRecoveryNonce(prev => prev + 1);
      }
    }

    persistedDraftsRef.current = persistedDraftsRef.current.filter(item => item.note_id !== draft.note_id);
    setDraftRecoveryQueue(prev => prev.slice(1));
    // Asegurar la carga tras resolver: si el id no cambió, el efecto no
    // re-dispara y el loader quedaría colgado (visto al arrancar).
    const currentId = selectedNoteIdRef.current;
    if (currentId) void loadFullNote(currentId);
  }, [draftRecoveryQueue, clearDraftState, loadFullNote]);

  useModalKeys({
    enabled: draftRecoveryQueue.length > 0,
    onEsc: () => { void resolveDraftRecovery(false); },
    onEnter: () => { void resolveDraftRecovery(true); },
  });

  // Guard de navegación (Caso A): si dejamos una nota con borrador en modo manual,
  // pedimos confirmación antes de cambiar de nota/pestaña.
  const handleAttemptSelectNote = useCallback((targetId: string | null) => {
    // Re-elegir la actual saliendo del "atrás": vuelve al editor sin cambiar nada.
    if (targetId === selectedNoteIdRef.current) {
      if (singleBackToList) setSingleBackToList(false);
      return;
    }
    const currentId = selectedNoteIdRef.current;
    if (!autosaveEnabled && currentId && draftCacheRef.current[currentId] && !confirmLeaveDismissed) {
      setDontAskChecked(false);
      setPendingNavNoteId({ id: targetId });
      return;
    }
    // Fast path: contenido en cache (pestañas abiertas) se resuelve en el mismo
    // batch del click, un solo render sin overlay de loading intermedio.
    // El historial de recientes también entra al batch para no pagar otro render.
    const applied = applyCachedNote(targetId);
    if (targetId && isLoadedRef.current && selectedFolderId !== 'trash') {
      setOpenedHistory(prev => ({ ...prev, [targetId]: Date.now() }));
      justRecordedHistoryRef.current = targetId;
      if (openedHistoryPersistTimer.current) clearTimeout(openedHistoryPersistTimer.current);
      openedHistoryPersistTimer.current = setTimeout(() => {
        openedHistoryPersistTimer.current = null;
        window.cyberNotesAPI
          .setSetting('opened_history', JSON.stringify(openedHistoryRef.current))
          .catch(() => {});
      }, 1500);
    }
    if (targetId) tabSwitchStart(targetId, applied ?? 'pending');
    selectedNoteIdRef.current = targetId;
    setSelectedNoteId(targetId);
  }, [selectedFolderId, autosaveEnabled, confirmLeaveDismissed, applyCachedNote, singleBackToList]);

  const handleDeselectNote = useCallback(async () => {
    const sourceId = selectedNoteIdRef.current;
    try {
      // Include the editor's latest keystrokes before checking its draft guard.
      await draftFlushRef.current?.();
      if (selectedNoteIdRef.current === sourceId) handleAttemptSelectNote(null);
    } catch (error) {
      logError('[MainApp] Could not prepare the note for deselection:', error);
    }
  }, [handleAttemptSelectNote]);

  const dismissLeaveNav = useCallback(() => setPendingNavNoteId(null), []);

  const saveAndLeaveNav = useCallback(async () => {
    const draft = selectedNoteId ? draftCache[selectedNoteId] : null;
    if (selectedNote && draft) {
      await handleSaveNote({ ...selectedNote, title: draft.title, content: draft.content });
    }
    if (dontAskChecked) {
      await window.cyberNotesAPI.setSetting('confirm_leave_note_dismissed', 'true');
      setConfirmLeaveDismissed(true);
    }
    const target = pendingNavNoteId;
    setPendingNavNoteId(null);
    if (target) { applyCachedNote(target.id); setSelectedNoteId(target.id); }
  }, [selectedNoteId, draftCache, selectedNote, handleSaveNote, dontAskChecked, pendingNavNoteId, applyCachedNote]);

  const discardAndLeaveNav = useCallback(async () => {
    if (selectedNoteId) await handleDiscardDraft(selectedNoteId);
    if (dontAskChecked) {
      await window.cyberNotesAPI.setSetting('confirm_leave_note_dismissed', 'true');
      setConfirmLeaveDismissed(true);
    }
    const target = pendingNavNoteId;
    setPendingNavNoteId(null);
    if (target) { applyCachedNote(target.id); setSelectedNoteId(target.id); }
  }, [selectedNoteId, handleDiscardDraft, dontAskChecked, pendingNavNoteId, applyCachedNote]);

  useModalKeys({
    enabled: !!pendingNavNoteId,
    onEsc: dismissLeaveNav,
    onEnter: () => { void saveAndLeaveNav(); },
  });

  // Espacio = Salir sin guardar (consistencia con el cierre inicial). Se omite
  // con foco en controles para no pelear con su nativo (checkbox, botones).
  useEffect(() => {
    if (!pendingNavNoteId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' && (e as any).code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      e.preventDefault();
      void discardAndLeaveNav();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pendingNavNoteId, discardAndLeaveNav]);

  const handleReorderTabs = useCallback((fromId: string, toId: string, edge: 'before' | 'after') => {
    setOpenNoteIds(prev => reorderTabs(prev, fromId, toId, edge));
  }, []);

  const executeCloseTabs = useCallback((ids: string[]) => {
    const closingIds = new Set(ids);
    setClosedTabHistory(prev => [
      ...prev.filter(id => !closingIds.has(id)),
      ...ids,
    ].slice(-20));
    setOpenNoteIds(prev => {
      const filtered = prev.filter(noteId => !closingIds.has(noteId));
      if (selectedNoteIdRef.current && closingIds.has(selectedNoteIdRef.current)) {
        setSelectedNoteId(neighborAfterClosing(prev, selectedNoteIdRef.current, closingIds));
      }
      return filtered;
    });
  }, []);

  const executeCloseTab = useCallback((id: string) => {
    setClosedTabHistory(prev => [...prev.filter(noteId => noteId !== id), id].slice(-20));
    setOpenNoteIds(prev => {
      const filtered = prev.filter(noteId => noteId !== id);
      
      // Prefer the immediate left neighbor, then the right when none remains on the left.
      if (selectedNoteIdRef.current === id) {
        setSelectedNoteId(neighborAfterClosing(prev, id, new Set([id])));
      }
      return filtered;
    });
    
    // Descartar borrador si se cierra la pestaña
    void handleDiscardDraft(id);
    setDraftCache(prev => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, [handleDiscardDraft]);

  const requestCloseTabs = useCallback((ids: string[]) => {
    const targets = Array.from(new Set(ids)).filter(id => openNoteIds.includes(id));
    if (targets.length === 0) return;

    const dirtyId = !autosaveEnabled
      ? targets.find(id => draftCache[id] !== undefined)
      : undefined;
    if (dirtyId) {
      const meta = allNotes.find(item => item.id === dirtyId);
      if (meta) {
        const draft = draftCache[dirtyId];
        setPendingBatchCloseIds(targets);
        setNoteToCloseWithDraft({
          ...meta,
          content: draft?.content ?? contentCacheRef.current[dirtyId] ?? '',
          title: draft?.title ?? meta.title,
        });
        return;
      }
    }

    executeCloseTabs(targets);
  }, [openNoteIds, autosaveEnabled, draftCache, allNotes, executeCloseTabs]);

  const handleReopenClosedTab = useCallback(() => {
    const validHistory = closedTabHistory.filter(id => allNotes.some(note => note.id === id && !note.deleted_at));
    const tabId = validHistory[validHistory.length - 1];
    if (!tabId) {
      setClosedTabHistory([]);
      return;
    }

    const meta = allNotes.find(item => item.id === tabId);
    if (!meta) return;
    setClosedTabHistory(validHistory.slice(0, -1));
    setOpenNoteIds(prev => prev.includes(tabId) ? prev : [...prev, tabId]);
    setSelectedFolderId(prev => prev === 'sticky' ? prev : meta.folder_id);
    setSelectedNoteId(tabId);
  }, [closedTabHistory, allNotes]);

  const handleCloseOtherTabs = useCallback((keepId: string) => {
    requestCloseTabs(openNoteIds.filter(id => id !== keepId));
  }, [openNoteIds, requestCloseTabs]);

  const handleCloseTabsToRight = useCallback((fromId: string) => {
    const index = openNoteIds.indexOf(fromId);
    if (index >= 0) requestCloseTabs(openNoteIds.slice(index + 1));
  }, [openNoteIds, requestCloseTabs]);

  const handleCloseAllTabs = useCallback(() => {
    requestCloseTabs(openNoteIds);
  }, [openNoteIds, requestCloseTabs]);

  const saveAndCloseDraftTab = useCallback(async () => {
    if (!noteToCloseWithDraft) return;
    const closedId = noteToCloseWithDraft.id;
    const batchIds = pendingBatchCloseIds;
    const draft = draftCache[noteToCloseWithDraft.id];
    if (draft) {
      await handleSaveNote({ ...noteToCloseWithDraft, title: draft.title, content: draft.content });
    }
    executeCloseTab(closedId);
    setNoteToCloseWithDraft(null);
    setPendingBatchCloseIds(null);
    if (batchIds) {
      void requestCloseTabs(batchIds.filter(id => id !== closedId));
    }
  }, [noteToCloseWithDraft, pendingBatchCloseIds, draftCache, handleSaveNote, executeCloseTab, requestCloseTabs]);

  const closeDraftTabWithoutSaving = useCallback(() => {
    if (!noteToCloseWithDraft) return;
    const closedId = noteToCloseWithDraft.id;
    const batchIds = pendingBatchCloseIds;
    executeCloseTab(closedId);
    setNoteToCloseWithDraft(null);
    setPendingBatchCloseIds(null);
    if (batchIds) {
      void requestCloseTabs(batchIds.filter(id => id !== closedId));
    }
  }, [noteToCloseWithDraft, pendingBatchCloseIds, executeCloseTab, requestCloseTabs]);

  useModalKeys({
    enabled: !!noteToCloseWithDraft && !pendingNavNoteId,
    onEsc: () => {
      setNoteToCloseWithDraft(null);
      setPendingBatchCloseIds(null);
    },
    onEnter: () => { void saveAndCloseDraftTab(); },
  });

  const handleCloseTab = useCallback(async (id: string) => {
    try {
      // Middle clicks keep editor focus, so include edits that have not synced yet.
      if (selectedNoteIdRef.current === id) await draftFlushRef.current?.();
    } catch (error) {
      logError('[MainApp] Could not prepare the note for closing:', error);
      return;
    }
    const draft = draftCacheRef.current[id];
    if (draft && !autosaveEnabled) {
      const meta = allNotesRef.current.find(n => n.id === id);
      if (meta) {
        setNoteToCloseWithDraft({
          ...meta,
          content: draft.content,
          title: draft.title,
        });
        return;
      }
    }
    setPendingBatchCloseIds(null);
    executeCloseTab(id);
  }, [autosaveEnabled, executeCloseTab]);

  const handleDeleteNotes = useCallback(async (ids: string[], permanent = false): Promise<string[]> => {
    const deleted = new Set<string>();
    const failed: string[] = [];
    for (const id of new Set(ids)) {
      try {
        const ok = permanent ? await window.cyberNotesAPI.purgeNote(id) : await window.cyberNotesAPI.deleteNote(id);
        if (ok) deleted.add(id);
        else failed.push(id);
      } catch (error) {
        logError('[CyberNotes] Could not delete note:', id, error);
        failed.push(id);
      }
    }
    if (!deleted.size) return failed;
    setTrashCount(prev => Math.max(0, prev + (permanent ? -deleted.size : deleted.size)));
    for (const id of deleted) {
      delete contentCacheRef.current[id];
      clearDraftState(id);
    }
    setClosedTabHistory(prev => prev.filter(id => !deleted.has(id)));
    setNotes(prev => prev.filter(note => !deleted.has(note.id)));
    setAllNotes(prev => prev.filter(note => !deleted.has(note.id)));
    setOpenNoteIds(prev => prev.filter(id => !deleted.has(id)));

    if (selectedNoteIdRef.current && deleted.has(selectedNoteIdRef.current)) {
      selectedNoteIdRef.current = null;
      setSelectedNote(null);
      setSelectedNoteId(null);
      setNoteLoading(false);
    }
    return failed;
  }, [clearDraftState]);

  const handleDeleteNote = useCallback(async (id: string) => {
    if ((await handleDeleteNotes([id])).length) throw new Error('Could not move the note to the trash.');
  }, [handleDeleteNotes]);

  const handleRestoreNote = async (id: string) => {
    const restored = await window.cyberNotesAPI.restoreNote(id);
    if (!restored) return;
    const meta = toNoteMeta(restored);
    setAllNotes(prev => prev.some(n => n.id === id) ? prev.map(n => n.id === id ? meta : n) : [meta, ...prev]);
    if (selectedFolderId === 'trash') {
      setNotes(prev => prev.filter(n => n.id !== id));
      setSelectedNoteId(prev => prev === id ? null : prev);
      setSelectedNote(prev => prev?.id === id ? null : prev);
    }
    setTrashCount(prev => Math.max(0, prev - 1));
  };

  const handleRestoreAllTrash = async () => {
    const restored = await window.cyberNotesAPI.restoreAllTrash();
    if (restored.length === 0) return;
    const restoredMeta = restored.map(toNoteMeta);
    setAllNotes(prev => {
      const byId = new Map(prev.map(note => [note.id, note]));
      restoredMeta.forEach(note => byId.set(note.id, note));
      return Array.from(byId.values());
    });
    if (selectedFolderId === 'trash') {
      setNotes([]);
      setSelectedNote(null);
      setSelectedNoteId(null);
    }
    setTrashCount(0);
  };

  const handlePurgeNote = async (id: string) => {
    if ((await handleDeleteNotes([id], true)).length) throw new Error('Could not permanently delete the note.');
  };

  const handleEmptyTrash = async () => {
    const purgedCount = await window.cyberNotesAPI.emptyTrash();
    if (purgedCount === 0) return;
    setNotes(prev => selectedFolderId === 'trash' ? [] : prev);
    if (selectedFolderId === 'trash') {
      setSelectedNote(null);
      setSelectedNoteId(null);
    }
    setTrashCount(0);
  };

  const handleTogglePin = useCallback(async (note: Note) => {
    const content = contentCacheRef.current[note.id]
      ?? (selectedNote?.id === note.id ? selectedNote.content : undefined)
      ?? (await window.cyberNotesAPI.getNoteById(note.id))?.content
      ?? '';
    contentCacheRef.current[note.id] = content;
    const updated = { ...note, content, pinned: note.pinned === 1 ? 0 : 1, updated_at: new Date().toISOString() };
    await window.cyberNotesAPI.saveNote(updated);
    clearDraftState(note.id);
    patchNoteMeta(updated);
    if (selectedNoteId === note.id) {
      setSelectedNote(prev => prev ? { ...prev, pinned: updated.pinned, updated_at: updated.updated_at } : prev);
    }
    // Leaving Favorites filter: unfavorited notes drop out of the visible list
    if (selectedFolderId === 'favorites' && updated.pinned !== 1 && !searchQuery) {
      setNotes(prev => prev.filter(n => n.id !== note.id));
    }
  }, [selectedNote, clearDraftState, patchNoteMeta, selectedNoteId, selectedFolderId, searchQuery]);

  const handleToggleSelectedFavorite = useCallback(() => {
    const target = selectedNoteIdRef.current
      ? allNotesRef.current.find(n => n.id === selectedNoteIdRef.current)
      : undefined;
    if (target) void handleTogglePin(target);
  }, [handleTogglePin]);

  const handleToggleSelectedSticky = useCallback(() => {
    const id = selectedNoteIdRef.current;
    if (!id) return;
    if (openStickyIdsRef.current.includes(id)) {
      void window.cyberNotesAPI.revealStickyNote(id);
    } else {
      void window.cyberNotesAPI.openStickyNote(id);
    }
  }, []);

  const handleMoveNote = async (noteId: string, targetFolderId: string | null) => {
    const note = allNotes.find(n => n.id === noteId);
    if (!note) return;
    const content = contentCacheRef.current[noteId]
      ?? (selectedNote?.id === noteId ? selectedNote.content : undefined)
      ?? (await window.cyberNotesAPI.getNoteById(noteId))?.content
      ?? '';
    contentCacheRef.current[noteId] = content;
    // Cambiar de carpeta es una clasificación, no una edición del contenido.
    const updated = { ...note, content, folder_id: targetFolderId, updated_at: note.updated_at };
    await window.cyberNotesAPI.saveNote(updated);
    clearDraftState(noteId);
    
    patchNoteMeta(updated);
    if (selectedNoteId === noteId) {
      setSelectedNote(prev => prev ? { ...prev, folder_id: targetFolderId, updated_at: updated.updated_at } : prev);
    }

    // Si estamos viendo una carpeta específica y movemos la nota a otra, la quitamos de la lista visible
    if (selectedFolderId !== null && selectedFolderId !== 'sticky' && selectedFolderId !== targetFolderId && !searchQuery) {
       setNotes(prev => prev.filter(n => n.id !== noteId));
    }
  };

  // Get available colors: all colors minus those in use (unless it's the currentFolderId)
  const getAvailableColors = useCallback((currentFolderId?: string) => {
    const currentFolder = folders.find(f => f.id === currentFolderId);
    const usedColors = new Set(
      folders
        .filter(f => !currentFolderId || f.id !== currentFolderId)
        .map(f => f.color)
    );
    const allColors = FOLDER_COLORS;
    return {
      all: allColors,
      available: allColors.filter(color => !usedColors.has(color) || color === currentFolder?.color),
      usedColors,
    };
  }, [folders]);

  const handleCreateFolder = async (name: string, icon: string, color: string) => {
    const now = new Date().toISOString();
    const folder: Folder = {
      id: window.crypto.randomUUID(),
      name,
      icon,
      color,
      sort_order: folders.length,
      created_at: now,
    };
    await window.cyberNotesAPI.createFolder(folder);
    setFolders(prev => [...prev, folder].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })));
  };

  const handleUpdateFolder = async (folder: Folder) => {
    await window.cyberNotesAPI.updateFolder(folder);
    setFolders(prev => prev.map(f => f.id === folder.id ? folder : f).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })));
  };

  // "Eliminar nota" lo registra NoteList (mismo flujo con confirmación que
  // el botón y el menú). El hotkey y los accesos del editor viven aquí para
  // funcionar aunque el foco esté en el editor.
  const requestDeleteSelectedRef = useRef<((id?: string) => void) | null>(null);
  const registerDeleteSelected = useCallback((handler: (id?: string) => void) => {
    requestDeleteSelectedRef.current = handler;
    return () => {
      if (requestDeleteSelectedRef.current === handler) requestDeleteSelectedRef.current = null;
    };
  }, []);
  const handleRequestDeleteNote = useCallback((id: string) => {
    // Sin lista montada (p. ej. solo editor) no hay modal: borrado directo a
    // papelera, recuperable desde allí.
    if (requestDeleteSelectedRef.current) requestDeleteSelectedRef.current(id);
    else void handleDeleteNote(id);
  }, [handleDeleteNote]);

  // Atajos globales de teclado
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const isCtrlOrCmd = e.ctrlKey || e.metaKey;

      // Ctrl+/: abre o cierra la hoja de atajos.
      if (isCtrlOrCmd && !e.altKey && !e.shiftKey && e.key === '/') {
        if (showShortcuts) {
          e.preventDefault();
          closeShortcuts();
          return;
        }
        if (
          showSettings ||
          showAbout ||
          showUnsavedExitDialog ||
          draftRecoveryQueue.length > 0 ||
          pendingNavNoteId !== null ||
          noteToCloseWithDraft !== null
        ) {
          return;
        }
        e.preventDefault();
        openShortcuts('app');
        return;
      }

      // No activar si hay modales abiertos
      if (
        showSettings ||
        showAbout ||
        showShortcuts ||
        showUnsavedExitDialog ||
        draftRecoveryQueue.length > 0 ||
        pendingNavNoteId !== null ||
        noteToCloseWithDraft !== null
      ) {
        return;
      }

      // Ctrl+N: Nueva nota
      if (isCtrlOrCmd && !e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleCreateNote();
        return;
      }

      // Ctrl+Shift+N: Nueva carpeta
      if (isCtrlOrCmd && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        if (layoutMode !== 3) {
          setLayoutMode(3);
        }
        setTriggerNewFolderSignal(prev => prev + 1);
        return;
      }

      // Ctrl+F: Buscar notas
      if (isCtrlOrCmd && !e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (layoutMode !== 3) {
          setLayoutMode(3);
        }
        const focusSearchInput = (attempts = 0) => {
          const searchInput = document.getElementById('cybernotes-search-input') as HTMLInputElement | null;
          if (searchInput) {
            searchInput.focus();
            searchInput.select();
            return;
          }
          if (attempts >= 20) return;
          // Narrow layouts/hidden rail keep the search behind a popover that
          // mounts on demand; ask it to open and retry on the next tick.
          window.dispatchEvent(new Event('cybernotes:focus-search'));
          setTimeout(() => focusSearchInput(attempts + 1), 50);
        };
        setTimeout(() => focusSearchInput(), 0);
        return;
      }

      // Ctrl+D: Duplicar nota actual (fuera de campos editables)
      if (isCtrlOrCmd && !e.shiftKey && e.key.toLowerCase() === 'd') {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName;
        const inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
          || !!target?.closest?.('[contenteditable="true"]');
        if (!inField) {
          e.preventDefault();
          if (selectedNoteIdRef.current) void handleDuplicateNote(selectedNoteIdRef.current);
          return;
        }
      }

      // Alt+Supr: Eliminar nota seleccionada aunque el foco esté en el editor
      // (Supr a secas lo consume el editor como edición de texto). Se omite en
      // campos de texto de una línea para no sorprender (p. ej. renombrando).
      if (e.altKey && !isCtrlOrCmd && !e.shiftKey && e.key === 'Delete') {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName;
        const inTextField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
        if (!inTextField) {
          e.preventDefault();
          requestDeleteSelectedRef.current?.();
          return;
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [
    showSettings,
    showAbout,
    showShortcuts,
    showUnsavedExitDialog,
    draftRecoveryQueue.length,
    pendingNavNoteId,
    noteToCloseWithDraft,
    layoutMode,
    handleCreateNote,
    handleDuplicateNote,
    closeShortcuts,
    openShortcuts,
  ]);

  const handleDeleteFolder = async (id: string) => {
    const affectedIds = allNotes.filter(note => note.folder_id === id).map(note => note.id);
    const movedCount = await window.cyberNotesAPI.deleteFolder(id);
    setTrashCount(prev => prev + Number(movedCount || 0));
    affectedIds.forEach(noteId => {
      delete draftCacheRef.current[noteId];
    });
    if (affectedIds.length > 0) {
      const affectedSet = new Set(affectedIds);
      setDraftCache(prev => Object.fromEntries(
        Object.entries(prev).filter(([noteId]) => !affectedSet.has(noteId))
      ));
      persistedDraftsRef.current = persistedDraftsRef.current.filter(draft => !affectedSet.has(draft.note_id));
      setDraftRecoveryQueue(prev => prev.filter(draft => !affectedSet.has(draft.note_id)));
    }
    setFolders(prev => prev.filter(f => f.id !== id));
    // Las notas de la carpeta pasan a la Papelera y desaparecen de las vistas activas.
    setAllNotes(prev => prev.filter(n => n.folder_id !== id));
    setNotes(prev => prev.filter(n => n.folder_id !== id));
    if (selectedFolderId === id) {
      setSelectedFolderId(null);
      const n = await window.cyberNotesAPI.getNotesByFolder(null);
      setNotes(n.map(toNoteMeta));
      setSelectedNoteId(n.length > 0 ? n[0].id : null);
    }
  };

  const handleScaleChange = (scale: number) => {
    setUiScale(scale);
    window.cyberNotesAPI.setSetting('ui_scale', scale.toString());
  };

  const handleBgImageChange = async (url: string | null) => {
    setBgImage(url);
    return window.cyberNotesAPI.setSetting('bg_image', url || '');
  };

  const handleBlurChange = async (val: number) => {
    setGlassBlur(val);
    return window.cyberNotesAPI.setSetting('glass_blur', val.toString());
  };

  const handleOpacityChange = async (v: number) => {
    setBgOpacity(v);
    await window.cyberNotesAPI.setSetting('bg_opacity', v.toString());
  };

  const handleAutoLockChange = async (v: number) => {
    await onAutoLockChange(v);
  };

  const handleRememberLastNoteChange = async (v: boolean) => {
    setRememberLastNote(v);
    await window.cyberNotesAPI.setSetting('remember_last_note', v.toString());
  };

  const handleTabsWidthModeChange = async (mode: 'normal' | 'wide') => {
    setTabsWidthMode(mode);
    await window.cyberNotesAPI.setSetting('tabs_width_mode', mode);
  };

  const handleTabsMarqueeEnabledChange = async (v: boolean) => {
    setTabsMarqueeEnabled(v);
    await window.cyberNotesAPI.setSetting('tabs_marquee_enabled', v.toString());
  };

  const handleEditorFontChange = async (fontId: EditorFontId) => {
    setEditorFont(fontId);
    applyEditorFont(fontId);
    await window.cyberNotesAPI.setSetting('editor_font', fontId);
  };

  const handleShowMinimapChange = async (v: boolean) => {
    setShowMinimap(v);
    await window.cyberNotesAPI.setSetting('show_minimap', v.toString());
  };

  const handleToggleSidebarRail = () => {
    setSidebarRailOverride(!isSidebarRail);
  };

  const handleSelectNoteFromList = useCallback((id: string) => {
    const note = allNotes.find(n => n.id === id);
    if (!note) return;
    setSelectedNoteId(id);
    setSelectedFolderId(prev => prev === 'sticky' ? prev : note.folder_id);
  }, [allNotes]);

  // Opening a note from the Recent popover hands focus to the editor instead
  // of bouncing it back to the title bar button.
  const [recentFocusRequest, setRecentFocusRequest] = useState<{ id: string; nonce: number } | null>(null);
  const handleSelectNoteFromRecent = useCallback((id: string) => {
    handleSelectNoteFromList(id);
    setRecentFocusRequest(prev => ({ id, nonce: (prev?.nonce ?? 0) + 1 }));
  }, [handleSelectNoteFromList]);

  useEffect(() => {
    if (!recentFocusRequest || recentFocusRequest.id !== selectedNoteId) return;
    let cancelled = false;
    let attempts = 0;
    let timer = 0;
    const tryFocus = () => {
      if (cancelled) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (noteActionsRef.current?.focusEditor()) return;
      if (attempts >= 8) return;
      attempts += 1;
      timer = window.setTimeout(tryFocus, 40);
    };
    timer = window.setTimeout(tryFocus, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [recentFocusRequest, selectedNoteId, selectedNote]);

  const handleClearRecent = useCallback(async () => {
    const now = Date.now().toString();
    await window.cyberNotesAPI.setSetting('recent_cleared_at', now);
    await window.cyberNotesAPI.setSetting('opened_history', '{}');
    setRecentClearedAt(parseInt(now));
    setOpenedHistory({});
  }, []);

  const handleShowKeyboardIndicatorsChange = async (v: boolean) => {
    setShowKeyboardIndicators(v);
    await window.cyberNotesAPI.setSetting('show_keyboard_indicators', v.toString());
  };

  const handleShowLineCounterChange = async (v: boolean) => {
    setShowLineCounter(v);
    await window.cyberNotesAPI.setSetting('show_line_counter', v.toString());
  };

  const handleShowLineGutterChange = async (v: boolean) => {
    setShowLineGutter(v);
    await window.cyberNotesAPI.setSetting('show_line_gutter', v.toString());
  };

  const handleShowWrapGuidesChange = async (v: boolean) => {
    setShowWrapGuides(v);
    await window.cyberNotesAPI.setSetting('show_wrap_guides', v.toString());
  };

  const handleShowFloatingToolbarChange = async (v: boolean) => {
    setShowFloatingToolbar(v);
    await window.cyberNotesAPI.setSetting('show_floating_toolbar', v.toString());
  };

  const handleHiddenToolbarIdsChange = async (ids: string[]) => {
    setHiddenToolbarIds(ids);
    await window.cyberNotesAPI.setSetting('toolbar_hidden_ids', JSON.stringify(ids));
  };

  const handleShowImageToolbarChange = async (v: boolean) => {
    setShowImageToolbar(v);
    await window.cyberNotesAPI.setSetting('show_image_toolbar', v.toString());
  };

  const handleShowTableToolbarChange = async (v: boolean) => {
    setShowTableToolbar(v);
    await window.cyberNotesAPI.setSetting('show_table_toolbar', v.toString());
  };

  const handleAutosaveEnabledChange = async (val: boolean) => {
    setAutosaveEnabled(val);
    await window.cyberNotesAPI.setSetting('autosave_enabled', val.toString());
  };

  const handleAutoUnlockCapsLockChange = async (val: boolean) => {
    setAutoUnlockCapsLock(val);
    await window.cyberNotesAPI.setSetting('auto_unlock_caps_lock', val.toString());
  };

  const handleAutoUnlockCapsLockTimeoutChange = async (val: number) => {
    setAutoUnlockCapsLockTimeout(val);
    await window.cyberNotesAPI.setSetting('auto_unlock_caps_lock_timeout', val.toString());
  };

  const handleCapsLockSoundChange = async (val: string) => {
    setCapsLockSound(val);
    await window.cyberNotesAPI.setSetting('caps_lock_sound', val);
  };

  const handleCapsLockSoundEnabledChange = async (val: boolean) => {
    setCapsLockSoundEnabled(val);
    await window.cyberNotesAPI.setSetting('caps_lock_sound_enabled', val.toString());
  };

  const handleCapsLockSoundScopeChange = async (val: string) => {
    setCapsLockSoundScope(val);
    await window.cyberNotesAPI.setSetting('caps_lock_sound_scope', val);
  };

  const handleLockToastChange = async (patch: Partial<LockToastSettings>): Promise<boolean> => {
    const next = { ...lockToast, ...patch };
    setLockToast(next);
    const fields = Object.keys(patch) as (keyof LockToastSettings)[];
    const results = await Promise.all(fields.map(field =>
      window.cyberNotesAPI
        .setSetting(LOCK_TOAST_SETTING_KEYS[field], serializeLockToastSetting(field, next[field]))
        .catch(() => false),
    ));
    if ('monitor' in patch) {
      // Preview once the new monitor is persisted so the toast lands on it.
      window.cyberNotesAPI?.previewLockToastPosition?.();
    }
    return results.every(result => result !== false);
  };

  const startDragSidebar = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = sidebarWidth;
    const root = rootStyleRef.current;
    const onMove = (ev: MouseEvent) => {
      const w = Math.min(Math.max(startWidth + (ev.clientX - startX), 150), 500);
      if (root) root.style.setProperty('--sidebar-width', `${w}px`);
      (onMove as any)._last = w;
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.body.style.cursor = 'default';
      const w = (onMove as any)._last;
      if (typeof w === 'number') setSidebarWidth(w);
    };
    document.body.style.cursor = 'col-resize';
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  const startDragNoteList = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = noteListWidth;
    const root = rootStyleRef.current;
    const onMove = (ev: MouseEvent) => {
      const w = Math.min(Math.max(startWidth + (ev.clientX - startX), 200), 600);
      if (root) root.style.setProperty('--notelist-width', `${w}px`);
      (onMove as any)._last = w;
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.body.style.cursor = 'default';
      const w = (onMove as any)._last;
      if (typeof w === 'number') setNoteListWidth(w);
    };
    document.body.style.cursor = 'col-resize';
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  const recoveryDraft = draftRecoveryQueue[0] ?? null;
  const recoveryPrimaryRef = useRef<HTMLButtonElement | null>(null);
  const recoveryNote = recoveryDraft
    ? allNotes.find(note => note.id === recoveryDraft.note_id) ?? null
    : null;
  const recoveryDraftIsStale = !!recoveryDraft
    && !!recoveryNote
    && recoveryDraft.base_updated_at !== recoveryNote.updated_at;
  // Lado guardado vs lado borrador para el comparador (como el historial).
  const recoverySavedText = recoveryNote
    ? (recoveryNote.preview || plainTextOf(recoveryNote.content))
    : '';
  const recoveryDraftText = recoveryDraft ? plainTextOf(recoveryDraft.content) : '';
  const recoveryTitlesDiffer = !!recoveryDraft
    && !!recoveryNote
    && (recoveryDraft.title || '') !== (recoveryNote.title || '');

  // Foco determinista al abrir el recovery: Enter funciona nativo sin
  // depender de dónde estuviera el foco (o si la ventana acaba de enfocar).
  const recoveryWasOpenRef = useRef(false);
  useEffect(() => {
    const isOpen = !!(recoveryDraft && recoveryNote);
    if (isOpen && !recoveryWasOpenRef.current) {
      recoveryPrimaryRef.current?.focus();
    }
    recoveryWasOpenRef.current = isOpen;
  });

  return (
    <div
      ref={rootStyleRef}
      className={`${bgImage ? 'has-bg' : ''} ${glassBlur > 0 ? 'glass-blur-on' : ''}`.trim() || undefined}
      style={{ 
        display: 'flex', 
        flexDirection: 'column', 
        height: '100vh', 
        overflow: 'hidden',
        '--sidebar-width': `${sidebarWidth}px`,
        '--notelist-width': `${noteListWidth}px`,
        '--ui-scale': uiScale.toString(),
        '--bg-image': bgImage ? `url("${bgImage}")` : 'none',
        '--glass-blur': `${glassBlur}px`,
        '--bg-overlay-opacity': bgOpacity.toString(),
      } as React.CSSProperties}>
      
      {bgImage && (
        <div className="app-bg-layer">
          <img 
            src={bgImage} 
            alt="" 
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} 
          />
        </div>
      )}
      {bgImage && <div className="app-overlay-layer" />}

      <TitleBar
        encrypted={encrypted}
        language={language}
        uiScale={uiScale}
        displayName={displayName}
        onLock={onLock}
        onOpenSettings={() => { setSettingsFocus(null); setShowSettings(true); }}
        onOpenPasswordSettings={() => {
          setSettingsFocus(null);
          setSettingsTab('security');
          setShowSettings(true);
        }}
        hasPassword={hasPassword}
        onOpenAutoUnlockCapsSetting={() => {
          setSettingsTab('lockKeys');
          setSettingsFocus('auto-unlock-caps-lock');
          setShowSettings(true);
        }}
        onOpenAbout={() => setShowAbout(true)}
        onOpenShortcuts={() => openShortcuts('app')}
        onCheckForUpdates={() => {
          setShowAbout(true);
          setAboutCheckNonce(nonce => nonce + 1);
        }}
        updateVersion={updateNoticeVersion}
        onShowUpdate={() => setUpdateNoticeRequest({})}
        onOpenTrayPin={() => { void window.cyberNotesAPI.showTrayPinTip?.(); }}
        onExportMarkdown={() => editorExportActionsRef.current?.markdown()}
        onExportHtml={() => editorExportActionsRef.current?.html()}
        onExportPdf={() => { void editorExportActionsRef.current?.pdf(); }}
        onExportText={() => editorExportActionsRef.current?.text()}
        onPrint={() => { void editorExportActionsRef.current?.print(); }}
        currentNoteId={selectedNoteId}
        currentNotePinned={selectedNote?.pinned === 1}
        isCurrentNoteSticky={!!selectedNoteId && openStickyIds.includes(selectedNoteId)}
        onDuplicateNote={handleDuplicateNote}
        onToggleNoteFavorite={handleToggleSelectedFavorite}
        onToggleNoteSticky={handleToggleSelectedSticky}
        onSaveNote={() => noteActionsRef.current?.manualSave()}
        onDeleteNote={() => noteActionsRef.current?.requestDelete()}
        onToggleRaw={() => noteActionsRef.current?.toggleRaw()}
        onCycleLayout={handleToggleLayout}
        layoutMode={layoutMode}
        onShowHistory={() => noteActionsRef.current?.showHistory()}
        autosaveEnabled={autosaveEnabled}
        onAutosaveChange={handleAutosaveEnabledChange}
        autoUnlockCapsLock={autoUnlockCapsLock}
        onAutoUnlockCapsLockChange={handleAutoUnlockCapsLockChange}
        autoUnlockCapsLockTimeout={autoUnlockCapsLockTimeout}
        capsStatus={capsStatus}
        showMinimap={showMinimap}
        onShowMinimapChange={handleShowMinimapChange}
        showKeyboardIndicators={showKeyboardIndicators}
        onShowKeyboardIndicatorsChange={handleShowKeyboardIndicatorsChange}
        showLineCounter={showLineCounter}
        onShowLineCounterChange={handleShowLineCounterChange}
        showLineGutter={showLineGutter}
        onShowLineGutterChange={handleShowLineGutterChange}
        showWordCounter={showWordCounter}
        onShowWordCounterChange={(v) => { setShowWordCounter(v); window.cyberNotesAPI.setSetting('show_word_counter', v.toString()); }}
        showFloatingToolbar={showFloatingToolbar}
        onShowFloatingToolbarChange={handleShowFloatingToolbarChange}
        rememberLastNote={rememberLastNote}
        onRememberLastNoteChange={handleRememberLastNoteChange}
        minimizeToTray={minimizeToTray}
        closeToTray={closeToTray}
        recent={{
          notes: allNotes,
          folders,
          openedHistory,
          recentClearedAt,
          onClearRecent: handleClearRecent,
          onSelectNote: handleSelectNoteFromRecent,
        }}
      />

      {noticeVisible && !showSettings && <aside className="encryption-notice">
        <ShieldCheck size={18} aria-hidden="true" />
        <span>{TRANSLATIONS[language].onboarding.notice}
          {noticeError && <strong role="alert"> {TRANSLATIONS[language].onboarding.couldNotSaveYourSettingsPleaseTryAgain}</strong>}
        </span>
        <button className="btn btn-ghost" onClick={() => {
          void dismissNotice();
          setSettingsFocus(null);
          setSettingsTab('security');
          setShowSettings(true);
        }}>{TRANSLATIONS[language].onboarding.reviewSecurity}</button>
        <button className="btn-icon" aria-label={TRANSLATIONS[language].onboarding.dismissNotice} onClick={() => void dismissNotice()}><X size={15} /></button>
      </aside>}

      {(initialLoadError || noteLoadError) && (
        <div className="app-load-banner" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <div className="app-load-banner-text">
            <strong>
              {initialLoadError
                ? TRANSLATIONS[language].errors.loadTitle
                : TRANSLATIONS[language].errors.noteTitle}
            </strong>
            <span>
              {initialLoadError
                ? TRANSLATIONS[language].errors.loadMessage
                : TRANSLATIONS[language].errors.noteMessage}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-primary app-load-banner-retry"
            onClick={() => {
              if (initialLoadError) void retryInitialLoadRef.current();
              else void loadFullNote(selectedNoteIdRef.current);
            }}
          >
            {TRANSLATIONS[language].errors.retry}
          </button>
        </div>
      )}

      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {/* Sidebar */}
        {layoutMode === 3 && !singleColumnActive && (
          <>
            <Sidebar
              language={language}
              rail={isSidebarRail}
              onToggleRail={handleToggleSidebarRail}
              folders={folders}
              selectedFolderId={selectedFolderId}
              noteCount={allNotes.length}
              trashCount={trashCount}
              allNotes={allNotes}
              stickyNoteIds={openStickyIds}
              onSelectNote={handleSelectNoteFromList}
              onSelectFolder={handleSelectFolder}
              onCreateFolder={handleCreateFolder}
              onUpdateFolder={handleUpdateFolder}
              onDeleteFolder={handleDeleteFolder}
              searchQuery={searchQuery}
              onSearch={handleSearch}
              getAvailableColors={getAvailableColors}
              onMoveNote={handleMoveNote}
              onTogglePin={handleTogglePin}
              onDeleteNotes={handleDeleteNotes}
              triggerNewFolderSignal={triggerNewFolderSignal}
            />
            {!isSidebarRail && (
              <div
                onMouseDown={startDragSidebar}
                style={{ width: 4, cursor: 'col-resize', background: 'transparent', flexShrink: 0, zIndex: 10, margin: '0 -2px' }}
                onMouseEnter={e => { (e.target as HTMLElement).style.background = 'var(--accent)'; }}
                onMouseLeave={e => { (e.target as HTMLElement).style.background = 'transparent'; }}
              />
            )}
          </>
        )}

        {/* Note list */}
        {layoutMode >= 2 && showingSingleList && (
          <>
            <div style={singleColumnActive
              ? { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }
              : { display: 'contents' }}
            >
            <NoteList
              language={language}
              notes={notes}
              folders={folders}
              selectedNoteId={selectedNoteId}
              onSelectNote={handleAttemptSelectNote}
              onDeselectNote={() => { void handleDeselectNote(); }}
              onCreateNote={handleCreateNote}
              onRequestCreateFolder={() => {
                if (layoutMode !== 3) setLayoutMode(3);
                setTriggerNewFolderSignal(prev => prev + 1);
              }}
              onDeleteNote={handleDeleteNote}
              onDeleteNotes={handleDeleteNotes}
              onRestoreNote={handleRestoreNote}
              onRestoreAllTrash={handleRestoreAllTrash}
              onPurgeNote={handlePurgeNote}
              onEmptyTrash={handleEmptyTrash}
              trashCount={trashCount}
              onTogglePin={handleTogglePin}
              onMoveNote={handleMoveNote}
              onRenameNote={handleRenameNote}
              onDuplicateNote={handleDuplicateNote}
              onRegisterDeleteSelected={registerDeleteSelected}
              selectedFolder={selectedFolderId === 'sticky'
                ? { id: 'sticky', name: TRANSLATIONS[language].sidebar.stickyNotes, icon: 'app-window', color: FILTER_COLORS.sticky } as Folder
                : selectedFolderId === 'floating'
                ? { id: 'floating', name: TRANSLATIONS[language].sidebar.floatingNotes, icon: 'inbox', color: FILTER_COLORS.unfiled } as Folder
                : selectedFolderId === 'favorites'
                  ? { id: 'favorites', name: TRANSLATIONS[language].sidebar.favorites, icon: 'star', color: FILTER_COLORS.favorites } as Folder
                : selectedFolderId === 'trash'
                  ? { id: 'trash', name: TRANSLATIONS[language].sidebar.trash, icon: 'trash-2', color: FILTER_COLORS.trash } as Folder
                : selectedFolderId === null
                  ? { id: 'all', name: TRANSLATIONS[language].sidebar.allNotes, icon: 'file-text', color: FILTER_COLORS.all } as Folder
                : (folders.find(f => f.id === selectedFolderId) ?? null)}
              searchQuery={searchQuery}
              onSearch={handleSearch}
              uiScale={uiScale}
              singleColumn={singleColumnActive}
              onSelectFolder={handleSelectFolder}
            />
            </div>
            {!singleColumnActive && (
              <div
                onMouseDown={startDragNoteList}
                style={{ width: 4, cursor: 'col-resize', background: 'transparent', flexShrink: 0, zIndex: 10, margin: '0 -2px' }}
                onMouseEnter={e => { (e.target as HTMLElement).style.background = 'var(--accent)'; }}
                onMouseLeave={e => { (e.target as HTMLElement).style.background = 'transparent'; }}
              />
            )}
          </>
        )}

        {/* Editor */}
        <div style={singleColumnActive
          ? (showingSingleEditor
            ? { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }
            : { display: 'none' })
          : { display: 'contents' }}
        >
        <NoteEditor
          showBackButton={singleColumnActive}
          onBack={() => setSingleBackToList(true)}
          language={language}
          note={selectedNote}
          readOnly={selectedFolderId === 'trash'}
          isNoteLoading={
            !sessionReady
            || (!!selectedNoteId && (noteLoading || !selectedNote || selectedNote.id !== selectedNoteId))
          }
          onSave={handleSaveNote}
          onCreateNote={handleCreateNote}
          layoutMode={layoutMode}
          onToggleLayout={handleToggleLayout}
          showLineCounter={showLineCounter}
          autosaveEnabled={autosaveEnabled}
          autoUnlockCapsLock={autoUnlockCapsLock}
          onAutoUnlockCapsLockChange={handleAutoUnlockCapsLockChange}
          autoUnlockCapsLockTimeout={autoUnlockCapsLockTimeout}
          onCapsStatusChange={setCapsStatus}
          capsLockSound={capsLockSound}
          capsLockSoundEnabled={capsLockSoundEnabled}
          capsLockSoundScope={capsLockSoundScope}
          notifiedLockKeys={lockToast.keys}
          uiScale={uiScale}
          onScaleChange={handleScaleChange}
          openNoteIds={openNoteIds}
          notes={allNotes}
          folders={folders}
          openStickyIds={openStickyIds}
          focusTitleNoteId={focusTitleNoteId}
          onClearFocusTitle={() => setFocusTitleNoteId(null)}
          onSelectNote={handleAttemptSelectNote}
          onCloseTab={handleCloseTab}
          onMoveNote={handleMoveNote}
          onDuplicateNote={handleDuplicateNote}
          onRequestDeleteNote={handleRequestDeleteNote}
          onCloseOtherTabs={handleCloseOtherTabs}
          onCloseTabsToRight={handleCloseTabsToRight}
          onCloseAllTabs={handleCloseAllTabs}
          onReopenClosedTab={handleReopenClosedTab}
          canReopenClosedTab={closedTabHistory.length > 0}
          onReorderTabs={handleReorderTabs}
          onRegisterExportActions={registerEditorExportActions}
          onRegisterNoteActions={registerNoteActions}
          draftCache={draftCache}
          onEditDraft={handleEditDraft}
          onDiscardDraft={handleDiscardDraft}
          onRegisterDraftFlush={registerDraftFlush}
          draftRecoveryNonce={draftRecoveryNonce}
          tabsWidthMode={tabsWidthMode}
          tabsMarqueeEnabled={tabsMarqueeEnabled}
          editorFontId={editorFont}
          showMinimap={showMinimap}
          onShowMinimapChange={handleShowMinimapChange}
          showKeyboardIndicators={showKeyboardIndicators}
          showLineGutter={showLineGutter}
          onShowLineGutterChange={handleShowLineGutterChange}
          showWrapGuides={showWrapGuides}
          onShowWrapGuidesChange={handleShowWrapGuidesChange}
          showWordCounter={showWordCounter}
          showFloatingToolbar={showFloatingToolbar}
          showImageToolbar={showImageToolbar}
          showTableToolbar={showTableToolbar}
          hiddenToolbarIds={hiddenToolbarIds}
          onHiddenToolbarIdsChange={handleHiddenToolbarIdsChange}
        />
        </div>
      </div>

      {showSettings && (
        <Suspense fallback={null}>
        <SettingsModal
          initialTab={settingsTab}
          focusSetting={settingsFocus}
          language={language}
          displayName={displayName}
          onWelcomeSaved={onWelcomeSaved}
          onDisplayNameChange={onDisplayNameChange}
          onLanguageChange={onLanguageChange}
          accent={accent}
          onAccentChange={onAccentChange}
          currentTheme={currentTheme}
          onThemeChange={onThemeChange}
          colorIntensity={colorIntensity}
          onIntensityChange={onIntensityChange}
          bgImage={bgImage}
          onBgImageChange={handleBgImageChange}
          glassBlur={glassBlur}
          onBlurChange={handleBlurChange}
          bgOpacity={bgOpacity}
          onOpacityChange={handleOpacityChange}
          autoLockMinutes={autoLockMinutes}
          onAutoLockChange={handleAutoLockChange}
          rememberLastNote={rememberLastNote}
          onRememberLastNoteChange={handleRememberLastNoteChange}
          showLineCounter={showLineCounter}
          onShowLineCounterChange={handleShowLineCounterChange}
          showKeyboardIndicators={showKeyboardIndicators}
          onShowKeyboardIndicatorsChange={handleShowKeyboardIndicatorsChange}
          showLineGutter={showLineGutter}
          onShowLineGutterChange={handleShowLineGutterChange}
          showWrapGuides={showWrapGuides}
          onShowWrapGuidesChange={handleShowWrapGuidesChange}
          autosaveEnabled={autosaveEnabled}
          onAutosaveEnabledChange={handleAutosaveEnabledChange}
          autoUnlockCapsLock={autoUnlockCapsLock}
          onAutoUnlockCapsLockChange={handleAutoUnlockCapsLockChange}
          autoUnlockCapsLockTimeout={autoUnlockCapsLockTimeout}
          onAutoUnlockCapsLockTimeoutChange={handleAutoUnlockCapsLockTimeoutChange}
          capsLockSound={capsLockSound}
          onCapsLockSoundChange={handleCapsLockSoundChange}
          capsLockSoundEnabled={capsLockSoundEnabled}
          onCapsLockSoundEnabledChange={handleCapsLockSoundEnabledChange}
          capsLockSoundScope={capsLockSoundScope}
          onCapsLockSoundScopeChange={handleCapsLockSoundScopeChange}
          lockToast={lockToast}
          onLockToastChange={handleLockToastChange}
          onClose={closeSettings}
          onLock={onLock}
          onOpenAbout={() => {
            setShowSettings(false);
            setSettingsFocus(null);
            setShowAbout(true);
          }}
          onOpenShortcuts={(tab) => {
            setSettingsTab(tab);
            openShortcuts('settings');
          }}
          onOpenTrayPin={() => { void window.cyberNotesAPI.showTrayPinTip?.(); }}
          tabsWidthMode={tabsWidthMode}
          onTabsWidthModeChange={handleTabsWidthModeChange}
          tabsMarqueeEnabled={tabsMarqueeEnabled}
          onTabsMarqueeEnabledChange={handleTabsMarqueeEnabledChange}
          editorFont={editorFont}
          onEditorFontChange={handleEditorFontChange}
          showMinimap={showMinimap}
          onShowMinimapChange={handleShowMinimapChange}
          showWordCounter={showWordCounter}
          onShowWordCounterChange={(v: boolean) => { setShowWordCounter(v); window.cyberNotesAPI.setSetting('show_word_counter', v.toString()); }}
          showFloatingToolbar={showFloatingToolbar}
          onShowFloatingToolbarChange={handleShowFloatingToolbarChange}
          showImageToolbar={showImageToolbar}
          onShowImageToolbarChange={handleShowImageToolbarChange}
          showTableToolbar={showTableToolbar}
          onShowTableToolbarChange={handleShowTableToolbarChange}
          hiddenToolbarIds={hiddenToolbarIds}
          onHiddenToolbarIdsChange={handleHiddenToolbarIdsChange}
        />
        </Suspense>
      )}

      {showAbout && (
        <Suspense fallback={null}>
        <AboutModal
          language={language}
          onClose={() => {
            setShowAbout(false);
            setAboutCheckNonce(0);
          }}
          autoCheckNonce={aboutCheckNonce}
          onUpdateAvailable={openUpdateNotice}
          onOpenShortcuts={() => openShortcuts('about')}
        />
        </Suspense>
      )}

      {showShortcuts && (
        <Suspense fallback={null}>
          <ShortcutsModal language={language} onClose={closeShortcuts} />
        </Suspense>
      )}

      {showUnsavedExitDialog && (
        <ConfirmDialog
          language={language}
          title={TRANSLATIONS[language].main.unsavedChanges}
          message={TRANSLATIONS[language].main.youHaveUnsavedChangesInTheCurrentNote}
          variant="warning"
          confirm
          confirmLabel={TRANSLATIONS[language].main.exitWithoutSaving}
          cancelLabel={TRANSLATIONS[language].general.cancel}
          onResolve={(accepted: boolean) => {
            setShowUnsavedExitDialog(false);
            window.cyberNotesAPI.respondUnsavedExit(accepted);
          }}
        />
      )}

      {showFirstCloseDialog && (
        <div className="modal-overlay" onClick={() => setShowFirstCloseDialog(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="first-close-title" style={{ width: 520 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header" style={{ justifyContent: 'space-between' }}>
              <h2 id="first-close-title" style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>
                {TRANSLATIONS[language].main.closeWindow}
              </h2>
              <Tooltip label={TRANSLATIONS[language].lockScreen.close} placement="bottom">
                <button
                  type="button"
                  className="settings-header-close"
                  onClick={() => setShowFirstCloseDialog(false)}
                  aria-label={TRANSLATIONS[language].lockScreen.close}
                >
                  <X size={15} />
                </button>
              </Tooltip>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                {TRANSLATIONS[language].main.whatWouldYouLikeToDoWhenClosing}
              </p>
              <button
                type="button"
                onClick={() => chooseFirstClose('tray')}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12, width: '100%',
                  padding: '12px 14px', borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-surface)', border: '1px solid var(--border)',
                  cursor: 'pointer', textAlign: 'left', color: 'var(--text-primary)',
                }}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-surface)'; }}
              >
                <span style={{
                  width: 40, height: 40, borderRadius: 10, flexShrink: 0,
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  background: 'color-mix(in srgb, var(--accent) 14%, transparent)',
                  border: '1px solid color-mix(in srgb, var(--accent) 35%, transparent)',
                  color: 'var(--accent-light)',
                }}>
                  <Download size={17} />
                </span>
                <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                  <span style={{ fontSize: 14, fontWeight: 700 }}>
                    {TRANSLATIONS[language].main.minimizeToTray}
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {TRANSLATIONS[language].main.keepsCyberNotesInTheBackground}
                  </span>
                </span>
                <EnterGlyph />
              </button>
              <button
                type="button"
                onClick={() => chooseFirstClose('quit')}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12, width: '100%',
                  padding: '12px 14px', borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-surface)', border: '1px solid var(--border)',
                  cursor: 'pointer', textAlign: 'left', color: 'var(--text-primary)',
                }}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-surface)'; }}
              >
                <span style={{
                  width: 40, height: 40, borderRadius: 10, flexShrink: 0,
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  background: 'rgba(var(--danger-rgb, 239, 68, 68), 0.15)',
                  border: '1px solid rgba(var(--danger-rgb, 239, 68, 68), 0.3)',
                  color: 'var(--danger)',
                }}>
                  <Power size={17} />
                </span>
                <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                  <span style={{ fontSize: 14, fontWeight: 700 }}>
                    {TRANSLATIONS[language].main.quit}
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {TRANSLATIONS[language].main.quitsCyberNotesCompletely}
                  </span>
                </span>
                <KeyHint>{TRANSLATIONS[language].main.space}</KeyHint>
              </button>
              <label style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer', userSelect: 'none' }}>
                <input
                  type="checkbox"
                  checked={firstCloseRemember}
                  onChange={(e) => setFirstCloseRemember(e.target.checked)}
                  style={{ width: 15, height: 15, accentColor: 'var(--accent)', cursor: 'pointer' }}
                />
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                  {TRANSLATIONS[language].main.rememberMyChoice}
                </span>
              </label>
            </div>
          </div>
        </div>
      )}

      <AnimatePresence>
        {recoveryDraft && recoveryNote && (
          <motion.div
            key={`draft-recovery-${recoveryDraft.note_id}`}
            {...modalOverlayMotion}
            style={{ ...modalOverlayStyle, zIndex: zVar('recovery-modal') }}
          >
            <motion.div
              {...modalCardMotion}
              className="glass-effect"
              style={{
                width: 'calc(560px * var(--ui-scale))',
                maxWidth: 'calc(100vw - 32px)',
                background: 'rgba(var(--dialog-rgb, 15, 15, 22), 0.97)',
                border: '1px solid color-mix(in srgb, var(--accent) 35%, transparent)',
                borderRadius: 'var(--radius-lg)',
                padding: '24px 28px',
                boxShadow: 'var(--shadow-elevated, 0 20px 50px rgba(0,0,0,0.65), 0 0 30px var(--accent-glow))',
                display: 'flex',
                flexDirection: 'column',
                gap: 18,
                userSelect: 'none',
                WebkitUserSelect: 'none',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                <div style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  flexShrink: 0,
                  background: 'var(--accent-dim)',
                  border: '1px solid color-mix(in srgb, var(--accent) 45%, transparent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--accent-light)',
                  fontSize: 22,
                }}>
                  ↻
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h3 style={{
                    fontSize: 'calc(16px * var(--ui-scale))',
                    fontWeight: 700,
                    color: 'var(--text-primary)',
                    margin: 0,
                  }}>
                    {TRANSLATIONS[language].main.recoverableDraft}
                  </h3>
                  <p style={{
                    fontSize: 'calc(12.5px * var(--ui-scale))',
                    color: 'var(--text-secondary)',
                    margin: '6px 0 0',
                    lineHeight: 1.5,
                  }}>
                    {fill(TRANSLATIONS[language].main.theNoteTitleHasADraftSavedBefore, { title: recoveryDraft.title || recoveryNote.title })}
                  </p>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {([
                  {
                    key: 'saved',
                    dot: 'var(--text-muted)',
                    label: TRANSLATIONS[language].main.savedVersion,
                    title: recoveryNote.title || (TRANSLATIONS[language].main.untitled),
                    when: formatRecoveryWhen(recoveryNote.updated_at, language),
                    words: countWordsOf(recoverySavedText),
                    excerpt: recoverySavedText || (TRANSLATIONS[language].main.empty),
                    highlight: recoveryTitlesDiffer,
                  },
                  {
                    key: 'draft',
                    dot: 'var(--accent-light)',
                    label: TRANSLATIONS[language].main.recoverableDraft,
                    title: recoveryDraft.title || (TRANSLATIONS[language].main.untitled),
                    when: formatRecoveryWhen(recoveryDraft.updated_at, language),
                    words: countWordsOf(recoveryDraftText),
                    excerpt: recoveryDraftText || (TRANSLATIONS[language].main.empty2),
                    highlight: recoveryTitlesDiffer,
                  },
                ] as const).map((side) => (
                  <div
                    key={side.key}
                    style={{
                      minWidth: 0,
                      border: side.highlight ? '1px solid var(--warning)' : '1px solid var(--border)',
                      borderRadius: 8,
                      background: 'var(--inset-bg, rgba(0, 0, 0, 0.25))',
                      padding: '9px 11px',
                      display: 'flex', flexDirection: 'column', gap: 5,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{
                        width: 7, height: 7, borderRadius: '50%',
                        background: side.dot, flexShrink: 0,
                      }} />
                      <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                        {side.label}
                      </span>
                    </div>
                    <div style={{
                      fontSize: 13, fontWeight: 700, color: 'var(--text-primary)',
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                      {side.title}
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                      {side.when}
                      {' · '}
                      {side.words === 1
                        ? (TRANSLATIONS[language].main.n1Word)
                        : (fill(TRANSLATIONS[language].editor.wordCount, { words: side.words }))}
                    </div>
                    <p style={{
                      margin: 0, fontSize: 11.5, color: 'var(--text-secondary)',
                      lineHeight: 1.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                      maxHeight: 96, overflowY: 'auto',
                    }}>
                      {side.excerpt}
                    </p>
                  </div>
                ))}
              </div>

              <p style={{
                fontSize: 'calc(11.5px * var(--ui-scale))',
                color: recoveryDraftIsStale ? 'var(--warning)' : 'var(--text-muted)',
                margin: 0,
                lineHeight: 1.45,
              }}>
                {recoveryDraftIsStale
                  ? (TRANSLATIONS[language].main.theSavedVersionChangedAfterThisDraftWas)
                  : (TRANSLATIONS[language].main.theSavedVersionWillNotChangeUntilYou)}
              </p>

              <div className="modal-actions is-stack">
                <button
                  type="button"
                  ref={recoveryPrimaryRef}
                  className="modal-action-btn is-save"
                  onClick={() => { void resolveDraftRecovery(true); }}
                >
                  {TRANSLATIONS[language].main.continueWithDraft}
                  <EnterGlyph />
                </button>
                <button
                  type="button"
                  className="modal-action-btn is-danger"
                  onClick={() => { void resolveDraftRecovery(false); }}
                >
                  {TRANSLATIONS[language].main.useSavedVersion}
                  <KeyHint>Esc</KeyHint>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal de Confirmación de Cierre de Pestaña Sucia */}
      <AnimatePresence>
        {noteToCloseWithDraft && (
          <motion.div
            key="close-dirty-tab"
            {...modalOverlayMotion}
            style={{ ...modalOverlayStyle, zIndex: zVar('app-modal') }}
          >
            <motion.div
              {...modalCardMotion}
              className="glass-effect"
              style={{
                width: 'calc(420px * var(--ui-scale))',
                background: 'rgba(var(--dialog-rgb, 15, 15, 22), 0.95)',
                border: '1px solid rgba(var(--warning-rgb, 234, 88, 12), 0.3)',
                borderRadius: 'var(--radius-lg)',
                padding: '24px 28px',
                boxShadow: 'var(--shadow-elevated, 0 20px 50px rgba(0,0,0,0.6), 0 0 30px rgba(var(--warning-rgb, 234, 88, 12), 0.05))',
                display: 'flex',
                flexDirection: 'column',
                gap: 20,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <div style={{
                  width: 48,
                  height: 48,
                  borderRadius: 12,
                  background: 'rgba(var(--warning-rgb, 234, 88, 12), 0.1)',
                  border: '1px solid rgba(var(--warning-rgb, 234, 88, 12), 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--warning-rgb, 234, 88, 12))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ filter: 'drop-shadow(0 0 6px rgba(var(--warning-rgb, 234, 88, 12), 0.6))' }}>
                    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/>
                    <line x1="12" y1="9" x2="12" y2="13"/>
                    <line x1="12" y1="17" x2="12.01" y2="17"/>
                  </svg>
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h3 style={{
                    fontSize: 'calc(16px * var(--ui-scale))',
                    fontWeight: 700,
                    color: 'var(--text-primary)',
                    margin: 0,
                    letterSpacing: '-0.01em',
                  }}>
                    {TRANSLATIONS[language].main.saveChanges}
                  </h3>
                  <p style={{
                    fontSize: 'calc(12px * var(--ui-scale))',
                    color: 'var(--text-muted)',
                    margin: '4px 0 0 0',
                    lineHeight: 1.4,
                  }}>
                    {fill(TRANSLATIONS[language].main.theNoteTitleHasUnsavedChangesIfYou, { title: draftCache[noteToCloseWithDraft.id]?.title || noteToCloseWithDraft.title })}
                  </p>
                </div>
              </div>

              <div className="modal-actions is-stack">
                <button type="button" className="modal-action-btn is-save" onClick={() => { void saveAndCloseDraftTab(); }}>
                  {TRANSLATIONS[language].main.saveClose}
                  <EnterGlyph />
                </button>
                <button type="button" className="modal-action-btn is-danger" onClick={closeDraftTabWithoutSaving}>
                  {TRANSLATIONS[language].main.closeWithoutSaving}
                </button>
                <button type="button" className="modal-action-btn is-cancel" onClick={() => setNoteToCloseWithDraft(null)}>
                  {TRANSLATIONS[language].general.cancel}
                  <KeyHint>Esc</KeyHint>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal de Confirmación al Navegar fuera de una nota con borrador (Caso A) */}
      <AnimatePresence>
        {pendingNavNoteId && (
          <motion.div
            key="leave-nav"
            {...modalOverlayMotion}
            style={{ ...modalOverlayStyle, zIndex: zVar('app-modal') }}
          >
            <motion.div
              {...modalCardMotion}
              className="glass-effect"
              style={{
                width: 'calc(420px * var(--ui-scale))',
                background: 'rgba(var(--dialog-rgb, 15, 15, 22), 0.95)',
                border: '1px solid rgba(var(--warning-rgb, 234, 88, 12), 0.3)',
                borderRadius: 'var(--radius-lg)',
                padding: '24px 28px',
                boxShadow: 'var(--shadow-elevated, 0 20px 50px rgba(0,0,0,0.6), 0 0 30px rgba(var(--warning-rgb, 234, 88, 12), 0.05))',
                display: 'flex', flexDirection: 'column', gap: 20,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <div style={{
                  width: 48, height: 48, borderRadius: 12,
                  background: 'rgba(var(--warning-rgb, 234, 88, 12), 0.1)',
                  border: '1px solid rgba(var(--warning-rgb, 234, 88, 12), 0.3)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--warning-rgb, 234, 88, 12))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ filter: 'drop-shadow(0 0 6px rgba(var(--warning-rgb, 234, 88, 12), 0.6))' }}>
                    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                    <line x1="12" y1="9" x2="12" y2="13" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h3 style={{ fontSize: 'calc(16px * var(--ui-scale))', fontWeight: 700, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.01em' }}>
                    {TRANSLATIONS[language].main.leaveWithoutSaving}
                  </h3>
                  <p style={{ fontSize: 'calc(12px * var(--ui-scale))', color: 'var(--text-muted)', margin: '4px 0 0 0', lineHeight: 1.4 }}>
                    {fill(TRANSLATIONS[language].main.theNoteValue1HasUnsavedChanges, { value1: (selectedNoteId && draftCache[selectedNoteId]?.title) || selectedNote?.title || '' })}
                  </p>
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', userSelect: 'none', fontSize: 'calc(12px * var(--ui-scale))', color: 'var(--text-muted)' }}>
                <input
                  type="checkbox"
                  checked={dontAskChecked}
                  onChange={e => setDontAskChecked(e.target.checked)}
                  style={{ accentColor: 'var(--accent)', width: 15, height: 15, cursor: 'pointer' }}
                />
                {TRANSLATIONS[language].main.doNotShowThisWarningAgain}
              </label>

              <div className="modal-actions is-stack">
                <button type="button" className="modal-action-btn is-save" onClick={() => { void saveAndLeaveNav(); }}>
                  {TRANSLATIONS[language].main.saveContinue}
                  <EnterGlyph />
                </button>
                <button type="button" className="modal-action-btn is-danger" onClick={() => { void discardAndLeaveNav(); }}>
                  {TRANSLATIONS[language].main.leaveWithoutSaving2}
                  <KeyHint>{TRANSLATIONS[language].main.space}</KeyHint>
                </button>
                <button type="button" className="modal-action-btn is-cancel" onClick={dismissLeaveNav}>
                  {TRANSLATIONS[language].main.stayHere}
                  <KeyHint>Esc</KeyHint>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <UpdaterBanner
        language={language}
        onNoticeChange={setUpdateNoticeVersion}
        openRequest={updateNoticeRequest}
        beforeInstall={async () => await draftFlushRef.current?.() ?? true}
      />

      {/* Status Bar (Hover Link) */}
      <AnimatePresence>
        {statusBarUrl && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            style={{
              position: 'fixed',
              bottom: 12,
              left: 12,
              background: 'var(--bg-modal)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-sm)',
              padding: '4px 10px',
              fontSize: 'calc(11px * var(--ui-scale))',
              color: 'var(--text-secondary)',
              maxWidth: '40vw',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              zIndex: zVar('word-menu'),
              pointerEvents: 'none',
              boxShadow: 'var(--shadow-elevated, 0 4px 12px rgba(0,0,0,0.5))',
            }}
            className="glass-effect"
          >
            {statusBarUrl}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
