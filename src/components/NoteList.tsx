import { logError } from '../utils/logging';
import { useRef, useEffect, useLayoutEffect, useState, useMemo, memo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Note, Folder } from '../types';
import { Language, TRANSLATIONS, fill, intlLocale } from '../languages';
import { Plus, Trash2, Star, Search, ArrowUpDown, ChevronDown, ChevronRight, Check, LayoutList, LayoutGrid, StretchHorizontal, FileText, Rows3, Pencil, FolderInput, ExternalLink, RotateCcw, AppWindow, FolderPlus, Eye, Copy, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useInputContextMenu } from '../hooks/useInputContextMenu';
import { useExclusiveMenu } from '../hooks/useExclusiveMenu';
import FolderIcon, { FILTER_COLORS } from './FolderIcon';
import { NOTE_TITLE_MAX_LENGTH } from '../utils/notes';
import Tooltip from './Tooltip';
import { restoreFocusWithoutTooltip } from '../utils/focusModality';
import { zVar } from '../utils/zLayers';
import { EnterGlyph, KeyHint, useModalKeys, useDialogFocusTrap } from './ModalActions';
import { useNoteMarquee } from '../hooks/useNoteMarquee';
import { measureNoteSelectionRects } from '../utils/noteSelection';
import { NOTE_DROP_RESULT_EVENT, writeNoteDragData, type NoteDropResult } from '../utils/noteDrag';

interface Props {
  language: Language;
  notes: Note[];
  folders: Folder[];
  selectedNoteId: string | null;
  onSelectNote: (id: string) => void;
  onDeselectNote?: () => void;
  onCreateNote: (kind?: 'note' | 'floating' | 'favorite') => void;
  onRequestCreateFolder: () => void;
  onDeleteNote: (id: string) => void;
  /** Returns the IDs that could not be deleted. */
  onDeleteNotes: (ids: string[], permanent?: boolean) => Promise<string[]>;
  onRestoreNote: (id: string) => void;
  onRestoreAllTrash: () => void;
  onPurgeNote: (id: string) => void;
  onEmptyTrash: () => void;
  trashCount: number;
  onTogglePin: (note: Note) => void;
  onMoveNote: (noteId: string, folderId: string | null) => void | Promise<void>;
  onRenameNote: (id: string, title: string) => void;
  onDuplicateNote: (id: string) => void;
  onRegisterDeleteSelected?: (handler: (id?: string) => void) => () => void;
  selectedFolder: Folder | null;
  searchQuery: string;
  onSearch?: (q: string) => void;
  singleColumn?: boolean;
  onSelectFolder?: (id: string | null) => void;
  uiScale?: number;
}

function formatDate(iso: string, language: Language): string {
  const d = new Date(iso);
  const now = new Date();
  
  const isToday = d.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = d.toDateString() === yesterday.toDateString();

  const locale = intlLocale(language);
  const timeStr = d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit', hour12: true });
  const dayNames = TRANSLATIONS[language].noteList.dayNames;

  if (isToday) return fill(dayNames.today, { time: timeStr });
  if (isYesterday) return fill(dayNames.yesterday, { time: timeStr });
  return `${d.toLocaleDateString(locale, { month: 'short', day: 'numeric' })}, ${timeStr}`;
}

export interface NoteGroup {
  key: string;
  label: string;
  isPinnedGroup?: boolean;
  isFloatingGroup?: boolean;
  notes: Note[];
}

function getDateGroupKeyAndLabel(
  dateIso: string,
  now: Date,
  startOfToday: Date,
  startOfYesterday: Date,
  startOf7Days: Date,
  startOf30Days: Date,
  language: Language
): { key: string; label: string } {
  const d = new Date(dateIso);
  if (isNaN(d.getTime())) {
    return { key: 'other', label: TRANSLATIONS[language].noteList.dateGroups.other };
  }

  if (d >= startOfToday) {
    return { key: 'today', label: TRANSLATIONS[language].noteList.dateGroups.today };
  }
  if (d >= startOfYesterday) {
    return { key: 'yesterday', label: TRANSLATIONS[language].noteList.dateGroups.yesterday };
  }
  if (d >= startOf7Days) {
    return { key: 'prev7', label: TRANSLATIONS[language].noteList.dateGroups.previous7 };
  }
  if (d >= startOf30Days) {
    return { key: 'prev30', label: TRANSLATIONS[language].noteList.dateGroups.previous30 };
  }

  const locale = intlLocale(language);
  if (d.getFullYear() === now.getFullYear()) {
    const monthStr = d.toLocaleDateString(locale, { month: 'long' });
    const capitalizedMonth = monthStr.charAt(0).toUpperCase() + monthStr.slice(1);
    return {
      key: `month_${d.getFullYear()}_${d.getMonth()}`,
      label: capitalizedMonth,
    };
  }

  const monthYearStr = d.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
  const capitalizedMonthYear = monthYearStr.charAt(0).toUpperCase() + monthYearStr.slice(1);
  return {
    key: `year_${d.getFullYear()}_${d.getMonth()}`,
    label: capitalizedMonthYear,
  };
}

/** Chronological rank for a date-group key, used to keep bucket order stable. */
function dateGroupRank(key: string, now: Date): number {
  if (key === 'today') return 0;
  if (key === 'yesterday') return 1;
  if (key === 'prev7') return 2;
  if (key === 'prev30') return 3;
  const match = /^(?:month|year)_(\d+)_(\d+)$/.exec(key);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    return 4 + (now.getFullYear() - year) * 12 + (now.getMonth() - month);
  }
  return Number.MAX_SAFE_INTEGER;
}

  /** Altura de slot virtual = card + márgenes verticales del diseño original. */
const ROW_NORMAL = 112;  // ~104 card + 8 (margin 4+4)
const ROW_COMPACT = 58;  // ~52 card + 6 (margin 3+3)
const ROW_DENSE = 38;    // ~34 card + 4 (margin 2+2)
type ViewMode = 'normal' | 'compact' | 'dense' | 'grid';
const VIEW_ORDER: ViewMode[] = ['normal', 'compact', 'dense', 'grid'];
// Orden de ciclo al pulsar la zona izquierda del botón de ordenar (el chevron abre el menú).
const SORT_ORDER: Array<'updated' | 'created' | 'alpha' | 'alpha-desc'> = ['updated', 'created', 'alpha', 'alpha-desc'];
const OVERSCAN = 8;
const FLOATING_GROUP_KEY = 'floating';
const FLOATING_GROUP_READY_KEY = 'note_list_floating_group_ready';

/**
 * Botón de doble acción estilo Examinar (CyberLauncher): la zona izquierda
 * ejecuta la acción principal y el chevron derecho despliega el flyout.
 * Hover sobre el chevron abre; clic en el chevron fija/suelta; el flyout se
 * cierra al salir (450ms), con Escape, resize o clic fuera.
 */
function DualActionButton({
  language,
  mainContent,
  mainLabel,
  mainTooltip,
  onMain,
  chevronTooltip,
  menuAlign = 'left',
  menuMinWidth = 172,
  renderMenu,
  mainStyle,
}: {
  language: Language;
  mainContent: React.ReactNode;
  mainLabel: string;
  mainTooltip: React.ReactNode;
  onMain: () => void;
  chevronTooltip: React.ReactNode;
  menuAlign?: 'left' | 'right';
  menuMinWidth?: number;
  renderMenu: (close: () => void) => React.ReactNode;
  mainStyle?: React.CSSProperties;
}) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | { top: number; right: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | null>(null);
  const pinnedRef = useRef(false);
  const openRef = useRef(false);
  openRef.current = open;

  const cancelClose = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };
  const closeMenu = useCallback(() => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    pinnedRef.current = false;
    setOpen(false);
  }, []);
  const scheduleClose = () => {
    cancelClose();
    if (pinnedRef.current) return;
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      setOpen(false);
    }, 450);
  };
  const updatePos = () => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (menuAlign === 'right') {
      setMenuPos({ top: rect.bottom + 4, right: Math.max(8, window.innerWidth - rect.right) });
    } else {
      const margin = 8;
      setMenuPos({ top: rect.bottom + 4, left: Math.max(margin, Math.min(rect.left, window.innerWidth - menuMinWidth - margin)) });
    }
  };

  useEffect(() => () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
  }, []);

  // Cierre global: Escape, resize y clic fuera (pill y flyout).
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-dual-menu]')) return;
      if (wrapRef.current?.contains(target)) return;
      closeMenu();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu();
    };
    const onResize = () => closeMenu();
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [open, closeMenu]);

  const togglePin = () => {
    cancelClose();
    if (openRef.current && pinnedRef.current) {
      pinnedRef.current = false;
      setOpen(false);
    } else {
      updatePos();
      pinnedRef.current = true;
      setOpen(true);
    }
  };
  const runMain = () => {
    closeMenu();
    onMain();
  };

  return (
    <div
      ref={wrapRef}
      onMouseEnter={cancelClose}
      onMouseLeave={scheduleClose}
      style={{ position: 'relative', flexShrink: 0 }}
    >
      <div
        role="group"
        aria-label={mainLabel}
        style={{
          display: 'inline-flex',
          alignItems: 'stretch',
          borderRadius: 8,
          background: 'rgba(255, 255, 255, 0.02)',
          border: open ? '1px solid var(--accent)' : '1px solid var(--border)',
          boxShadow: open ? '0 0 8px var(--accent-glow)' : 'none',
          overflow: 'hidden',
          transition: 'border-color 0.15s, box-shadow 0.15s',
        }}
      >
        {/* Sin tooltips encimados mientras el flyout propio está abierto
            (misma convención que la barra del editor): el tooltip se
            posaba sobre la primera opción del menú. */}
        <Tooltip placement="bottom" label={open ? null : mainTooltip}>
          <button
            type="button"
            onClick={runMain}
            aria-label={mainLabel}
            onMouseEnter={e => {
              e.currentTarget.style.background = 'var(--accent-dim)';
              e.currentTarget.style.color = 'var(--accent-light)';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = 'var(--text-muted)';
            }}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '5px 10px', border: 'none', background: 'transparent',
              color: 'var(--text-muted)', cursor: 'pointer',
              fontSize: 'calc(12px * var(--ui-scale))', fontWeight: 500,
              fontFamily: 'inherit', lineHeight: 1.2, whiteSpace: 'nowrap',
              ...mainStyle,
            }}
          >
            {mainContent}
          </button>
        </Tooltip>
        <div aria-hidden="true" style={{ width: 1, background: 'var(--border)', margin: '5px 0', flexShrink: 0 }} />
        <Tooltip placement="bottom" label={open ? null : chevronTooltip}>
          <button
            type="button"
            onClick={togglePin}
            onMouseEnter={e => {
              cancelClose();
              updatePos();
              setOpen(true);
              e.currentTarget.style.background = 'var(--accent-dim)';
              e.currentTarget.style.color = 'var(--accent-light)';
            }}
            onMouseLeave={e => {
              if (!openRef.current) {
                e.currentTarget.style.background = 'transparent';
                e.currentTarget.style.color = 'var(--text-muted)';
              }
            }}
            aria-label={typeof chevronTooltip === 'string' ? chevronTooltip : mainLabel}
            aria-haspopup="menu"
            aria-expanded={open}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              padding: '0 7px', border: 'none', cursor: 'pointer',
              background: open ? 'var(--accent-dim)' : 'transparent',
              color: open ? 'var(--accent-light)' : 'var(--text-muted)',
              transition: 'background 0.15s, color 0.15s',
            }}
          >
            <ChevronDown size={12} style={{ opacity: 0.8, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
          </button>
        </Tooltip>
      </div>
      {createPortal(
        <AnimatePresence>
          {open && menuPos && (
            <motion.div
              data-dual-menu="true"
              role="menu"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14 }}
              className="new-note-split-menu"
              style={{ ...menuPos, minWidth: menuMinWidth }}
              onMouseEnter={cancelClose}
              onMouseLeave={scheduleClose}
            >
              {renderMenu(closeMenu)}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}

function NewNoteSplitButton({
  language,
  createNoteLabel,
  createNoteAriaLabel,
  showFloatingOption,
  showFavoriteOption,
  showNoteOption,
  showFolderOption,
  onCreateNote,
  onRequestCreateFolder,
}: {
  language: Language;
  createNoteLabel: string;
  createNoteAriaLabel: string;
  showFloatingOption: boolean;
  showFavoriteOption: boolean;
  showNoteOption: boolean;
  showFolderOption: boolean;
  onCreateNote: (kind?: 'note' | 'floating' | 'favorite') => void;
  onRequestCreateFolder: () => void;
}) {
  const t = TRANSLATIONS[language];
  const hasExtras = showFloatingOption || showFavoriteOption || showNoteOption || showFolderOption;

  if (!hasExtras) {
    return (
      <button
        className="new-note-btn"
        type="button"
        onClick={() => onCreateNote()}
        aria-label={createNoteAriaLabel}
        style={{
          minWidth: 96,
          justifyContent: 'center',
          alignItems: 'center',
          gap: 6,
          fontSize: 'calc(12px * var(--ui-scale))',
          lineHeight: 1.2,
          whiteSpace: 'nowrap',
          flexShrink: 0,
        }}
      >
        <Plus size={14} style={{ flexShrink: 0 }} />
        {createNoteLabel}
      </button>
    );
  }

  return (
    <div className="new-note-split">
      <DualActionButton
        language={language}
        mainContent={<><Plus size={14} style={{ flexShrink: 0 }} />{createNoteLabel}</>}
        mainLabel={createNoteAriaLabel}
        mainTooltip={t.noteList.addNote}
        onMain={() => onCreateNote()}
        chevronTooltip={TRANSLATIONS[language].noteList.moreCreateOptions}
        menuAlign="left"
        mainStyle={{ minWidth: 96, justifyContent: 'center' }}
        renderMenu={(close) => (
          <>
            {showNoteOption && (
              <button
                type="button"
                role="menuitem"
                className="new-note-split-item"
                onClick={() => { onCreateNote('note'); close(); }}
              >
                <FileText size={14} />
                {t.noteList.newNoteShort}
              </button>
            )}
            {showFloatingOption && (
              <button
                type="button"
                role="menuitem"
                className="new-note-split-item"
                onClick={() => { onCreateNote('floating'); close(); }}
              >
                <AppWindow size={14} />
                {t.noteList.newFloatingNote}
              </button>
            )}
            {showFavoriteOption && (
              <button
                type="button"
                role="menuitem"
                className="new-note-split-item"
                onClick={() => { onCreateNote('favorite'); close(); }}
              >
                <Star size={14} />
                {t.noteList.newFavoriteShort}
              </button>
            )}
            {showFolderOption && (
              <button
                type="button"
                role="menuitem"
                className="new-note-split-item"
                onClick={() => { onRequestCreateFolder(); close(); }}
              >
                <FolderPlus size={14} />
                {t.noteList.newFolderShort}
              </button>
            )}
          </>
        )}
      />
    </div>
  );
}

export default function NoteList({
  language, notes: initialNotes, folders, selectedNoteId, onSelectNote, onDeselectNote, onCreateNote,
  onRequestCreateFolder,
  onDeleteNote, onDeleteNotes, onRestoreNote, onRestoreAllTrash, onPurgeNote, onEmptyTrash, trashCount,
  onTogglePin, onMoveNote, onRenameNote, onDuplicateNote, onRegisterDeleteSelected,
  selectedFolder, searchQuery, onSearch, singleColumn = false, onSelectFolder, uiScale = 1,
}: Props) {
  useDialogFocusTrap();
  const t = TRANSLATIONS[language];
  const isStickyFolder = selectedFolder?.id === 'sticky';
  const isFavoriteFolder = selectedFolder?.id === 'favorites';
  const isUnfiledFolder = selectedFolder?.id === 'floating';
  const isTrashFolder = selectedFolder?.id === 'trash';
  const createNoteLabel = t.noteList.add;
  const createNoteTooltip = t.noteList.addNote;
  const [sortBy, setSortBy] = useState<'updated' | 'created' | 'alpha' | 'alpha-desc'>('updated');
  const [viewMode, setViewMode] = useState<ViewMode>('normal');
  const sortLabel = sortBy === 'updated'
    ? (TRANSLATIONS[language].noteList.recent)
    : sortBy === 'created'
      ? (TRANSLATIONS[language].sidebar.recentCreated)
      : sortBy === 'alpha' ? 'A-Z' : 'Z-A';
  const cycleSort = useCallback(() => {
    setSortBy(prev => SORT_ORDER[(SORT_ORDER.indexOf(prev) + 1) % SORT_ORDER.length]);
  }, []);
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number, note: Note } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);
  const closeContextMenu = useCallback(() => setContextMenu(null), []);
  useExclusiveMenu(contextMenu !== null, closeContextMenu, { closeOnEscape: true });
  const [isHovering, setIsHovering] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [hiddenCount, setHiddenCount] = useState(0);
  const [renameTarget, setRenameTarget] = useState<Note | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [notesToDelete, setNotesToDelete] = useState<Note[] | null>(null);
  const noteToDelete = notesToDelete?.[0] ?? null;
  const setNoteToDelete = useCallback((note: Note | null) => setNotesToDelete(note ? [note] : null), []);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [selectionBusy, setSelectionBusy] = useState(false);
  const [selectionError, setSelectionError] = useState(false);
  const [skipMoveToTrashConfirmation, setSkipMoveToTrashConfirmation] = useState(false);
  const [dontAskMoveToTrash, setDontAskMoveToTrash] = useState(false);
  const [showEmptyTrashConfirm, setShowEmptyTrashConfirm] = useState(false);
  const [openStickyIds, setOpenStickyIds] = useState<string[]>([]);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(600);
  const listRef = useRef<HTMLDivElement>(null);
  // Al cerrar el diálogo de renombrar el foco vuelve a la lista (sin abrir el
  // tooltip de ningún disparador) en lugar de perderse en <body>.
  const closeRename = useCallback(() => {
    setRenameTarget(null);
    restoreFocusWithoutTooltip(listRef.current);
  }, []);
  const inputMenu = useInputContextMenu(language);
  const folderMap = useMemo(() => {
    const m = new Map<string, Folder>();
    folders.forEach(f => m.set(f.id, f));
    return m;
  }, [folders]);

  useEffect(() => {
    let active = true;
    window.cyberNotesAPI?.getOpenStickyNotes().then((ids) => {
      if (active && Array.isArray(ids)) setOpenStickyIds(ids);
    });
    const unregister = window.cyberNotesAPI?.onStickyListChanged((ids) => {
      if (active) setOpenStickyIds(ids);
    });
    return () => {
      active = false;
      if (unregister) unregister();
    };
  }, []);

  useEffect(() => {
    let active = true;
    window.cyberNotesAPI?.getSetting('confirm_move_note_to_trash_dismissed').then((value) => {
      if (active) setSkipMoveToTrashConfirmation(value === 'true');
    });
    const unregister = window.cyberNotesAPI?.onSettingChanged((data) => {
      if (data.key === 'confirm_move_note_to_trash_dismissed') {
        setSkipMoveToTrashConfirmation(data.value === 'true');
      }
    });
    return () => {
      active = false;
      if (unregister) unregister();
    };
  }, []);

  const confirmDelete = async () => {
    if (!notesToDelete || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError(false);
    try {
      if (!isTrashFolder && notesToDelete.length === 1 && dontAskMoveToTrash) {
        await window.cyberNotesAPI.setSetting('confirm_move_note_to_trash_dismissed', 'true');
        setSkipMoveToTrashConfirmation(true);
      }
      const failed = new Set(await onDeleteNotes(notesToDelete.map(note => note.id), isTrashFolder));
      const targets = new Set(notesToDelete.map(note => note.id));
      setSelectedIds(previous => new Set([...previous].filter(id => !targets.has(id) || failed.has(id))));
      if (failed.size) {
        setNotesToDelete(notesToDelete.filter(note => failed.has(note.id)));
        setDeleteError(true);
      } else {
        setNoteToDelete(null);
        setContextMenu(null);
      }
    } catch (error) {
      logError('[CyberNotes] Could not delete selected notes:', error);
      setDeleteError(true);
    } finally {
      setDeleteBusy(false);
    }
  };

  useModalKeys({
    enabled: !!noteToDelete && !deleteBusy,
    onEsc: () => setNoteToDelete(null),
    onEnter: () => { void confirmDelete(); },
  });

  useModalKeys({
    enabled: showEmptyTrashConfirm,
    onEsc: () => setShowEmptyTrashConfirm(false),
    onEnter: () => { void onEmptyTrash(); setShowEmptyTrashConfirm(false); },
  });

  const COLLAPSED_GROUPS_STORAGE_KEY = 'cybernotes_notelist_collapsed_groups';
  const COLLAPSED_GROUPS_SETTING_KEY = 'note_list_collapsed_groups';
  const [groupByDate, setGroupByDate] = useState(true);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem(COLLAPSED_GROUPS_STORAGE_KEY);
      const ready = localStorage.getItem(FLOATING_GROUP_READY_KEY) === 'true';
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const next = new Set<string>(parsed);
          if (!ready) next.add(FLOATING_GROUP_KEY);
          return next;
        }
      }
    } catch {}
    return new Set([FLOATING_GROUP_KEY]);
  });

  const persistCollapsedGroups = useCallback((groups: Set<string>) => {
    const serialized = JSON.stringify(Array.from(groups));
    void window.cyberNotesAPI?.setSetting(COLLAPSED_GROUPS_SETTING_KEY, serialized);
    try {
      // Keep the old local value as a fallback for existing profiles.
      localStorage.setItem(COLLAPSED_GROUPS_STORAGE_KEY, serialized);
    } catch {}
  }, []);

  // Cargar preferencias de lista y migrar el estado local anterior a settings.
  useEffect(() => {
    let active = true;
    const loadListPreferences = async () => {
      const settings = await window.cyberNotesAPI.getSettings([
        'note_list_view_mode',
        'note_list_group_by_date',
        COLLAPSED_GROUPS_SETTING_KEY,
        FLOATING_GROUP_READY_KEY,
      ]);
      if (!active) return;

      const viewModeValue = settings.note_list_view_mode;
      if (viewModeValue === 'compact' || viewModeValue === 'dense' || viewModeValue === 'grid' || viewModeValue === 'normal') {
        setViewMode(viewModeValue);
      }

      const groupByDateValue = settings.note_list_group_by_date;
      if (groupByDateValue !== null) {
        setGroupByDate(groupByDateValue !== 'false' && groupByDateValue !== '0');
      }

      const floatingReady = settings[FLOATING_GROUP_READY_KEY] === 'true';
      const markFloatingReady = (groups: Set<string>) => {
        if (floatingReady) return groups;
        groups.add(FLOATING_GROUP_KEY);
        void window.cyberNotesAPI?.setSetting(FLOATING_GROUP_READY_KEY, 'true');
        try { localStorage.setItem(FLOATING_GROUP_READY_KEY, 'true'); } catch {}
        persistCollapsedGroups(groups);
        return groups;
      };

      if (settings[COLLAPSED_GROUPS_SETTING_KEY]) {
        try {
          const parsed = JSON.parse(settings[COLLAPSED_GROUPS_SETTING_KEY] as string);
          if (Array.isArray(parsed)) setCollapsedGroups(markFloatingReady(new Set(parsed)));
        } catch {
          // Ignore malformed preference data and retain the current fallback.
        }
      } else {
        try {
          const legacy = localStorage.getItem(COLLAPSED_GROUPS_STORAGE_KEY);
          if (legacy) {
            const parsed = JSON.parse(legacy);
            if (Array.isArray(parsed)) {
              const migrated = markFloatingReady(new Set<string>(parsed));
              setCollapsedGroups(migrated);
            }
          } else {
            setCollapsedGroups(markFloatingReady(new Set([FLOATING_GROUP_KEY])));
          }
        } catch {}
      }
    };
    void loadListPreferences();
    return () => { active = false; };
  }, [persistCollapsedGroups]);

  // Alterna y persiste la agrupación por fecha
  const handleToggleGroupByDate = () => {
    const next = !groupByDate;
    setGroupByDate(next);
    void window.cyberNotesAPI?.setSetting('note_list_group_by_date', next ? 'true' : 'false');
  };

  const toggleGroupCollapse = (groupKey: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(groupKey)) {
        next.delete(groupKey);
      } else {
        next.add(groupKey);
      }
      persistCollapsedGroups(next);
      return next;
    });
  };

  // Alterna y persiste la vista elegida (también vía Alt+V y el desplegable).
  const handleToggleViewMode = useCallback(() => {
    setViewMode(prev => {
      const next = VIEW_ORDER[(VIEW_ORDER.indexOf(prev) + 1) % VIEW_ORDER.length];
      void window.cyberNotesAPI?.setSetting('note_list_view_mode', next);
      return next;
    });
  }, []);

  const applyViewMode = (m: ViewMode) => {
    setViewMode(m);
    void window.cyberNotesAPI?.setSetting('note_list_view_mode', m);
  };

  // Alt+V: alternar vista de la lista (mnemotecnia Vistas/Views).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key.toLowerCase() !== 'v') return;
      // The editor claims Alt+V for the video dialog and marks it handled;
      // otherwise the note list switched views at the same time.
      if (e.defaultPrevented) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      handleToggleViewMode();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleToggleViewMode]);

  useEffect(() => {
    if (!contextMenu) return;
    const closeOutside = (event: MouseEvent) => {
      if (contextMenuRef.current?.contains(event.target as Node)) return;
      closeContextMenu();
    };
    document.addEventListener('mousedown', closeOutside);
    document.addEventListener('click', closeOutside);
    return () => {
      document.removeEventListener('mousedown', closeOutside);
      document.removeEventListener('click', closeOutside);
    };
  }, [contextMenu, closeContextMenu]);

  // Lógica de ordenación
  const sortedNotes = useMemo(() => {
    return [...initialNotes].sort((a, b) => {
      if (a.pinned !== b.pinned) return b.pinned - a.pinned;
      if (sortBy === 'updated') return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
      if (sortBy === 'created') return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      if (sortBy === 'alpha') return a.title.localeCompare(b.title);
      return b.title.localeCompare(a.title);
    });
  }, [initialNotes, sortBy]);

  const isolateFloatingNotes = !isStickyFolder && !isTrashFolder && !isUnfiledFolder;

  const { floatingNotes, regularNotes } = useMemo(() => {
    if (!isolateFloatingNotes) {
      return { floatingNotes: [] as Note[], regularNotes: sortedNotes };
    }
    const floating: Note[] = [];
    const regular: Note[] = [];
    for (const note of sortedNotes) {
      if (openStickyIds.includes(note.id)) floating.push(note);
      else regular.push(note);
    }
    return { floatingNotes: floating, regularNotes: regular };
  }, [sortedNotes, isolateFloatingNotes, openStickyIds]);

  const isGroupingActive = groupByDate && (sortBy === 'updated' || sortBy === 'created');
  // Un solo criterio cada vez: con la agrupación por fecha activa, las notas
  // van todas a sus cubos de fecha (favoritas y flotantes se reconocen por
  // sus iconos); la sección de flotantes solo aparece sin agrupación.
  const showFloatingSection = floatingNotes.length > 0 && !isGroupingActive;
  const useGroupLayout = isGroupingActive || showFloatingSection;

  // Recompute date buckets when the local calendar day rolls over while the
  // app stays open, so Today/Yesterday labels do not go stale at midnight.
  const [dateGroupDay, setDateGroupDay] = useState(() => new Date().toDateString());
  useEffect(() => {
    if (!isGroupingActive) return;
    const now = new Date();
    const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 50);
    const timer = setTimeout(() => {
      setDateGroupDay(new Date().toDateString());
    }, Math.max(1000, nextDay.getTime() - now.getTime()));
    return () => clearTimeout(timer);
  }, [isGroupingActive, dateGroupDay]);

  const noteGroups = useMemo<NoteGroup[]>(() => {
    const groups: NoteGroup[] = [];

    if (showFloatingSection) {
      groups.push({
        key: FLOATING_GROUP_KEY,
        label: t.sidebar.stickyNotes,
        isFloatingGroup: true,
        notes: floatingNotes,
      });
    }

    if (!isGroupingActive) return groups;

    const now = new Date(dateGroupDay);
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfYesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const startOf7Days = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    const startOf30Days = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);

    const notesForDateGroups: Note[] = [...sortedNotes];

    const groupMap = new Map<string, NoteGroup>();

    for (const note of notesForDateGroups) {
      const dateIso = sortBy === 'created' ? note.created_at : note.updated_at;
      const { key, label } = getDateGroupKeyAndLabel(
        dateIso,
        now,
        startOfToday,
        startOfYesterday,
        startOf7Days,
        startOf30Days,
        language
      );

      let group = groupMap.get(key);
      if (!group) {
        group = { key, label, notes: [] };
        groupMap.set(key, group);
        groups.push(group);
      }
      group.notes.push(note);
    }

    // Order buckets chronologically (today, yesterday, previous 7/30 days,
    // then months newest first) instead of by first appearance. Notes are
    // sorted pinned-first, so an old pinned note would otherwise create an
    // old bucket at the very top and push today/yesterday below it.
    return groups.sort((a, b) => dateGroupRank(a.key, now) - dateGroupRank(b.key, now));
  }, [floatingNotes, sortedNotes, isGroupingActive, showFloatingSection, sortBy, language, t.sidebar.stickyNotes, dateGroupDay]);

  // Si la nota seleccionada está en un grupo colapsado, expandirlo automáticamente.
  // Solo al CAMBIAR de selección: si el usuario contrae a mano el grupo que
  // contiene la nota actual, su decisión se respeta (sin este guard, el efecto
  // re-expandía de inmediato y el toggle parecía no hacer nada).
  const lastAutoExpandNoteRef = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedNoteId || !useGroupLayout) return;
    if (lastAutoExpandNoteRef.current === selectedNoteId) return;
    lastAutoExpandNoteRef.current = selectedNoteId;
    for (const g of noteGroups) {
      if (g.key === FLOATING_GROUP_KEY) continue;
      if (g.notes.some(n => n.id === selectedNoteId)) {
        if (collapsedGroups.has(g.key)) {
          setCollapsedGroups(prev => {
            const next = new Set(prev);
            next.delete(g.key);
            persistCollapsedGroups(next);
            return next;
          });
        }
        break;
      }
    }
  }, [selectedNoteId, useGroupLayout, noteGroups, persistCollapsedGroups, collapsedGroups]);

  const navigableNotes = useMemo(() => {
    if (!useGroupLayout) return sortedNotes;
    const list: Note[] = [];
    for (const group of noteGroups) {
      if (!collapsedGroups.has(group.key)) {
        list.push(...group.notes);
      }
    }
    if (!isGroupingActive) list.push(...regularNotes);
    return list;
  }, [useGroupLayout, isGroupingActive, sortedNotes, regularNotes, noteGroups, collapsedGroups]);

  const effectiveScale = uiScale || 1;
  const rowHeight = Math.round((
    viewMode === 'normal' ? ROW_NORMAL : viewMode === 'compact' ? ROW_COMPACT : ROW_DENSE
  ) * (viewMode === 'dense' ? Math.max(1, effectiveScale) : effectiveScale));
  const rowPadding = viewMode === 'dense'
    ? 'calc(2px * var(--ui-scale)) 0'
    : viewMode === 'compact'
      ? 'calc(3px * var(--ui-scale)) 0'
      : 'calc(4px * var(--ui-scale)) 0';
  const virtualNotes = (!isGroupingActive && showFloatingSection) ? regularNotes : sortedNotes;
  const totalHeight = virtualNotes.length * rowHeight;

  // Virtualización: solo montar filas visibles
  const { startIndex, endIndex, offsetY } = useMemo(() => {
    const start = Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN);
    const visible = Math.ceil(viewportHeight / rowHeight) + OVERSCAN * 2;
    const end = Math.min(virtualNotes.length, start + visible);
    return { startIndex: start, endIndex: end, offsetY: start * rowHeight };
  }, [scrollTop, viewportHeight, rowHeight, virtualNotes.length]);

  const visibleNotes = useMemo(
    () => virtualNotes.slice(startIndex, endIndex),
    [virtualNotes, startIndex, endIndex]
  );

  const selectionAnchorRef = useRef<string | null>(null);
  const marquee = useNoteMarquee(listRef, () => listRef.current ? measureNoteSelectionRects(
    listRef.current,
    !isGroupingActive && viewMode !== 'grid' ? virtualNotes.map(note => note.id) : [],
    rowHeight,
  ) : [], () => { selectionAnchorRef.current = null; onDeselectNote?.(); });
  const { selectedIds, setSelectedIds, clear: clearSelection } = marquee;
  const [draggedIds, setDraggedIds] = useState<Set<string>>(new Set());
  const dragPreviewRef = useRef<HTMLDivElement | null>(null);
  const clearDragPreview = useCallback(() => {
    dragPreviewRef.current?.remove();
    dragPreviewRef.current = null;
  }, []);
  const availableNoteIdsRef = useRef(new Set<string>());
  availableNoteIdsRef.current = new Set(initialNotes.map(note => note.id));
  useEffect(() => {
    const finishDrag = () => { setDraggedIds(new Set()); clearDragPreview(); };
    const dropped = (event: Event) => {
      const { movedIds, failedIds } = (event as CustomEvent<NoteDropResult>).detail;
      const moved = new Set(movedIds);
      setSelectedIds(previous => new Set([
        ...[...previous].filter(id => !moved.has(id)),
        ...failedIds.filter(id => availableNoteIdsRef.current.has(id)),
      ]));
      setSelectionError(failedIds.length > 0);
    };
    window.addEventListener('cybernotes:dragend', finishDrag);
    window.addEventListener('dragend', finishDrag);
    window.addEventListener(NOTE_DROP_RESULT_EVENT, dropped);
    return () => {
      window.removeEventListener('cybernotes:dragend', finishDrag);
      window.removeEventListener('dragend', finishDrag);
      window.removeEventListener(NOTE_DROP_RESULT_EVENT, dropped);
      clearDragPreview();
    };
  }, [setSelectedIds, clearDragPreview]);
  const startNoteDrag = (event: React.DragEvent, note: Note) => {
    if (isTrashFolder) { event.preventDefault(); return; }
    const ids = selectedIds.has(note.id) ? navigableNotes.filter(item => selectedIds.has(item.id)).map(item => item.id) : [note.id];
    if (selectedIds.size && !selectedIds.has(note.id)) setSelectedIds(new Set([note.id]));
    setDraggedIds(new Set(ids));
    writeNoteDragData(event.dataTransfer, note.id, ids);
    clearDragPreview();
    if (ids.length > 1) {
      const preview = document.createElement('div');
      preview.className = 'note-drag-preview';
      preview.setAttribute('aria-hidden', 'true');
      preview.textContent = fill(TRANSLATIONS[language].noteList.lengthNotes, { length: ids.length });
      document.body.appendChild(preview);
      dragPreviewRef.current = preview;
      event.dataTransfer.setDragImage(preview, -12, -12);
    }
  };
  const endNoteDrag = () => {
    setDraggedIds(new Set());
    window.dispatchEvent(new CustomEvent('cybernotes:dragend'));
  };
  useEffect(() => {
    if (!selectedIds.size) setSelectionError(false);
  }, [selectedIds.size]);
  useEffect(() => {
    clearSelection();
    selectionAnchorRef.current = null;
  }, [selectedFolder?.id, searchQuery, viewMode, sortBy, groupByDate, collapsedGroups, clearSelection]);
  useEffect(() => {
    const available = new Set(navigableNotes.map(note => note.id));
    setSelectedIds(previous => {
      const next = new Set([...previous].filter(id => available.has(id)));
      return next.size === previous.size ? previous : next;
    });
  }, [navigableNotes, setSelectedIds]);
  const isNoteSelected = (id: string) => selectedIds.size ? selectedIds.has(id) : selectedNoteId === id;
  const handleNoteClick = (event: React.MouseEvent, note: Note) => {
    if (event.shiftKey) {
      const anchor = selectionAnchorRef.current ?? selectedNoteId ?? note.id;
      const start = navigableNotes.findIndex(item => item.id === anchor);
      const end = navigableNotes.findIndex(item => item.id === note.id);
      const ids = navigableNotes.slice(Math.min(start < 0 ? end : start, end), Math.max(start, end) + 1).map(item => item.id);
      setSelectedIds(previous => new Set(event.ctrlKey || event.metaKey ? [...previous, ...ids] : ids));
    } else if (event.ctrlKey || event.metaKey) {
      const next = new Set(selectedIds.size ? selectedIds : (navigableNotes.some(item => item.id === selectedNoteId) ? [selectedNoteId!] : []));
      if (next.has(note.id)) next.delete(note.id);
      else next.add(note.id);
      setSelectedIds(next);
      if (!next.size) onDeselectNote?.();
      selectionAnchorRef.current = note.id;
    } else {
      clearSelection();
      selectionAnchorRef.current = note.id;
      if (isNoteSelected(note.id) && onDeselectNote) onDeselectNote();
      else onSelectNote(note.id);
    }
    listRef.current?.focus({ preventScroll: true });
  };

  // Calcular notas ocultas debajo del scroll + medir viewport
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const update = () => {
      setViewportHeight(el.clientHeight);
      setScrollTop(el.scrollTop);
      const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (remaining > 10 && sortedNotes.length > 0) {
        const ratio = remaining / el.scrollHeight;
        const hidden = Math.max(1, Math.round(ratio * sortedNotes.length));
        setHiddenCount(Math.min(hidden, sortedNotes.length));
      } else {
        setHiddenCount(0);
      }
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      ro.disconnect();
    };
  }, [sortedNotes.length]);

  // Cabecera colapsable de grupo (las filas y las tarjetas comparten la misma).
  const renderNoteGroupHeader = (group: NoteGroup) => {
    const isCollapsed = collapsedGroups.has(group.key);
    return (
      <Tooltip
        placement="bottom"
        label={isCollapsed
          ? (TRANSLATIONS[language].noteList.expandSection)
          : (TRANSLATIONS[language].noteList.collapseSection)}
      >
      <div
        className="note-group-header"
        onClick={() => toggleGroupCollapse(group.key)}
      >
        <span
          className="note-group-chevron"
          style={{
            transform: isCollapsed ? 'rotate(0deg)' : 'rotate(90deg)',
          }}
        >
          <ChevronRight size={12} />
        </span>
        <span className="note-group-title">
          {group.isPinnedGroup && (
            <Star size={11} style={{ fill: 'currentColor', opacity: 0.85 }} />
          )}
          {group.isFloatingGroup && (
            <AppWindow size={11} style={{ opacity: 0.85 }} />
          )}
          {group.label}
        </span>
        <span className="note-group-line" />
        <span className="note-group-badge">{group.notes.length}</span>
      </div>
      </Tooltip>
    );
  };

  // Parrilla de tarjetas cuadradas para una lista de notas.
  const renderNoteGrid = (notes: Note[], isFloatingGroup: boolean) => (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fill, minmax(calc(118px * var(--ui-scale)), 1fr))',
      gap: 'calc(10px * var(--ui-scale))',
      padding: 'calc(4px * var(--ui-scale)) calc(12px * var(--ui-scale)) calc(12px * var(--ui-scale))',
      alignContent: 'start',
    }}>
      {notes.map(note => {
        const folder = note.folder_id ? (folderMap.get(note.folder_id) ?? null) : null;
        return (
          <NoteCard
            key={note.id}
            language={language}
            note={note}
            folder={folder}
            isSelected={isNoteSelected(note.id)}
            isDragging={draggedIds.has(note.id)}
            onDragStart={event => startNoteDrag(event, note)}
            onDragEnd={endNoteDrag}
            isContextActive={contextMenu?.note.id === note.id}
            isStickyOpen={openStickyIds.includes(note.id)}
            isTrash={isTrashFolder}
            onClick={event => handleNoteClick(event, note)}
            onDelete={() => requestDeleteNote(note)}
            onContextMenu={(e) => handleContextMenu(e, note)}
          />
        );
      })}
    </div>
  );

  const scrollNoteIntoView = useCallback((noteId: string, index: number) => {
    if (!listRef.current) return;
    // En grid no hay filas virtuales: localizar por DOM como en grupos.
    if (useGroupLayout || viewMode === 'grid') {
      requestAnimationFrame(() => {
        const el = listRef.current?.querySelector(`[data-note-id="${noteId}"]`) as HTMLElement | null;
        if (el) {
          el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      });
    } else {
      const el = listRef.current;
      const targetTop = index * rowHeight;
      const currentScroll = el.scrollTop;
      const viewportH = el.clientHeight;
      if (targetTop < currentScroll) {
        el.scrollTo({ top: targetTop, behavior: 'smooth' });
      } else if (targetTop + rowHeight > currentScroll + viewportH) {
        el.scrollTo({ top: targetTop + rowHeight - viewportH, behavior: 'smooth' });
      }
    }
  }, [useGroupLayout, rowHeight, viewMode]);

  const requestDeleteNote = useCallback((note: Note) => {
    if (!isTrashFolder && skipMoveToTrashConfirmation) {
      void onDeleteNote(note.id);
      return;
    }
    setDontAskMoveToTrash(false);
    setDeleteError(false);
    setNoteToDelete(note);
  }, [isTrashFolder, onDeleteNote, skipMoveToTrashConfirmation, setNoteToDelete]);

  const requestDeleteSelection = useCallback((targets = sortedNotes.filter(note => selectedIds.has(note.id))) => {
    if (!targets.length) return;
    setDontAskMoveToTrash(false);
    setDeleteError(false);
    setNotesToDelete(targets);
    setContextMenu(null);
  }, [sortedNotes, selectedIds]);

  const moveSelection = async (folderId: string | null, ids = [...selectedIds]) => {
    if (selectionBusy) return;
    setSelectionBusy(true);
    setSelectionError(false);
    setContextMenu(null);
    const moved = new Set<string>();
    try {
      for (const id of ids) {
        try {
          await onMoveNote(id, folderId);
          moved.add(id);
        } catch (error) {
          logError('[CyberNotes] Could not move selected note:', id, error);
          setSelectedIds(previous => new Set([...previous, id]));
          setSelectionError(true);
        }
      }
      setSelectedIds(previous => new Set([...previous].filter(id => !moved.has(id))));
    } finally {
      setSelectionBusy(false);
    }
  };

  // Expone "eliminar nota" para el hotkey global Alt+Supr de MainApp y los
  // accesos del editor: mismo flujo con confirmación que el botón y el menú.
  // Sin id elimina la seleccionada; con id, esa nota.
  useEffect(() => {
    if (!onRegisterDeleteSelected) return;
    return onRegisterDeleteSelected((id?: string) => {
      if (!id && selectedIds.size) {
        requestDeleteSelection();
        return;
      }
      const targetId = id ?? selectedNoteId;
      if (!targetId) return;
      const current = sortedNotes.find(n => n.id === targetId);
      if (current) requestDeleteNote(current);
    });
  }, [onRegisterDeleteSelected, selectedNoteId, selectedIds, sortedNotes, requestDeleteNote, requestDeleteSelection]);

  const handleListKeyDown = (e: React.KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
      return;
    }
    // Con la confirmación de borrado abierta, las teclas del modal no deben
    // actuar sobre la lista (Esc cerraba el diálogo y además deseleccionaba).
    if (notesToDelete || showEmptyTrashConfirm) return;

    const openSelectedNoteContextMenu = () => {
      const currentNote = sortedNotes.find(n => n.id === selectedNoteId);
      if (!currentNote) return;
      if (!selectedIds.has(currentNote.id)) clearSelection();
      const row = listRef.current?.querySelector<HTMLElement>(`[data-note-id="${currentNote.id}"]`);
      const rect = row?.getBoundingClientRect();
      setContextMenu({
        x: rect ? rect.left + 8 : 12,
        y: rect ? rect.bottom + 4 : 12,
        note: currentNote,
      });
      setTimeout(() => contextMenuRef.current?.querySelector<HTMLButtonElement>('button')?.focus(), 0);
    };

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      e.stopPropagation();
      setSelectedIds(new Set(navigableNotes.map(note => note.id)));
      return;
    }
    if (e.key === 'Escape' && selectedIds.size) {
      e.preventDefault();
      e.stopPropagation();
      clearSelection();
      onDeselectNote?.();
      return;
    }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) clearSelection();

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (navigableNotes.length === 0) return;
      const currentIndex = navigableNotes.findIndex(n => n.id === selectedNoteId);
      const nextIndex = currentIndex < 0 ? 0 : Math.min(currentIndex + 1, navigableNotes.length - 1);
      const targetNote = navigableNotes[nextIndex];
      if (targetNote && targetNote.id !== selectedNoteId) {
        onSelectNote(targetNote.id);
        scrollNoteIntoView(targetNote.id, nextIndex);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (navigableNotes.length === 0) return;
      const currentIndex = navigableNotes.findIndex(n => n.id === selectedNoteId);
      const prevIndex = currentIndex < 0 ? 0 : Math.max(currentIndex - 1, 0);
      const targetNote = navigableNotes[prevIndex];
      if (targetNote && targetNote.id !== selectedNoteId) {
        onSelectNote(targetNote.id);
        scrollNoteIntoView(targetNote.id, prevIndex);
      }
    } else if (e.key === 'Home') {
      e.preventDefault();
      if (navigableNotes.length === 0) return;
      const targetNote = navigableNotes[0];
      if (targetNote) {
        onSelectNote(targetNote.id);
        scrollNoteIntoView(targetNote.id, 0);
      }
    } else if (e.key === 'End') {
      e.preventDefault();
      if (navigableNotes.length === 0) return;
      const targetNote = navigableNotes[navigableNotes.length - 1];
      if (targetNote) {
        onSelectNote(targetNote.id);
        scrollNoteIntoView(targetNote.id, navigableNotes.length - 1);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const editorEl = document.querySelector('.ProseMirror') as HTMLElement | null;
      if (editorEl) {
        editorEl.focus();
      }
    } else if (e.key === 'ContextMenu') {
      e.preventDefault();
      e.stopPropagation();
      openSelectedNoteContextMenu();
    } else if (e.shiftKey && e.key === 'F10') {
      e.preventDefault();
      e.stopPropagation();
      openSelectedNoteContextMenu();
    } else if (e.key === 'Delete') {
      if (selectedIds.size) {
        e.preventDefault();
        e.stopPropagation();
        requestDeleteSelection();
        return;
      }
      if (selectedNoteId) {
        const currentNote = sortedNotes.find(n => n.id === selectedNoteId);
        if (currentNote) {
          e.preventDefault();
          requestDeleteNote(currentNote);
        }
      }
    } else if (e.key === 'Escape') {
      // Esc limpia la búsqueda y devuelve la lista a su vista normal.
      if (searchQuery) {
        e.preventDefault();
        onSearch?.('');
      } else if (selectedNoteId) {
        e.preventDefault();
        onDeselectNote?.();
      }
    }
  };

  const handleContextMenu = useCallback((e: React.MouseEvent, note: Note) => {
    e.preventDefault();
    if (!selectedIds.has(note.id)) clearSelection();
    // Posición inicial aproximada; el useLayoutEffect de abajo la ajusta con
    // el tamaño real medido (el menú varía: papelera, sección "Mover a…", etc.).
    setContextMenu({ x: e.clientX, y: e.clientY, note });
  }, [selectedIds, clearSelection]);

  const contextTargets = contextMenu
    ? (selectedIds.has(contextMenu.note.id) ? sortedNotes.filter(note => selectedIds.has(note.id)) : [contextMenu.note])
    : [];

  // Reposiciona el menú contextual para que no se desborde de la ventana,
  // sobre todo por abajo cuando la nota está cerca del borde inferior.
  useLayoutEffect(() => {
    if (!contextMenu) return;
    const el = contextMenuRef.current;
    if (!el) return;
    const margin = 8;
    const rect = el.getBoundingClientRect();
    let nextX = contextMenu.x;
    let nextY = contextMenu.y;
    if (nextX + rect.width + margin > window.innerWidth) {
      nextX = Math.max(margin, window.innerWidth - rect.width - margin);
    }
    if (nextY + rect.height + margin > window.innerHeight) {
      nextY = Math.max(margin, window.innerHeight - rect.height - margin);
    }
    if (nextX !== contextMenu.x || nextY !== contextMenu.y) {
      setContextMenu(cm => (cm ? { ...cm, x: nextX, y: nextY } : cm));
    }
  }, [contextMenu]);

  const getHeaderTitle = () => {
    if (searchQuery) {
      return fill(TRANSLATIONS[language].noteList.resultsLength, { length: initialNotes.length });
    }
    if (selectedFolder) {
      return selectedFolder.name;
    }
    return t.sidebar.allNotes;
  };

  return (
    <div className={`glass-effect notelist-glass${isHovering ? ' is-hovered' : ''}`} data-leave-guard="nav" style={{
      width: singleColumn ? '100%' : 'var(--notelist-width)',
      background: 'var(--bg-notelist)',
      borderRight: '1px solid var(--border)',
      display: 'flex',
      flexDirection: 'column',
      flexShrink: 0,
      overflow: 'hidden',
      position: 'relative',
    }}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
    >
      {/* Header */}
      <div style={{
        padding: '20px 18px 12px',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        flexShrink: 0,
      }}>
        {singleColumn && (
          <>
            <div className="search-field search-field--input sidebar-search">
              <Search size={14} className="search-icon" aria-hidden="true" />
              <Tooltip
                placement="bottom"
                label={searchFocused || searchQuery
                  ? TRANSLATIONS[language].noteList.searchNotesEscToClear
                  : TRANSLATIONS[language].sidebar.searchNotesCtrlF}
              >
              <input
                id="cybernotes-search-input"
                type="text"
                value={searchQuery}
                onChange={e => onSearch?.(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                onKeyDown={e => {
                  if (e.key === 'Escape' && searchQuery) {
                    e.preventDefault();
                    onSearch?.('');
                  }
                }}
                placeholder={`${t.general.search} (Ctrl+F)`}
                aria-label={t.general.search}
                onContextMenu={inputMenu.onContextMenu}
                style={{ fontSize: 'calc(12px * var(--ui-scale))' }}
              />
              </Tooltip>
              {searchQuery && (
                <Tooltip placement="right" label={TRANSLATIONS[language].noteList.clearSearch}>
                <button
                  className="btn-icon"
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => onSearch?.('')}
                  aria-label={TRANSLATIONS[language].noteList.clearSearch}
                  style={{ padding: 2, flexShrink: 0 }}
                >
                  <X size={12} />
                </button>
                </Tooltip>
              )}
              <span className="search-underline" aria-hidden="true" />
            </div>
            <select
              value={selectedFolder?.id ?? 'all'}
              onChange={e => onSelectFolder?.(e.target.value === 'all' ? null : e.target.value)}
              className="input"
              aria-label={TRANSLATIONS[language].noteList.newFolderShort}
              style={{ background: 'var(--bg-app)', cursor: 'pointer', fontSize: 12 }}
            >
              <option value="all">{t.sidebar.allNotes}</option>
              <option value="favorites">{t.sidebar.favorites}</option>
              <option value="sticky">{t.sidebar.stickyNotes}</option>
              <option value="floating">{t.sidebar.floatingNotes}</option>
              <option value="trash">{t.sidebar.trash}</option>
              {folders.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </>
        )}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, minWidth: 0 }}>
          <h2 style={{
            fontSize: 'calc(14px * var(--ui-scale))',
            fontWeight: 600,
            color: 'var(--text-primary)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            maxWidth: 'none',
            flex: '1 1 auto',
            minWidth: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}>
            {selectedFolder ? (
              <FolderIcon name={selectedFolder.icon} color={selectedFolder.color} size={16} />
            ) : (
              <FolderIcon name="file-text" color={FILTER_COLORS.all} size={16} />
            )}
            {getHeaderTitle()}
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            {isTrashFolder && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Tooltip placement="bottom" label={t.noteList.restoreAll}>
                  <button
                    className="btn-icon"
                    type="button"
                    onClick={onRestoreAllTrash}
                    disabled={trashCount === 0}
                    aria-label={t.noteList.restoreAll}
                    style={{ padding: 6, color: 'var(--accent-light)' }}
                  >
                    <RotateCcw size={14} />
                  </button>
                </Tooltip>
                <Tooltip placement="bottom" label={t.noteList.emptyTrash}>
                  <button
                    className="btn-icon"
                    type="button"
                    onClick={() => setShowEmptyTrashConfirm(true)}
                    disabled={trashCount === 0}
                    aria-label={t.noteList.emptyTrash}
                    style={{ padding: 6, color: 'var(--danger)' }}
                  >
                    <Trash2 size={14} />
                  </button>
                </Tooltip>
              </div>
            )}
            <span style={{ fontSize: 'calc(12px * var(--ui-scale))', color: 'var(--text-secondary)', fontWeight: 500, whiteSpace: 'nowrap' }}>
              {sortedNotes.length} {sortedNotes.length === 1 ? (TRANSLATIONS[language].noteList.note) : (TRANSLATIONS[language].noteList.notes)}
            </span>
          </div>
        </div>

        {isTrashFolder && (
          <div style={{ fontSize: 'calc(10.5px * var(--ui-scale))', color: 'var(--text-muted)', lineHeight: 1.35 }}>
            {t.noteList.trashRetention}
          </div>
        )}

        {/* Fila de acciones: solo Nueva lleva etiqueta; Orden y Vista son
            solo icono + chevron (el tooltip indica el estado actual) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {!isTrashFolder && (
            <NewNoteSplitButton
              language={language}
              createNoteLabel={createNoteLabel}
              createNoteAriaLabel={createNoteTooltip}
              showNoteOption={true}
              showFloatingOption={true}
              showFavoriteOption={true}
              showFolderOption={true}
              onCreateNote={onCreateNote}
              onRequestCreateFolder={onRequestCreateFolder}
            />
          )}
          <DualActionButton
            language={language}
            mainContent={<ArrowUpDown size={13} />}
            mainLabel={fill(TRANSLATIONS[language].noteList.sortBySortLabel, { sortLabel: sortLabel })}
            mainTooltip={fill(TRANSLATIONS[language].noteList.sortSortLabelClickToChange, { sortLabel: sortLabel })}
            onMain={cycleSort}
            chevronTooltip={TRANSLATIONS[language].noteList.chooseSortOrder}
            menuAlign="left"
            mainStyle={{ padding: '5px 9px' }}
              renderMenu={(close) => (
                <>
                  {([
                    { id: 'updated', label: TRANSLATIONS[language].noteList.modification },
                    { id: 'created', label: TRANSLATIONS[language].noteList.creation },
                    { id: 'alpha', label: TRANSLATIONS[language].noteList.alphabeticalAZ },
                    { id: 'alpha-desc', label: TRANSLATIONS[language].noteList.alphabeticalZA },
                  ] as const).map(opt => {
                    const active = sortBy === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="menuitem"
                        className="new-note-split-item"
                        onClick={() => { setSortBy(opt.id); close(); }}
                        style={active ? { color: 'var(--accent-light)', background: 'var(--accent-dim)' } : undefined}
                      >
                        <span style={{ flex: 1 }}>{opt.label}</span>
                        {active && <Check size={13} style={{ flexShrink: 0 }} />}
                      </button>
                    );
                  })}
                  <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
                  <button
                    type="button"
                    role="menuitem"
                    className="new-note-split-item"
                    onClick={() => {
                      handleToggleGroupByDate();
                      close();
                    }}
                    style={{ justifyContent: 'space-between' }}
                  >
                    <span>{TRANSLATIONS[language].noteList.groupByDate}</span>
                    <span style={{
                      width: 14,
                      height: 14,
                      borderRadius: 3,
                      border: `1.5px solid ${groupByDate ? 'var(--accent)' : 'var(--border)'}`,
                      background: groupByDate ? 'var(--accent)' : 'transparent',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}>
                      {groupByDate && <Check size={10} style={{ color: 'var(--bg-app)', strokeWidth: 3 }} />}
                    </span>
                  </button>
                </>
              )}
            />

            <DualActionButton
              language={language}
              mainContent={viewMode === 'normal'
                ? <LayoutList size={14} />
                : viewMode === 'compact'
                  ? <StretchHorizontal size={14} />
                  : viewMode === 'dense'
                    ? <Rows3 size={14} />
                    : <LayoutGrid size={14} />}
              mainLabel={TRANSLATIONS[language].noteList.switchView}
              mainTooltip={TRANSLATIONS[language].noteList.switchViewAltVClickToCycle}
              onMain={() => handleToggleViewMode()}
              chevronTooltip={TRANSLATIONS[language].noteList.chooseView}
              menuAlign="left"
              menuMinWidth={190}
              mainStyle={{ padding: '5px 9px' }}
              renderMenu={(close) => (
                <>
                  {([
                    { id: 'normal', icon: <LayoutList size={14} /> },
                    { id: 'compact', icon: <StretchHorizontal size={14} /> },
                    { id: 'dense', icon: <Rows3 size={14} /> },
                    { id: 'grid', icon: <LayoutGrid size={14} /> },
                  ] as const).map((item) => {
                    const active = viewMode === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        className="new-note-split-item"
                        onClick={() => { applyViewMode(item.id); close(); }}
                        style={active ? { color: 'var(--accent-light)', background: 'var(--accent-dim)' } : undefined}
                      >
                        {item.icon}
                        <span style={{ flex: 1 }}>{(TRANSLATIONS[language].noteList.viewModes as Record<string, string>)[item.id]}</span>
                        {active && <Check size={13} style={{ flexShrink: 0 }} />}
                      </button>
                    );
                  })}
                </>
              )}
            />
        </div>
      </div>

      <div className="divider" />

      <div style={{ position: 'relative', flex: 1, overflow: 'hidden' }}>
        <div
          ref={listRef}
          data-notelist-container="true"
          role="listbox"
          aria-label={TRANSLATIONS[language].noteList.noteList}
          aria-multiselectable="true"
          aria-keyshortcuts="Shift+F10"
          tabIndex={0}
          onPointerDown={event => { setContextMenu(null); marquee.onPointerDown(event); }}
          onClickCapture={marquee.onClickCapture}
          onKeyDown={handleListKeyDown}
          style={{ height: '100%', overflowY: 'auto' }}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={selectedFolder?.id || 'all'}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
              style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}
            >
              {sortedNotes.length === 0 ? (
                <div style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center',
                  justifyContent: 'center', flex: 1, minHeight: 200, gap: 12, color: 'var(--text-muted)',
                }}>
                  {searchQuery
                    ? <><Search size={32} strokeWidth={1.5} style={{ opacity: 0.4 }} /><span style={{ fontSize: 13 }}>{TRANSLATIONS[language].noteList.noResultsFound}</span></>
                    : <><FileText size={34} strokeWidth={1.4} style={{ opacity: 0.32, color: 'var(--text-muted)' }} /><span style={{ fontSize: 13 }}>{t.noteList.noNotes}</span></>
                  }
                </div>
              ) : viewMode === 'grid' ? (
                useGroupLayout ? (
                  <div style={{ display: 'flex', flexDirection: 'column', paddingBottom: 8 }}>
                    {noteGroups.map(group => (
                      <div key={group.key} className="note-group">
                        {renderNoteGroupHeader(group)}
                        {!collapsedGroups.has(group.key) && renderNoteGrid(group.notes, !!group.isFloatingGroup)}
                      </div>
                    ))}
                    {!isGroupingActive && regularNotes.length > 0 && renderNoteGrid(regularNotes, false)}
                  </div>
                ) : (
                  renderNoteGrid(navigableNotes, false)
                )
              ) : useGroupLayout ? (
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {noteGroups.map(group => {
                    const isCollapsed = collapsedGroups.has(group.key);
                    return (
                      <div key={group.key} className="note-group">
                        {renderNoteGroupHeader(group)}
                        {!isCollapsed && (
                          <div className="note-group-items">
                            {group.notes.map(note => {
                              const folder = note.folder_id ? (folderMap.get(note.folder_id) ?? null) : null;
                              return (
                                <div
                                  key={note.id}
                                  data-note-id={note.id}
                                  style={{
                                    height: rowHeight,
                                    boxSizing: 'border-box',
                                    padding: rowPadding,
                                  }}
                                >
                                  <NoteItem
                                    language={language}
                                    note={note}
                                    folder={folder}
                                    viewMode={viewMode}
                                    isSelected={isNoteSelected(note.id)}
                                    isDragging={draggedIds.has(note.id)}
                                    onDragStart={event => startNoteDrag(event, note)}
                                    onDragEnd={endNoteDrag}
                                    isContextActive={contextMenu?.note.id === note.id}
                                    isStickyOpen={openStickyIds.includes(note.id)}
                                    isTrash={isTrashFolder}
                                    onClick={event => handleNoteClick(event, note)}
                                    onDelete={() => requestDeleteNote(note)}
                                    onContextMenu={(e) => handleContextMenu(e, note)}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {!isGroupingActive && regularNotes.length > 0 && (
                    <div style={{ height: totalHeight, position: 'relative' }}>
                      <div style={{ transform: `translateY(${offsetY}px)` }}>
                        {visibleNotes.map(note => {
                          const folder = note.folder_id ? (folderMap.get(note.folder_id) ?? null) : null;
                          return (
                            <div
                              key={note.id}
                              data-note-id={note.id}
                              style={{
                                height: rowHeight,
                                boxSizing: 'border-box',
                                padding: rowPadding,
                              }}
                            >
                              <NoteItem
                                language={language}
                                note={note}
                                folder={folder}
                                viewMode={viewMode}
                                isSelected={isNoteSelected(note.id)}
                                isDragging={draggedIds.has(note.id)}
                                onDragStart={event => startNoteDrag(event, note)}
                                onDragEnd={endNoteDrag}
                                isContextActive={contextMenu?.note.id === note.id}
                                isStickyOpen={openStickyIds.includes(note.id)}
                                isTrash={isTrashFolder}
                                onClick={event => handleNoteClick(event, note)}
                                onDelete={() => requestDeleteNote(note)}
                                onContextMenu={(e) => handleContextMenu(e, note)}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ height: totalHeight, position: 'relative' }}>
                  <div style={{ transform: `translateY(${offsetY}px)` }}>
                    {visibleNotes.map(note => {
                      const folder = note.folder_id ? (folderMap.get(note.folder_id) ?? null) : null;
                      return (
                        <div
                          key={note.id}
                          data-note-id={note.id}
                          style={{
                            height: rowHeight,
                            boxSizing: 'border-box',
                            padding: rowPadding,
                          }}
                        >
                          <NoteItem
                            language={language}
                            note={note}
                            folder={folder}
                            viewMode={viewMode}
                            isSelected={isNoteSelected(note.id)}
                            isDragging={draggedIds.has(note.id)}
                            onDragStart={event => startNoteDrag(event, note)}
                            onDragEnd={endNoteDrag}
                            isContextActive={contextMenu?.note.id === note.id}
                            isStickyOpen={openStickyIds.includes(note.id)}
                            isTrash={isTrashFolder}
                            onClick={event => handleNoteClick(event, note)}
                            onDelete={() => requestDeleteNote(note)}
                            onContextMenu={(e) => handleContextMenu(e, note)}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
          </motion.div>
        </AnimatePresence>
        </div>

        <div ref={marquee.boxRef} className="note-list-marquee" aria-hidden="true" />
        {hiddenCount > 0 && <div className="note-list-bottom-fade" aria-hidden="true" />}

        {/* X Más pill (solo filas: en tarjetas no hay virtualización) */}
        {viewMode !== 'grid' && !selectedIds.size && (
        <div style={{
          position: 'absolute',
          bottom: 12,
          left: '50%',
          transform: 'translateX(-50%)',
          opacity: hiddenCount > 0 ? 1 : 0,
          visibility: hiddenCount > 0 ? 'visible' : 'hidden',
          transition: 'opacity 0.25s, visibility 0.25s',
          zIndex: 10,
          pointerEvents: hiddenCount > 0 ? 'auto' : 'none',
        }}>
          <button
            onClick={() => {
              const el = listRef.current;
              if (el) el.scrollBy({ top: el.clientHeight * 0.7, behavior: 'smooth' });
            }}
            className="cyber-shine-pill"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 16px',
              borderRadius: 8,
              border: '1px solid rgba(255, 255, 255, 0.16)',
              background: 'var(--bg-surface)',
              color: isHovering ? 'var(--accent-light)' : 'var(--text-secondary)',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 12,
              whiteSpace: 'nowrap',
              transition: 'color 0.2s, background 0.2s',
            }}
            onMouseDown={(e) => e.preventDefault()}
          >
             +{hiddenCount} {TRANSLATIONS[language].noteList.more}
            </button>
        </div>
        )}
        {selectedIds.size > 0 && (
          <div className="note-selection-actions" aria-label={TRANSLATIONS[language].noteList.selectionActions}>
            {selectionError && <span role="alert" className="note-selection-error">{TRANSLATIONS[language].noteList.someNotesCouldNotBeUpdatedYouCan}</span>}
            <div className="note-selection-actions-row">
              <span className="note-selection-count" role="status">
                {selectedIds.size} {selectedIds.size === 1
                  ? TRANSLATIONS[language].noteList.selectedOne
                  : TRANSLATIONS[language].noteList.selectedMany}
              </span>
              {!isTrashFolder && (
                <select
                  className="input note-selection-move"
                  aria-label={TRANSLATIONS[language].noteList.moveSelectedNotesTo}
                  value=""
                  disabled={selectionBusy}
                  onChange={event => { void moveSelection(event.target.value === '__unfiled__' ? null : event.target.value); }}
                >
                  <option value="" disabled>{TRANSLATIONS[language].noteList.moveTo}</option>
                  <option value="__unfiled__">{t.sidebar.floatingNotes}</option>
                  {folders.map(folder => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
                </select>
              )}
              <Tooltip label={TRANSLATIONS[language].noteList.deleteSelection} placement="top">
                <button type="button" className="btn-icon" disabled={selectionBusy} aria-label={TRANSLATIONS[language].noteList.deleteSelectedNotes} onClick={() => requestDeleteSelection()}><Trash2 size={14} /></button>
              </Tooltip>
              <Tooltip label={TRANSLATIONS[language].noteList.clearSelectionEsc} placement="top">
                <button type="button" className="btn-icon" disabled={selectionBusy} aria-label={TRANSLATIONS[language].noteList.clearSelection} onClick={() => { clearSelection(); onDeselectNote?.(); listRef.current?.focus({ preventScroll: true }); }}><X size={14} /></button>
              </Tooltip>
            </div>
          </div>
        )}
      </div>

      {/* Menú Contextual */}
      {contextMenu && createPortal(
        <div
          ref={contextMenuRef}
          className="glass-effect"
          style={{
            position: 'fixed',
            left: contextMenu.x,
            top: contextMenu.y,
            background: 'var(--bg-modal)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-sm)',
            padding: 4,
            zIndex: zVar('popover'),
            boxShadow: 'var(--shadow-elevated, 0 8px 24px rgba(0,0,0,0.5))',
            minWidth: 140,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
          onClick={e => e.stopPropagation()}
        >
          {contextTargets.length === 1 ? <>
          <button
            onClick={() => { onSelectNote(contextMenu.note.id); setContextMenu(null); }}
            style={{ textAlign: 'left', padding: '6px 10px', fontSize: 12, background: 'transparent', color: 'var(--text-primary)', border: 'none', borderRadius: 4, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
          >
            <FileText size={13} style={{ flexShrink: 0 }} />
            <span>{TRANSLATIONS[language].noteList.openNote}</span>
          </button>
          {isTrashFolder && (
            <button
              onClick={() => { onRestoreNote(contextMenu.note.id); setContextMenu(null); }}
              style={{ textAlign: 'left', padding: '6px 10px', fontSize: 12, background: 'transparent', color: 'var(--accent-light)', border: 'none', borderRadius: 4, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
            >
              <RotateCcw size={13} style={{ flexShrink: 0 }} />
              <span>{t.noteList.restore}</span>
            </button>
          )}
          <button
            disabled={isTrashFolder}
            onClick={() => {
              if (openStickyIds.includes(contextMenu.note.id)) {
                window.cyberNotesAPI.revealStickyNote(contextMenu.note.id);
              } else {
                window.cyberNotesAPI.openStickyNote(contextMenu.note.id);
              }
              setContextMenu(null);
            }}
            style={{ textAlign: 'left', padding: '6px 10px', fontSize: 12, background: 'transparent', color: 'var(--text-primary)', border: 'none', borderRadius: 4, cursor: isTrashFolder ? 'default' : 'pointer', display: 'flex', alignItems: 'center', gap: 8, opacity: isTrashFolder ? 0.4 : 1 }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
          >
            {openStickyIds.includes(contextMenu.note.id)
              ? <Eye size={13} style={{ flexShrink: 0 }} />
              : <ExternalLink size={13} style={{ flexShrink: 0 }} />}
            <span>
              {openStickyIds.includes(contextMenu.note.id)
                ? t.noteList.showFloatingNote
                : t.noteList.openSticky}
            </span>
          </button>
          <button
            disabled={isTrashFolder}
            onClick={() => { setRenameTarget(contextMenu.note); setRenameInput(contextMenu.note.title); setContextMenu(null); }}
            style={{ textAlign: 'left', padding: '6px 10px', fontSize: 12, background: 'transparent', color: 'var(--text-primary)', border: 'none', borderRadius: 4, cursor: isTrashFolder ? 'default' : 'pointer', display: 'flex', alignItems: 'center', gap: 8, opacity: isTrashFolder ? 0.4 : 1 }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
          >
            <Pencil size={13} style={{ flexShrink: 0 }} />
            <span>{TRANSLATIONS[language].noteList.rename}</span>
          </button>
          <button
            disabled={isTrashFolder}
            onClick={() => { onTogglePin(contextMenu.note); setContextMenu(null); }}
            style={{ textAlign: 'left', padding: '6px 10px', fontSize: 12, background: 'transparent', color: 'var(--text-primary)', border: 'none', borderRadius: 4, cursor: isTrashFolder ? 'default' : 'pointer', display: 'flex', alignItems: 'center', gap: 8, opacity: isTrashFolder ? 0.4 : 1 }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
          >
            <Star size={13} fill={contextMenu.note.pinned ? 'currentColor' : 'none'} stroke="currentColor" color={contextMenu.note.pinned ? 'var(--accent-light)' : 'var(--text-muted)'} style={{ flexShrink: 0 }} />
            <span>{contextMenu.note.pinned ? (TRANSLATIONS[language].noteList.removeFromFavorites) : (TRANSLATIONS[language].noteList.addToFavorites)}</span>
          </button>
          <button
            disabled={isTrashFolder}
            onClick={() => { onDuplicateNote(contextMenu.note.id); setContextMenu(null); }}
            style={{ textAlign: 'left', padding: '6px 10px', fontSize: 12, background: 'transparent', color: 'var(--text-primary)', border: 'none', borderRadius: 4, cursor: isTrashFolder ? 'default' : 'pointer', display: 'flex', alignItems: 'center', gap: 8, opacity: isTrashFolder ? 0.4 : 1 }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
          >
            <Copy size={13} style={{ flexShrink: 0 }} />
            <span>{TRANSLATIONS[language].editor.duplicateNote}</span>
          </button>
          </> : <div className="note-selection-menu-heading">{contextTargets.length} {TRANSLATIONS[language].noteList.selectedNotes}</div>}

          {!isTrashFolder && (folders.length > 0 || contextTargets.length > 1) && (
            <>
              <div style={{ height: 1, background: 'var(--border)', margin: '2px 0' }} />
              <div style={{ padding: '4px 10px', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                <FolderInput size={11} />
                <span>{TRANSLATIONS[language].noteList.moveTo2}</span>
              </div>
              <div style={{ maxHeight: 150, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
                <button
                  onClick={() => { void moveSelection(null, contextTargets.map(note => note.id)); }}
                  style={{ textAlign: 'left', padding: '6px 10px', fontSize: 12, background: 'transparent', color: 'var(--text-primary)', border: 'none', borderRadius: 4, cursor: 'pointer' }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
                >
                   📄 {t.sidebar.allNotes}
                </button>
                {folders.map(f => (
                  <button
                    key={f.id}
                    onClick={() => { void moveSelection(f.id, contextTargets.map(note => note.id)); }}
                    style={{ textAlign: 'left', padding: '6px 10px', fontSize: 12, background: 'transparent', color: 'var(--text-primary)', border: 'none', borderRadius: 4, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
                  >
                    <FolderIcon name={f.icon} color={f.color} size={13} />
                    <span className="truncate">{f.name}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          <div style={{ height: 1, background: 'var(--border)', margin: '2px 0' }} />
          <button
            onClick={() => {
              if (contextTargets.length > 1) requestDeleteSelection(contextTargets);
              else requestDeleteNote(contextMenu.note);
              setContextMenu(null);
            }}
            style={{ textAlign: 'left', padding: '6px 10px', fontSize: 12, color: 'var(--text-primary)', background: 'transparent', border: 'none', borderRadius: 4, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
          >
            <Trash2 size={13} color="var(--danger)" style={{ color: 'var(--danger)', flexShrink: 0 }} />
            <span>{contextTargets.length > 1 ? (fill(TRANSLATIONS[language].noteList.deleteLengthNotes, { length: contextTargets.length })) : (isTrashFolder ? t.noteList.permanentDelete : t.general.delete)}</span>
          </button>
        </div>,
        document.body
      )}

      {/* Modal Renombrar */}
      {renameTarget && createPortal(
        <div className="app-overlay is-editor-glass" data-leave-guard="modal"
          style={{ zIndex: zVar('editor-modal') }} onClick={closeRename}>
          <div style={{
            background: 'var(--bg-modal)', padding: 24, borderRadius: 'var(--radius-lg)',
            width: 400, display: 'flex', flexDirection: 'column', gap: 16, border: '1px solid var(--border)',
            boxShadow: 'var(--shadow-elevated, 0 16px 40px rgba(0,0,0,0.4))',
          }} onClick={e => e.stopPropagation()}>
            <h3 style={{ margin: 0, fontSize: 16, color: 'var(--text-primary)', fontWeight: 600 }}>{TRANSLATIONS[language].noteList.renameNote}</h3>
            <input
              autoFocus
              type="text"
              value={renameInput}
              maxLength={NOTE_TITLE_MAX_LENGTH}
              onChange={e => setRenameInput(e.target.value)}
              className="input"
              placeholder={TRANSLATIONS[language].noteList.noteName}
              onContextMenu={inputMenu.onContextMenu}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  onRenameNote(renameTarget.id, renameInput);
                  closeRename();
                }
                if (e.key === 'Escape') closeRename();
              }}
            />
            <div className="modal-actions">
              <button type="button" className="modal-action-btn is-cancel" onClick={closeRename}>
                {t.general.cancel}
                <KeyHint>Esc</KeyHint>
              </button>
              <button type="button" className="modal-action-btn is-save" onClick={() => {
                onRenameNote(renameTarget.id, renameInput);
                closeRename();
              }}>
                {t.general.save}
                <EnterGlyph />
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal Confirmar Eliminar Nota */}
      {noteToDelete && createPortal(
        <div className="app-overlay" data-leave-guard="modal"
          style={{ zIndex: zVar('confirm-modal') }} onClick={() => { if (!deleteBusy) setNoteToDelete(null); }}>
          <div style={{
            background: 'var(--bg-modal)', padding: '24px 32px', borderRadius: 'var(--radius-lg)',
            width: 380, display: 'flex', flexDirection: 'column', gap: 20, border: '1px solid var(--border)',
            boxShadow: 'var(--shadow-elevated, 0 24px 48px rgba(0,0,0,0.6), 0 0 24px var(--accent-glow))',
          }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{
                background: isTrashFolder ? 'rgba(var(--danger-rgb, 239, 68, 68), 0.15)' : 'var(--accent-dim)',
                color: isTrashFolder ? 'var(--danger)' : 'var(--accent-light)',
                width: 42,
                height: 42,
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                border: isTrashFolder ? '1px solid rgba(var(--danger-rgb, 239, 68, 68), 0.3)' : '1px solid var(--accent)',
                boxShadow: isTrashFolder ? '0 0 12px rgba(var(--danger-rgb, 239, 68, 68), 0.2)' : '0 0 12px var(--accent-glow)',
              }}>
                <Trash2 size={20} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <h3 style={{ margin: 0, fontSize: 16, color: 'var(--text-primary)', fontWeight: 700 }}>
                  {notesToDelete!.length > 1
                    ? (isTrashFolder
                      ? (fill(TRANSLATIONS[language].noteList.permanentlyDeleteLengthNotes, { length: notesToDelete!.length }))
                      : (fill(TRANSLATIONS[language].noteList.moveLengthNotesToTheTrash, { length: notesToDelete!.length })))
                    : (isTrashFolder ? t.noteList.permanentDeleteConfirm : (TRANSLATIONS[language].noteList.moveThisNoteToTheTrash))}
                </h3>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                  {notesToDelete!.length > 1
                    ? (isTrashFolder
                      ? (TRANSLATIONS[language].noteList.thisCannotBeUndone)
                      : (TRANSLATIONS[language].noteList.youCanRestoreThemFromTheTrash))
                    : (isTrashFolder ? t.noteList.permanentDeleteDesc : t.noteList.deleteToTrashDesc)}
                </span>
              </div>
            </div>

            <div style={{
              fontSize: 'calc(13px * var(--ui-scale))',
              color: 'var(--text-muted)',
              background: 'var(--bg-surface)',
              padding: '12px 16px',
              borderRadius: 'var(--radius-sm)',
              borderLeft: isTrashFolder ? '3px solid var(--danger)' : '3px solid var(--accent)',
              fontWeight: 500,
              fontStyle: 'italic',
            }} className="truncate">
              {notesToDelete!.length > 1
                ? notesToDelete!.map(note => note.title || t.noteList.unnamedNote).join(', ')
                : `"${noteToDelete.title || t.noteList.unnamedNote}"`}
            </div>

            {deleteError && <p role="alert" className="note-selection-error">{TRANSLATIONS[language].noteList.deletionCouldNotBeCompletedYouCanRetry}</p>}
            {!isTrashFolder && notesToDelete!.length === 1 && (
              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                cursor: 'pointer',
                userSelect: 'none',
                fontSize: 'calc(12px * var(--ui-scale))',
                color: 'var(--text-muted)',
              }}>
                <input
                  type="checkbox"
                  checked={dontAskMoveToTrash}
                  onChange={e => setDontAskMoveToTrash(e.target.checked)}
                  style={{ accentColor: 'var(--accent)', width: 15, height: 15, cursor: 'pointer' }}
                />
                {TRANSLATIONS[language].main.doNotShowThisWarningAgain}
              </label>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="modal-action-btn is-cancel"
                disabled={deleteBusy}
                onClick={() => setNoteToDelete(null)}
              >
                {t.general.cancel}
                <KeyHint>Esc</KeyHint>
              </button>
              <button
                type="button"
                className="modal-action-btn is-save"
                disabled={deleteBusy}
                style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                onClick={() => { void confirmDelete(); }}
              >
                {isTrashFolder ? t.noteList.permanentDelete : t.noteList.moveToTrash}
                <EnterGlyph />
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {showEmptyTrashConfirm && createPortal(
        <div className="app-overlay" data-leave-guard="modal"
          style={{ zIndex: zVar('confirm-modal') }} onClick={() => setShowEmptyTrashConfirm(false)}>
          <div style={{
            background: 'var(--bg-modal)', padding: '24px 32px', borderRadius: 'var(--radius-lg)',
            width: 380, display: 'flex', flexDirection: 'column', gap: 20, border: '1px solid var(--border)',
            boxShadow: 'var(--shadow-elevated, 0 24px 48px rgba(0,0,0,0.6), 0 0 24px var(--danger-dim))',
          }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{
                background: 'rgba(var(--danger-rgb, 239, 68, 68), 0.15)', color: 'var(--danger)', width: 42, height: 42,
                borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                flexShrink: 0, border: '1px solid rgba(var(--danger-rgb, 239, 68, 68), 0.3)',
              }}>
                <Trash2 size={20} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <h3 style={{ margin: 0, fontSize: 16, color: 'var(--text-primary)', fontWeight: 700 }}>{t.noteList.emptyTrashConfirm}</h3>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{t.noteList.emptyTrashDesc}</span>
              </div>
            </div>
            <div className="modal-actions">
              <button type="button" className="modal-action-btn is-cancel" onClick={() => setShowEmptyTrashConfirm(false)}>
                {t.general.cancel}
                <KeyHint>Esc</KeyHint>
              </button>
              <button type="button" className="modal-action-btn is-danger" onClick={() => { void onEmptyTrash(); setShowEmptyTrashConfirm(false); }}>
                {t.noteList.emptyTrash}
                <EnterGlyph />
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {inputMenu.menu}
    </div>
  );
}

/** Hint del hotkey solo donde aplica: Alt+Supr actúa sobre la seleccionada. */
function deleteNoteTooltip(base: string, language: Language, isSelected: boolean): string {
  if (!isSelected) return base;
  return `${base} (Alt+${TRANSLATIONS[language].noteList.del})`;
}

// ─── NoteItem subcomponent ─────────────────────────────────────────────────

interface NoteItemProps {
  language: Language;
  note: Note;
  folder?: Folder | null;
  viewMode: 'normal' | 'compact' | 'dense';
  isSelected: boolean;
  isDragging: boolean;
  onDragStart: (event: React.DragEvent) => void;
  onDragEnd: () => void;
  isContextActive?: boolean;
  isStickyOpen?: boolean;
  isTrash?: boolean;
  onClick: (event: React.MouseEvent) => void;
  onDelete: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
}

const NoteItem = memo(function NoteItem({ language, note, folder, viewMode, isSelected, isDragging, onDragStart, onDragEnd, isContextActive, isStickyOpen, isTrash = false, onClick, onDelete, onContextMenu }: NoteItemProps) {
  const firstImage = viewMode === 'normal' ? (note.thumb || null) : null;
  const isDense = viewMode === 'dense';
  const t = TRANSLATIONS[language];

  const prevFolderIdRef = useRef(note.folder_id);
  const [highlightSweep, setHighlightSweep] = useState(false);

  useEffect(() => {
    if (prevFolderIdRef.current !== note.folder_id) {
      prevFolderIdRef.current = note.folder_id;
      if (note.folder_id) {
        setHighlightSweep(true);
        const timer = setTimeout(() => setHighlightSweep(false), 900);
        return () => clearTimeout(timer);
      }
    }
  }, [note.folder_id]);

  // Papelera: tinte rojizo sutil para distinguirlas sin cambiar el layout.
  const trashBaseBg = 'rgba(var(--danger-rgb, 239, 68, 68), 0.05)';
  const baseBg = isSelected || isContextActive ? 'var(--bg-active)' : isTrash ? trashBaseBg : 'rgba(255,255,255,0.01)';

  return (
    <div
      data-note-id={note.id}
      role="option"
      aria-selected={isSelected}
      onClick={onClick}
      onContextMenu={onContextMenu}
      draggable={!isTrash}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      style={{
        height: '100%',
        boxSizing: 'border-box',
        padding: isDense
          ? 'calc(3px * var(--ui-scale)) calc(10px * var(--ui-scale))'
          : viewMode === 'compact'
            ? 'calc(5px * var(--ui-scale)) calc(14px * var(--ui-scale))'
            : 'calc(9px * var(--ui-scale)) calc(14px * var(--ui-scale))',
        margin: '0 calc(12px * var(--ui-scale))',
        borderRadius: 'var(--radius-md)',
        background: baseBg,
        cursor: isDragging ? 'grabbing' : 'pointer',
        position: 'relative',
        transition: 'all var(--transition)',
        border: isSelected || isContextActive ? '1px solid var(--accent)' : isTrash ? '1px solid rgba(var(--danger-rgb, 239, 68, 68), 0.22)' : '1px solid var(--border)',
        boxShadow: isSelected || isContextActive ? '0 4px 14px var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.02)' : 'inset 0 1px 0 rgba(255,255,255,0.01)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        opacity: isDragging ? 0.35 : 1,
        transform: isDragging ? 'scale(0.97)' : 'none',
      }}
      className={`note-item${isDragging ? ' is-dragging' : ''}`}
      onMouseEnter={e => {
        if (!isSelected) (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)';
      }}
      onMouseLeave={e => {
        if (!isSelected) (e.currentTarget as HTMLElement).style.background = isTrash ? trashBaseBg : 'rgba(255,255,255,0.01)';
      }}
    >
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', justifyContent: 'space-between', minHeight: 0, flex: viewMode === 'normal' ? 1 : undefined }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: isDense ? 4 : 6, marginBottom: viewMode === 'normal' ? 4 : 2, flexShrink: 0, paddingRight: isDense && folder ? 56 : 28 }}>
            {isTrash && <Trash2 size={13} color="var(--danger)" style={{ flexShrink: 0 }} />}
            {note.pinned === 1 && <Star size={13} color={FILTER_COLORS.favorites} fill={FILTER_COLORS.favorites} stroke="none" style={{ flexShrink: 0 }} />}
            {isStickyOpen && (
              <Tooltip placement="bottom" delay={450} label={t.noteList.stickyActive}>
                <AppWindow size={12} color={FILTER_COLORS.sticky} style={{ flexShrink: 0 }} />
              </Tooltip>
            )}
            <span style={{
              fontSize: `calc(${isDense ? 12 : 13}px * var(--ui-scale))`,
              fontWeight: 600,
              color: 'var(--text-primary)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              lineHeight: isDense ? 1.2 : 1.25,
              flex: 1,
              minWidth: 0,
            }}>
              {note.title || t.noteList.unnamedNote}
            </span>
          </div>

          {viewMode === 'normal' && (
            <p style={{
              fontSize: 'calc(11.5px * var(--ui-scale))',
              color: 'var(--text-secondary)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              lineHeight: 1.35,
              margin: 0,
              paddingRight: firstImage ? 0 : 28,
            }}>
              {note.preview || (TRANSLATIONS[language].noteList.noContent)}
            </p>
          )}
        </div>

        {firstImage && (
          <div style={{
            width: 48,
            height: 48,
            borderRadius: 6,
            overflow: 'hidden',
            border: '1px solid var(--border)',
            background: 'var(--bg-surface)',
            flexShrink: 0,
            marginTop: 2,
          }}>
            <img
              src={firstImage}
              alt=""
              loading="lazy"
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              onError={(e) => { (e.currentTarget as HTMLElement).style.display = 'none'; }}
            />
          </div>
        )}
      </div>

      <div style={{
        fontSize: `calc(${isDense ? 9 : 10.5}px * var(--ui-scale))`,
        color: 'var(--text-secondary)',
        opacity: 0.9,
        lineHeight: 1.2,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 'auto',
        paddingTop: isDense ? 0 : 'calc(4px * var(--ui-scale))',
        gap: 8,
        flexShrink: 0,
      }}>
        <span>{formatDate((isTrash && note.deleted_at) || note.updated_at, language)}</span>
        {folder && (isDense ? (
          <Tooltip placement="bottom" label={fill(TRANSLATIONS[language].noteList.folderName, { name: folder.name })}>
            <span
              className={`note-folder-badge${highlightSweep ? ' folder-badge-animating' : ''}`}
              style={{
                position: 'relative',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 20,
                height: 20,
                borderRadius: 6,
                border: folder.color ? `1px solid ${folder.color}66` : '1px solid var(--border)',
                background: folder.color ? `${folder.color}18` : 'var(--bg-surface)',
                color: folder.color || 'var(--text-secondary)',
                boxShadow: highlightSweep ? `0 0 10px ${folder.color || 'var(--accent)'}` : 'none',
                top: 'calc(-5px * var(--ui-scale))',
                transition: 'all 0.25s ease',
              }}
            >
              <span style={{ display: 'inline-flex', lineHeight: 0 }}>
                <FolderIcon name={folder.icon} color={folder.color} size={11} />
              </span>
            </span>
          </Tooltip>
        ) : (
          <Tooltip placement="bottom" label={fill(TRANSLATIONS[language].noteList.folderName, { name: folder.name })}>
            <span
              className={`note-folder-badge${highlightSweep ? ' folder-badge-animating' : ''}`}
              style={{
                position: 'relative',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '2px 8px',
                borderRadius: 12,
                fontSize: '9px',
                fontWeight: 700,
                textTransform: 'uppercase',
                color: 'var(--text-secondary)',
                border: folder.color ? `1px solid ${folder.color}44` : '1px solid var(--border)',
                background: folder.color ? `${folder.color}14` : 'var(--bg-surface)',
                boxShadow: highlightSweep ? `0 0 12px ${folder.color || 'var(--accent)'}` : 'none',
                textShadow: 'none',
                maxWidth: 120,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                transition: 'all 0.25s ease',
              }}
            >
              {highlightSweep && <span className="folder-badge-shine" />}
              <FolderIcon name={folder.icon} color={folder.color} size={12} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', position: 'relative', zIndex: 1 }}>
                {folder.name}
              </span>
            </span>
          </Tooltip>
        ))}
      </div>

      <Tooltip placement="left" label={isTrash
        ? deleteNoteTooltip(t.noteList.permanentDelete, language, isSelected)
        : deleteNoteTooltip(TRANSLATIONS[language].editor.deleteNote, language, isSelected)}
      >
        <button
          type="button"
          className={`delete-note-btn${isDense ? ' is-dense' : viewMode === 'compact' ? ' is-compact' : ''}`}
          onClick={e => {
            e.stopPropagation();
            onDelete();
          }}
          aria-label={isTrash ? t.noteList.permanentDelete : (TRANSLATIONS[language].editor.deleteNote)}
          style={{
            top: isDense ? '50%' : viewMode === 'compact' ? 4 : 8,
            // Keep dense rows' delete button to the left of the folder badge.
            right: isDense && folder ? 36 : 8,
            transform: isDense ? 'translateY(-50%)' : undefined,
          }}
        >
          <Trash2 size={isDense ? 11 : viewMode === 'compact' ? 12 : 13} />
        </button>
      </Tooltip>

    </div>
  );
});

// ─── NoteCard subcomponent (vista grid: tarjetas cuadradas) ──────────────────

interface NoteCardProps {
  language: Language;
  note: Note;
  folder?: Folder | null;
  isSelected: boolean;
  isDragging: boolean;
  onDragStart: (event: React.DragEvent) => void;
  onDragEnd: () => void;
  isContextActive?: boolean;
  isStickyOpen?: boolean;
  isTrash?: boolean;
  onClick: (event: React.MouseEvent) => void;
  onDelete: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
}

const NoteCard = memo(function NoteCard({ language, note, folder, isSelected, isDragging, onDragStart, onDragEnd, isContextActive, isStickyOpen, isTrash = false, onClick, onDelete, onContextMenu }: NoteCardProps) {
  const t = TRANSLATIONS[language];
  const thumb = note.thumb || null;
  // Papelera: mismo tinte sutil que las filas.
  const cardBaseBg = isSelected || isContextActive ? 'var(--bg-active)' : isTrash ? 'rgba(var(--danger-rgb, 239, 68, 68), 0.05)' : 'rgba(255,255,255,0.01)';

  return (
    <div
      data-note-id={note.id}
      role="option"
      aria-selected={isSelected}
      onClick={onClick}
      onContextMenu={onContextMenu}
      draggable={!isTrash}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={`note-item${isDragging ? ' is-dragging' : ''}`}
      style={{
        aspectRatio: '1 / 1',
        boxSizing: 'border-box',
        borderRadius: 'var(--radius-md)',
        background: cardBaseBg,
        cursor: isDragging ? 'grabbing' : 'pointer',
        position: 'relative',
        transition: 'all var(--transition)',
        border: isSelected || isContextActive ? '1px solid var(--accent)' : isTrash ? '1px solid rgba(var(--danger-rgb, 239, 68, 68), 0.22)' : '1px solid var(--border)',
        boxShadow: isSelected || isContextActive ? '0 4px 14px var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.02)' : 'inset 0 1px 0 rgba(255,255,255,0.01)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        opacity: isDragging ? 0.35 : 1,
        transform: isDragging ? 'scale(0.97)' : 'none',
      }}
      onMouseEnter={e => {
        if (!isSelected) (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)';
      }}
      onMouseLeave={e => {
        if (!isSelected) (e.currentTarget as HTMLElement).style.background = isTrash ? 'rgba(var(--danger-rgb, 239, 68, 68), 0.05)' : 'rgba(255,255,255,0.01)';
      }}
    >
      <div style={{
        flex: 1, minHeight: 0, position: 'relative',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(255,255,255,0.02)', overflow: 'hidden',
      }}>
        {thumb ? (
          <img
            src={thumb}
            alt=""
            loading="lazy"
            draggable={false}
            style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
            onError={(e) => { (e.currentTarget as HTMLElement).style.display = 'none'; }}
          />
        ) : note.preview ? (
          <span style={{
            padding: 'calc(11px * var(--ui-scale))',
            paddingRight: 'calc(34px * var(--ui-scale))',
            boxSizing: 'border-box',
            fontSize: 'calc(12px * var(--ui-scale))', lineHeight: 1.5,
            color: 'var(--text-secondary)',
            overflow: 'hidden', display: '-webkit-box',
            WebkitLineClamp: 6, WebkitBoxOrient: 'vertical',
            wordBreak: 'break-word', alignSelf: 'flex-start', width: '100%',
          }}>
            {note.preview}
          </span>
        ) : (
          <FileText size={30} strokeWidth={1.4} style={{ opacity: 0.28, color: 'var(--text-muted)' }} />
        )}
      </div>
      <div style={{
        padding: '8px 10px 9px', borderTop: '1px solid var(--border)',
        background: 'var(--bg-surface)',
        display: 'flex', flexDirection: 'column', gap: 3, flexShrink: 0,
      }}>
        <span style={{
          display: 'flex', alignItems: 'center', gap: 5,
          fontSize: 'calc(13px * var(--ui-scale))', fontWeight: 600,
          color: 'var(--text-primary)', lineHeight: 1.25, minWidth: 0,
        }}>
          {isTrash && <Trash2 size={13} color="var(--danger)" style={{ flexShrink: 0 }} />}
          {note.pinned === 1 && <Star size={13} color={FILTER_COLORS.favorites} fill={FILTER_COLORS.favorites} stroke="none" style={{ flexShrink: 0 }} />}
          {isStickyOpen && (
            <Tooltip placement="bottom" delay={450} label={t.noteList.stickyActive}>
              <AppWindow size={12} color={FILTER_COLORS.sticky} style={{ flexShrink: 0 }} />
            </Tooltip>
          )}
          <span style={{
            flex: 1, minWidth: 0,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            {note.title || t.noteList.unnamedNote}
          </span>
        </span>
        <span style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6,
          fontSize: 'calc(10.5px * var(--ui-scale))', color: 'var(--text-secondary)', lineHeight: 1.2,
        }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {formatDate((isTrash && note.deleted_at) || note.updated_at, language)}
          </span>
          {folder && (
            <Tooltip placement="bottom" label={fill(TRANSLATIONS[language].noteList.folderName, { name: folder.name })}>
              <span className="note-folder-badge" style={{ display: 'inline-flex', flexShrink: 0, color: folder.color || 'var(--text-secondary)' }}>
                <FolderIcon name={folder.icon} color={folder.color} size={11} />
              </span>
            </Tooltip>
          )}
        </span>
      </div>

      <Tooltip placement="left" label={isTrash
        ? deleteNoteTooltip(t.noteList.permanentDelete, language, isSelected)
        : deleteNoteTooltip(TRANSLATIONS[language].editor.deleteNote, language, isSelected)}
      >
        <button
          type="button"
          className="delete-note-btn"
          onClick={e => {
            e.stopPropagation();
            onDelete();
          }}
          aria-label={isTrash ? t.noteList.permanentDelete : (TRANSLATIONS[language].editor.deleteNote)}
          style={{ top: 8, right: 8 }}
        >
          <Trash2 size={12} />
        </button>
      </Tooltip>
    </div>
  );
});
