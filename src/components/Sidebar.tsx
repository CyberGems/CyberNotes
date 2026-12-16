import { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback, type CSSProperties, type ReactNode, type DragEvent as ReactDragEvent } from 'react';
import { createPortal } from 'react-dom';
import { motion, type Transition } from 'motion/react';
import { Folder, Note } from '../types';
import { Language, TRANSLATIONS, fill, intlLocale } from '../languages';
import {
  Plus, Lock, Search, X,
  ChevronRight, Pencil, Trash2, BrushCleaning, FileText, Clock, Inbox, Star, AppWindow,
  PanelLeftClose, PanelLeftOpen,
} from 'lucide-react';
import { useInputContextMenu } from '../hooks/useInputContextMenu';
import { useExclusiveMenu } from '../hooks/useExclusiveMenu';
import { useNoteDragAutoScroll } from '../hooks/useNoteDragAutoScroll';
import { playSynthSound } from '../utils/audio';
import { FOLDER_COLORS } from '../utils/folderPalette';
import FolderIcon, { FILTER_COLORS } from './FolderIcon';
import Tooltip from './Tooltip';
import { restoreFocusWithoutTooltip } from '../utils/focusModality';
import ConfirmDialog from './ConfirmDialog';
import { EnterGlyph, KeyHint, modalCardMotion, useDialogFocusTrap } from './ModalActions';
import { NOTE_DROP_RESULT_EVENT, isNoteDrag, readNoteDragIds, type NoteDropResult } from '../utils/noteDrag';

interface Props {
  language: Language;
  folders: Folder[];
  selectedFolderId: string | null;
  noteCount: number;
  trashCount: number;
  allNotes: Note[];
  stickyNoteIds: string[];
  openedHistory?: Record<string, number>;
  recentClearedAt?: number;
  onClearRecent?: () => void;
  onSelectNote: (id: string) => void;
  onSelectFolder: (id: string | null) => void;
  onCreateFolder: (name: string, icon: string, color: string) => void;
  onUpdateFolder: (folder: Folder) => void;
  onDeleteFolder: (id: string) => void;
  onOpenSettings: () => void;
  onLock: () => void;
  searchQuery: string;
  onSearch: (q: string) => void;
  onMoveNote: (noteId: string, folderId: string | null) => void | Promise<void>;
  onTogglePin: (note: Note) => void | Promise<void>;
  onDeleteNotes: (ids: string[], permanent?: boolean) => Promise<string[]>;
  rail?: boolean;
  onToggleRail: () => void;
  getAvailableColors: (currentFolderId?: string) => { all: string[]; available: string[]; usedColors: Set<string> };
  triggerNewFolderSignal?: number;
}

type ViewDropTarget = 'all' | 'favorites' | 'sticky' | 'floating' | 'trash';
type NoteDropDestination = { folderId: string | null } | 'favorites' | 'sticky' | 'trash';

const FOLDER_ICONS = [
  'folder', 'file-text', 'briefcase', 'home',
  'zap', 'lightbulb', 'palette', 'book',
  'microscope', 'target', 'heart', 'tag',
  'archive', 'cloud', 'code', 'users',
  'rocket', 'bookmark', 'wrench', 'layers',
];

// Sidebar rows animate with a short tween in both directions. Without an
// explicit transition prop the hover-out falls back to Motion's default
// spring, and a CSS `transition: all` on the same element fights the
// per-frame inline styles that Motion writes, which makes hover feel slow.
const SIDEBAR_ROW_TRANSITION: Transition = { duration: 0.1, ease: [0.4, 0, 0.2, 1] };
const SIDEBAR_ROW_ICON_TRANSITION: Transition = { duration: 0.22, ease: 'easeOut' };
const SIDEBAR_ROW_CSS_TRANSITION = 'border-color 0.12s ease, color 0.12s ease';

function specialFilterBadgeStyle(isSelected: boolean, tint?: string): CSSProperties {
  return {
    fontSize: 'calc(11px * var(--ui-scale))',
    background: isSelected
      ? (tint ? `color-mix(in srgb, ${tint}33 var(--badge-color-share, 100%), var(--bg-surface))` : 'color-mix(in srgb, var(--accent) 28%, transparent)')
      : 'var(--bg-surface)',
    color: isSelected ? `color-mix(in srgb, ${tint || 'var(--accent-light)'} var(--badge-color-share, 100%), var(--text-primary))` : 'var(--text-muted)',
    padding: '1px 6px',
    borderRadius: 10,
    pointerEvents: 'none',
    fontWeight: isSelected ? 600 : 400,
    boxShadow: isSelected
      ? tint
        ? `0 0 var(--badge-glow-size, 6px) ${tint}66, inset 0 1px 0 rgba(255,255,255,0.12)`
        : '0 0 var(--badge-glow-size, 6px) var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.12)'
      : 'none',
  };
}

function timeAgo(iso: string, language: Language): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  const text = TRANSLATIONS[language].sidebar.timeAgo;
  if (minutes < 1) return text.justNow;
  if (minutes < 60) return fill(text.minutes, { minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return fill(text.hours, { hours });
  const days = Math.floor(hours / 24);
  if (days < 7) {
    // English says "1d ago", Spanish "hace 1 día"; the plural form is a
    // property of the language, so each catalog carries both.
    return fill(days === 1 ? text.day : text.days, { days });
  }
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return fill(text.weeks, { weeks });
  return new Date(iso).toLocaleDateString(intlLocale(language), { month: 'short', day: 'numeric' });
}

function RailIconBtn({
  label, active, tint, dropState, dropColor, onClick, onContextMenu, onDragOver, onDragLeave, onDrop, children,
}: {
  label: string;
  active: boolean;
  tint?: string;
  dropState?: 'ready' | 'active';
  dropColor?: string;
  onClick?: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  onDragOver?: (e: ReactDragEvent) => void;
  onDragLeave?: (e: ReactDragEvent) => void;
  onDrop?: (e: ReactDragEvent) => void;
  children: ReactNode;
}) {
  return (
    <Tooltip placement="right" label={label}>
      <button
        type="button"
        aria-label={label}
        className={`note-drop-target sidebar-rail-btn${active ? ' is-active' : ''}`}
        data-note-drop-state={dropState}
        onClick={onClick}
        onContextMenu={onContextMenu}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        style={{
          '--note-drop-color': dropColor,
          ...(active ? {
            border: `1px solid ${tint || 'var(--accent)'}`,
            color: tint || 'var(--accent-light)',
          } : null),
        } as CSSProperties}
      >
        {children}
      </button>
    </Tooltip>
  );
}

export default function Sidebar({
  language, folders, selectedFolderId, noteCount, trashCount, allNotes, stickyNoteIds, onSelectNote,
  onSelectFolder, onCreateFolder, onUpdateFolder, onDeleteFolder,
  onOpenSettings, onLock, searchQuery, onSearch, onMoveNote, onTogglePin, onDeleteNotes, rail = false, onToggleRail, getAvailableColors,
  openedHistory = {}, recentClearedAt = 0, onClearRecent,
  triggerNewFolderSignal,
}: Props) {
  useDialogFocusTrap();
  const t = TRANSLATIONS[language];
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderIcon, setNewFolderIcon] = useState('folder');
  const [newFolderColor, setNewFolderColor] = useState('#7c3aed');
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);
  const [contextMenu, setContextMenu] = useState<{ folder: Folder; x: number; y: number } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);
  const closeFolderMenu = useCallback(() => setContextMenu(null), []);
  useExclusiveMenu(contextMenu !== null, closeFolderMenu);
  const [folderToDelete, setFolderToDelete] = useState<Folder | null>(null);
  const [showRecent, setShowRecent] = useState(false);
  const [recentMenuLayout, setRecentMenuLayout] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number } | null>(null);
  const [railSearchOpen, setRailSearchOpen] = useState(false);
  const [railSearchPos, setRailSearchPos] = useState<{ top: number; left: number } | null>(null);
  const [searchFocused, setSearchFocused] = useState(false);
  const railSearchBtnRef = useRef<HTMLButtonElement | null>(null);
  const railSearchInputRef = useRef<HTMLInputElement | null>(null);

  // Autofoco al abrir el buscador del rail + cierre al clicar fuera o salir del rail.
  useEffect(() => {
    if (!railSearchOpen) return;
    const t = setTimeout(() => railSearchInputRef.current?.focus(), 30);
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-rail-search]')) return;
      if (railSearchBtnRef.current?.contains(target as Node)) return;
      setRailSearchOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setRailSearchOpen(false);
        restoreFocusWithoutTooltip(railSearchBtnRef.current);
      }
    };
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [railSearchOpen]);

  useEffect(() => {
    if (!rail) setRailSearchOpen(false);
  }, [rail]);
  const [recentTab, setRecentTab] = useState<'edited' | 'opened' | 'created'>('edited');
  const [clearConfirm, setClearConfirm] = useState(false);
  const recentBtnRef = useRef<HTMLButtonElement>(null);
  const newFolderInputRef = useRef<HTMLInputElement>(null);
  const inputMenu = useInputContextMenu(language);
  const scrollRef = useRef<HTMLDivElement>(null);
  useNoteDragAutoScroll(scrollRef);

  const [isNoteDragging, setIsNoteDragging] = useState(false);
  const [activeDropTargetId, setActiveDropTargetId] = useState<string | null | 'all'>(null);
  const [notesToTrash, setNotesToTrash] = useState<string[] | null>(null);
  const trashRequestRef = useRef<string[] | null>(null);

  const applyNoteDrop = async (ids: string[], destination: NoteDropDestination) => {
    let movedIds: string[] = [];
    let failedIds: string[] = [];
    if (destination === 'trash') {
      try {
        const failed = new Set(await onDeleteNotes(ids));
        movedIds = ids.filter(id => !failed.has(id));
        failedIds = ids.filter(id => failed.has(id));
      } catch (error) {
        console.error('[CyberNotes] Could not trash dropped notes:', error);
        failedIds = ids;
      }
    } else {
      for (const id of ids) {
        try {
          if (destination === 'favorites') {
            const note = allNotes.find(note => note.id === id)!;
            if (note.pinned !== 1) await onTogglePin(note);
          } else if (destination === 'sticky') {
            if (!stickyNoteIds.includes(id) && !await window.cyberNotesAPI.openStickyNote(id)) throw new Error('Could not open the floating note.');
          } else {
            await onMoveNote(id, destination.folderId);
          }
          movedIds.push(id);
        } catch (error) {
          console.error('[CyberNotes] Could not apply note drop:', id, error);
          const detail = error instanceof Error ? error.stack || error.message : String(error);
          void window.cyberNotesAPI.reportRendererError?.(`Sidebar drop (${typeof destination === 'string' ? destination : 'folder'}): ${detail}`).catch(reportError => {
            console.error('[CyberNotes] Could not record note drop failure:', reportError);
          });
          failedIds.push(id);
        }
      }
    }
    if (movedIds.length) playSynthSound('mechanical-click');
    window.dispatchEvent(new CustomEvent<NoteDropResult>(NOTE_DROP_RESULT_EVENT, { detail: { movedIds, failedIds } }));
  };

  const handleNoteDrop = async (event: ReactDragEvent, destination: NoteDropDestination) => {
    event.preventDefault();
    event.stopPropagation();
    const known = new Set(allNotes.map(note => note.id));
    const ids = readNoteDragIds(event.dataTransfer).filter(id => known.has(id));
    setActiveDropTargetId(null);
    setIsNoteDragging(false);
    window.dispatchEvent(new CustomEvent('cybernotes:dragend'));
    if (!ids.length) return;
    if (destination === 'trash') {
      // Match the list: groups always confirm; a single note respects the saved preference.
      let skipConfirmation = false;
      try {
        skipConfirmation = ids.length === 1 && await window.cyberNotesAPI.getSetting('confirm_move_note_to_trash_dismissed') === 'true';
      } catch (error) {
        console.error('[CyberNotes] Could not read trash confirmation preference:', error);
      }
      if (!skipConfirmation) {
        trashRequestRef.current = ids;
        setNotesToTrash(ids);
        return;
      }
    }
    await applyNoteDrop(ids, destination);
  };

  const resolveTrashDrop = (accepted: boolean) => {
    const ids = trashRequestRef.current;
    trashRequestRef.current = null;
    setNotesToTrash(null);
    if (accepted && ids) void applyNoteDrop(ids, 'trash');
  };

  const viewDropProps = (id: ViewDropTarget) => ({
    onDragOver: (event: ReactDragEvent) => {
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = 'move';
      setActiveDropTargetId(id);
    },
    onDragLeave: (event: ReactDragEvent) => {
      if (event.currentTarget.contains(event.relatedTarget as Node)) return;
      setActiveDropTargetId(previous => previous === id ? null : previous);
    },
    onDrop: (event: ReactDragEvent) => { void handleNoteDrop(event, id === 'all' || id === 'floating' ? { folderId: null } : id); },
  });

  // Secciones colapsables (Vistas y Carpetas), como los grupos de la lista.
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('cybernotes_sidebar_collapsed_sections');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return new Set(parsed.filter((k): k is string => typeof k === 'string'));
      }
    } catch {}
    return new Set<string>();
  });
  const [hoveredSection, setHoveredSection] = useState<'views' | 'folders' | null>(null);
  const [dragExpandedSections, setDragExpandedSections] = useState<Set<string>>(new Set());
  const sectionExpandRef = useRef<{ key: 'views' | 'folders'; timer: number; x: number; y: number } | null>(null);
  const cancelSectionExpand = useCallback(() => {
    if (sectionExpandRef.current) window.clearTimeout(sectionExpandRef.current.timer);
    sectionExpandRef.current = null;
    setHoveredSection(null);
  }, []);
  useEffect(() => () => {
    if (sectionExpandRef.current) window.clearTimeout(sectionExpandRef.current.timer);
  }, []);
  const toggleSidebarSection = (key: string) => {
    const temporary = dragExpandedSections.has(key);
    if (temporary) setDragExpandedSections(previous => new Set([...previous].filter(item => item !== key)));
    setCollapsedSections(prev => {
      const next = new Set(prev);
      if (temporary) next.add(key);
      else if (next.has(key)) next.delete(key);
      else next.add(key);
      try {
        localStorage.setItem('cybernotes_sidebar_collapsed_sections', JSON.stringify([...next]));
      } catch {}
      return next;
    });
  };
  // Si la selección cae dentro de una sección colapsada, se expande sola.
  useEffect(() => {
    const specialIds = new Set<string>(['favorites', 'sticky', 'floating', 'trash']);
    const inFolders = selectedFolderId !== null && !specialIds.has(selectedFolderId);
    setCollapsedSections(prev => {
      const target = inFolders ? 'folders' : 'views';
      if (!prev.has(target)) return prev;
      const next = new Set(prev);
      next.delete(target);
      try {
        localStorage.setItem('cybernotes_sidebar_collapsed_sections', JSON.stringify([...next]));
      } catch {}
      return next;
    });
  }, [selectedFolderId]);

  const viewsCollapsed = collapsedSections.has('views') && !dragExpandedSections.has('views');
  const foldersCollapsed = collapsedSections.has('folders') && !dragExpandedSections.has('folders');

  const renderSectionHeader = (key: 'views' | 'folders', label: string) => {
    const collapsed = collapsedSections.has(key) && !dragExpandedSections.has(key);
    return (
      <Tooltip
        placement="bottom"
        label={collapsed
          ? (TRANSLATIONS[language].noteList.expandSection)
          : (TRANSLATIONS[language].noteList.collapseSection)}
      >
        <button
          type="button"
          onClick={() => toggleSidebarSection(key)}
          data-sidebar-section={key}
          aria-expanded={!collapsed}
          onDragOver={event => {
            if (!isNoteDrag(event.dataTransfer)) return;
            event.preventDefault();
            event.stopPropagation();
            setActiveDropTargetId(null);
            if (!collapsed) return;
            if (sectionExpandRef.current?.key === key) {
              sectionExpandRef.current.x = event.clientX;
              sectionExpandRef.current.y = event.clientY;
              return;
            }
            cancelSectionExpand();
            setHoveredSection(key);
            const button = event.currentTarget;
            const timer = window.setTimeout(() => {
              const pointer = sectionExpandRef.current;
              sectionExpandRef.current = null;
              setHoveredSection(null);
              const rect = button.getBoundingClientRect();
              if (!pointer || !button.isConnected || pointer.x < rect.left || pointer.x > rect.right || pointer.y < rect.top || pointer.y > rect.bottom) return;
              setDragExpandedSections(previous => new Set([...previous, key]));
            }, 550);
            sectionExpandRef.current = { key, timer, x: event.clientX, y: event.clientY };
          }}
          onDragLeave={event => {
            if (event.currentTarget.contains(event.relatedTarget as Node)) return;
            if (sectionExpandRef.current?.key === key) cancelSectionExpand();
          }}
          style={{
            display: 'flex', alignItems: 'center', gap: 6, width: '100%',
            background: hoveredSection === key ? 'var(--accent-dim)' : 'transparent', border: 'none', cursor: 'pointer',
            borderRadius: 'var(--radius-sm)',
            fontSize: 'calc(10px * var(--ui-scale))', fontWeight: 700,
            color: hoveredSection === key ? 'var(--accent-light)' : 'var(--text-muted)', textTransform: 'uppercase',
            letterSpacing: 1, padding: '12px 10px 6px', textAlign: 'left',
          }}
        >
          <span style={{
            display: 'inline-flex',
            transform: collapsed ? 'rotate(0deg)' : 'rotate(90deg)',
            transition: 'transform 0.15s',
          }}>
            <ChevronRight size={12} />
          </span>
          <span style={{ flex: 1 }}>{label}</span>
        </button>
      </Tooltip>
    );
  };

  // Global drag listeners to activate target drop indicators
  useEffect(() => {
    const handleDragStart = (event: DragEvent) => {
      if (isNoteDrag(event.dataTransfer)) {
        setDragExpandedSections(new Set());
        setIsNoteDragging(true);
      }
    };
    const handleDragEnd = () => {
      setIsNoteDragging(false);
      setActiveDropTargetId(null);
      cancelSectionExpand();
      setDragExpandedSections(new Set());
    };
    const handleDragOver = (event: DragEvent) => {
      const key = sectionExpandRef.current?.key;
      if (key && (!(event.target instanceof Element) || event.target.closest('[data-sidebar-section]')?.getAttribute('data-sidebar-section') !== key)) cancelSectionExpand();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleDragEnd();
    };

    window.addEventListener('dragstart', handleDragStart);
    window.addEventListener('dragover', handleDragOver, true);
    window.addEventListener('dragend', handleDragEnd);
    window.addEventListener('drop', handleDragEnd);
    window.addEventListener('cybernotes:dragend', handleDragEnd);
    window.addEventListener('mouseup', handleDragEnd);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('blur', handleDragEnd);

    return () => {
      window.removeEventListener('dragstart', handleDragStart);
      window.removeEventListener('dragover', handleDragOver, true);
      window.removeEventListener('dragend', handleDragEnd);
      window.removeEventListener('drop', handleDragEnd);
      window.removeEventListener('cybernotes:dragend', handleDragEnd);
      window.removeEventListener('mouseup', handleDragEnd);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('blur', handleDragEnd);
    };
  }, [cancelSectionExpand]);

  useEffect(() => {
    if (showNewFolder) setTimeout(() => newFolderInputRef.current?.focus(), 50);
  }, [showNewFolder]);

  useEffect(() => {
    if (triggerNewFolderSignal && triggerNewFolderSignal > 0) {
      setNewFolderName('');
      setNewFolderIcon('folder');
      const { available } = getAvailableColors();
      setNewFolderColor(available[0] || '#7c3aed');
      setShowNewFolder(true);
    }
  }, [triggerNewFolderSignal, getAvailableColors]);

  // Cerrar context menu al hacer click fuera
  useEffect(() => {
    if (!contextMenu) return;
    const handler = (event: MouseEvent) => {
      if (contextMenuRef.current?.contains(event.target as Node)) return;
      closeFolderMenu();
    };
    window.addEventListener('mousedown', handler);
    window.addEventListener('click', handler);
    return () => {
      window.removeEventListener('mousedown', handler);
      window.removeEventListener('click', handler);
    };
  }, [contextMenu, closeFolderMenu]);

  // Cerrar menú recientes al hacer click fuera
  const recentMenuRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!showRecent || !recentBtnRef.current) {
      setRecentMenuLayout(null);
      return;
    }

    const updateLayout = () => {
      const anchor = recentBtnRef.current?.getBoundingClientRect();
      if (!anchor) return;

      const edge = 8;
      const gap = 4;
      const width = Math.min(360, window.innerWidth - edge * 2);
      const left = Math.max(edge, Math.min(anchor.left, window.innerWidth - width - edge));
      const spaceAbove = Math.max(0, anchor.top - gap - edge);
      const spaceBelow = Math.max(0, window.innerHeight - anchor.bottom - gap - edge);
      const opensBelow = spaceBelow > spaceAbove;
      const availableSpace = opensBelow ? spaceBelow : spaceAbove;

      // On very short windows, use the viewport instead of squeezing the list
      // and confirmation controls into the space beside the anchor.
      if (availableSpace < 240 && window.innerHeight - edge * 2 > availableSpace) {
        setRecentMenuLayout({ left, width, top: edge, maxHeight: Math.max(0, window.innerHeight - edge * 2) });
        return;
      }

      setRecentMenuLayout({
        left,
        width,
        maxHeight: availableSpace,
        ...(opensBelow
          ? { top: anchor.bottom + gap }
          : { bottom: window.innerHeight - anchor.top + gap }),
      });
    };

    updateLayout();
    window.addEventListener('resize', updateLayout);
    return () => window.removeEventListener('resize', updateLayout);
  }, [showRecent, rail]);

  useEffect(() => {
    if (!showRecent) return;
    const handler = (e: MouseEvent) => {
      if (
        recentBtnRef.current && !recentBtnRef.current.contains(e.target as Node) &&
        recentMenuRef.current && !recentMenuRef.current.contains(e.target as Node)
      ) {
        setShowRecent(false);
        setClearConfirm(false);
      }
    };
    setTimeout(() => document.addEventListener('click', handler), 0);
    return () => document.removeEventListener('click', handler);
  }, [showRecent]);

  const handleCreateFolder = useCallback(() => {
    if (!newFolderName.trim()) return;
    onCreateFolder(newFolderName.trim(), newFolderIcon, newFolderColor);
    setNewFolderName('');
    setNewFolderIcon('folder');
    setNewFolderColor('#7c3aed');
    setShowNewFolder(false);
  }, [newFolderName, onCreateFolder, newFolderIcon, newFolderColor]);

  const handleContextMenu = (e: React.MouseEvent, folder: Folder) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ folder, x: e.clientX, y: e.clientY });
  };

  const handleSaveEdit = useCallback(() => {
    if (!editingFolder || !editingFolder.name.trim()) return;
    onUpdateFolder(editingFolder);
    setEditingFolder(null);
  }, [editingFolder, onUpdateFolder]);

  useEffect(() => {
    if (!showNewFolder && !editingFolder && !folderToDelete) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (folderToDelete) setFolderToDelete(null);
        else if (editingFolder) setEditingFolder(null);
        else setShowNewFolder(false);
        return;
      }
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'TEXTAREA' || tag === 'BUTTON') return;
      e.preventDefault();
      if (folderToDelete) {
        onDeleteFolder(folderToDelete.id);
        setFolderToDelete(null);
      } else if (editingFolder) {
        handleSaveEdit();
      } else {
        handleCreateFolder();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showNewFolder, editingFolder, folderToDelete, newFolderName, newFolderIcon, newFolderColor, onDeleteFolder, onCreateFolder, onUpdateFolder, handleCreateFolder, handleSaveEdit]);

  // Lista de notas recientes según la pestaña activa (Editadas / Abiertas / Creadas).
  // Memoizada: antes se reordenaba con Date parsing en cada render (cada click de tab).
  const RECENT_LIMIT = 10;
  const recentForTab = useMemo(() => {
    if (recentTab === 'opened') {
      return [...allNotes]
        .filter(n => openedHistory[n.id] && openedHistory[n.id] > recentClearedAt)
        .sort((a, b) => openedHistory[b.id] - openedHistory[a.id])
        .slice(0, RECENT_LIMIT)
        .map(n => ({ note: n, ts: new Date(openedHistory[n.id]).toISOString() }));
    }
    const field = recentTab === 'created' ? 'created_at' : 'updated_at';
    return [...allNotes]
      .filter(n => !recentClearedAt || new Date(n[field]).getTime() > recentClearedAt)
      .sort((a, b) => new Date(b[field]).getTime() - new Date(a[field]).getTime())
      .slice(0, RECENT_LIMIT)
      .map(n => ({ note: n, ts: n[field] }));
  }, [recentTab, allNotes, openedHistory, recentClearedAt]);

  const recentListRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (showRecent && recentListRef.current) recentListRef.current.scrollTop = 0;
  }, [showRecent, recentTab]);

  const recentTabs: { id: 'edited' | 'opened' | 'created'; label: string }[] = [
    { id: 'edited', label: t.sidebar.recentEdited },
    { id: 'opened', label: t.sidebar.recentOpened },
    { id: 'created', label: t.sidebar.recentCreated },
  ];

  return (
    <div className={`glass-effect sidebar-glass${rail ? ' sidebar-rail' : ''}`} data-leave-guard="nav" style={{
      width: 'var(--sidebar-width)',
      background: 'var(--bg-sidebar)',
      borderRight: '1px solid var(--border)',
      display: 'flex',
      flexDirection: 'column',
      flexShrink: 0,
      overflow: 'hidden',
    }}>
      {/* Search (el rail trae su propio acceso) */}
      {!rail && (
      <div style={{ padding: '12px 12px 8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
            <Search size={14} style={{
              position: 'absolute', left: 10, top: '50%',
              transform: 'translateY(-50%)', color: 'var(--text-muted)',
              pointerEvents: 'none',
            }} />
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
              onChange={e => onSearch(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              onKeyDown={e => {
                // Esc limpia la búsqueda y devuelve la lista a su vista normal.
                if (e.key === 'Escape' && searchQuery) {
                  e.preventDefault();
                  onSearch('');
                  e.currentTarget.blur();
                }
              }}
              placeholder={t.general.search}
              aria-keyshortcuts="Control+F"
              className="input"
              onContextMenu={inputMenu.onContextMenu}
              style={{ padding: '7px 10px 7px 32px', paddingRight: searchQuery ? 30 : 12, fontSize: 'calc(12px * var(--ui-scale))' }}
            />
            </Tooltip>
            {searchQuery && (
              <Tooltip
                placement="right"
                label={TRANSLATIONS[language].noteList.clearSearch}
              >
              <button
                className="btn-icon"
                onClick={() => onSearch('')}
                aria-label={TRANSLATIONS[language].noteList.clearSearch}
                style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', padding: 2 }}
              >
                <X size={12} />
              </button>
              </Tooltip>
            )}
          </div>
          <Tooltip
            placement="bottom"
            label={TRANSLATIONS[language].sidebar.collapseLeftSidebar}
          >
            <button
              type="button"
              className="btn-icon"
              aria-label={TRANSLATIONS[language].sidebar.collapseLeftSidebar}
              onClick={onToggleRail}
              style={{ width: 34, height: 34, flexShrink: 0, borderRadius: 8 }}
            >
              <PanelLeftClose size={15} />
            </button>
          </Tooltip>
        </div>
      </div>
      )}

      <div className="divider" />

      {rail ? (
      <div ref={scrollRef} data-sidebar-scroll style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '8px 6px', display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'center' }}>
        <Tooltip placement="right" label={searchQuery
          ? (TRANSLATIONS[language].noteList.clearSearch)
          : (TRANSLATIONS[language].sidebar.searchNotesCtrlF)}>
          <button
            ref={railSearchBtnRef}
            type="button"
            className="btn-icon"
            style={{ width: 40, height: 40, borderRadius: 10 }}
            onClick={() => {
              if (searchQuery) {
                onSearch('');
                return;
              }
              const r = railSearchBtnRef.current?.getBoundingClientRect();
              if (r) {
                setRailSearchPos({
                  top: r.top - 4,
                  left: Math.min(r.right + 8, window.innerWidth - 256),
                });
              }
              setRailSearchOpen(true);
            }}
            aria-label={t.general.search}
          >
            {searchQuery ? <X size={16} /> : <Search size={16} />}
          </button>
        </Tooltip>
        {railSearchOpen && railSearchPos && createPortal(
          <div
            data-rail-search="true"
            className="glass-effect"
            style={{
              position: 'fixed', top: railSearchPos.top, left: railSearchPos.left,
              width: 240, zIndex: 100000,
              background: 'var(--bg-modal)', border: '1px solid var(--border)',
              borderRadius: 'var(--radius-sm)', padding: 8,
              boxShadow: 'var(--shadow-elevated, 0 8px 24px rgba(0,0,0,0.5))',
            }}
          >
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{
                position: 'absolute', left: 10, top: '50%',
                transform: 'translateY(-50%)', color: 'var(--text-muted)',
                pointerEvents: 'none',
              }} />
              <input
                ref={railSearchInputRef}
                type="text"
                value={searchQuery}
                onChange={e => onSearch(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setRailSearchOpen(false);
                  }
                }}
                placeholder={t.general.search}
                className="input"
                aria-label={t.general.search}
                onContextMenu={inputMenu.onContextMenu}
                style={{ padding: '7px 10px 7px 32px', fontSize: 'calc(12px * var(--ui-scale))', width: '100%' }}
              />
            </div>
          </div>,
          document.body
        )}
        <div style={{ height: 1, width: 24, background: 'var(--border)', margin: '4px 0' }} />
        {([
          { key: 'all', icon: <FileText size={17} />, label: t.sidebar.allNotes, count: noteCount, active: selectedFolderId === null && !searchQuery, onClick: () => onSelectFolder(null), dropId: null as string | null },
          { key: 'favorites', icon: <Star size={17} />, label: t.sidebar.favorites, count: allNotes.filter(n => n.pinned === 1).length, active: selectedFolderId === 'favorites' && !searchQuery, onClick: () => onSelectFolder('favorites'), dropId: null as string | null },
          { key: 'sticky', icon: <AppWindow size={17} />, label: t.sidebar.stickyNotes, count: stickyNoteIds.length, active: selectedFolderId === 'sticky' && !searchQuery, onClick: () => onSelectFolder('sticky'), dropId: null as string | null },
          { key: 'floating', icon: <Inbox size={17} />, label: t.sidebar.floatingNotes, count: allNotes.filter(n => !n.folder_id).length, active: selectedFolderId === 'floating' && !searchQuery, onClick: () => onSelectFolder('floating'), dropId: null as string | null },
          { key: 'trash', icon: <Trash2 size={17} />, label: t.sidebar.trash, count: trashCount, active: selectedFolderId === 'trash' && !searchQuery, onClick: () => onSelectFolder('trash'), dropId: null as string | null },
        ] as const).map((item) => (
          <RailIconBtn
            key={item.key}
            label={`${item.label} (${item.count})`}
            active={item.active}
            dropState={isNoteDragging ? (activeDropTargetId === item.key ? 'active' : 'ready') : undefined}
            dropColor={item.key === 'favorites' ? FILTER_COLORS.favorites : item.key === 'sticky' ? FILTER_COLORS.sticky : item.key === 'trash' ? FILTER_COLORS.trash : undefined}
            onClick={item.onClick}
            {...viewDropProps(item.key)}
          >
            {item.icon}
          </RailIconBtn>
        ))}
        <div role="separator" data-rail-folders-start style={{ height: 1, flexShrink: 0, width: 24, background: 'var(--border)', margin: '4px 0' }} />
        {folders.map(folder => {
          const isSelected = selectedFolderId === folder.id;
          const count = allNotes.filter(n => n.folder_id === folder.id).length;
          const isTarget = isNoteDragging && activeDropTargetId === folder.id;
          return (
            <RailIconBtn
              key={folder.id}
              label={`${folder.name} (${count})`}
              active={isSelected}
              tint={isSelected ? `${folder.color}66` : undefined}
              dropState={isNoteDragging ? (isTarget ? 'active' : 'ready') : undefined}
              dropColor={folder.color}
              onClick={() => onSelectFolder(folder.id)}
              onContextMenu={e => handleContextMenu(e, folder)}
              onDragOver={e => {
                e.preventDefault();
                e.stopPropagation();
                e.dataTransfer.dropEffect = 'move';
                setActiveDropTargetId(prev => (prev === folder.id ? prev : folder.id));
              }}
              onDragLeave={e => {
                if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                setActiveDropTargetId(prev => (prev === folder.id ? null : prev));
              }}
              onDrop={event => { void handleNoteDrop(event, { folderId: folder.id }); }}
            >
              <FolderIcon name={folder.icon} color={folder.color} size={17} />
            </RailIconBtn>
          );
        })}
        {folders.length > 0 && <div role="separator" data-rail-folders-end style={{ height: 1, flexShrink: 0, width: 24, background: 'var(--border)', margin: '4px 0' }} />}
        <Tooltip placement="right" label={TRANSLATIONS[language].sidebar.newFolderCtrlShiftN}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setNewFolderName('');
              setNewFolderIcon('folder');
              const { available } = getAvailableColors();
              setNewFolderColor(available[0] || '#7c3aed');
              setShowNewFolder(true);
            }}
            aria-label={t.sidebar.newFolder}
            style={{ width: 40, height: 40, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <Plus size={16} />
          </button>
        </Tooltip>
      </div>
      ) : (
      <>
      {/* Nav */}
      <div
        ref={scrollRef}
        data-sidebar-scroll
        onDragOver={e => {
          e.preventDefault();
        }}
        onDragLeave={e => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setActiveDropTargetId(null);
          }
        }}
        style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '8px 8px' }}
      >
        {renderSectionHeader('views', t.sidebar.views)}
        {!viewsCollapsed && (
          <>
        {/* Todas las notas */}
        <motion.button
          className="note-drop-target"
          data-note-drop-state={isNoteDragging ? (activeDropTargetId === 'all' ? 'active' : 'ready') : undefined}
          onClick={() => onSelectFolder(null)}
          {...viewDropProps('all')}
          whileHover={isNoteDragging ? undefined : 'hover'}
          whileTap={isNoteDragging ? undefined : 'tap'}
          transition={SIDEBAR_ROW_TRANSITION}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: 9,
            padding: '10px 12px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid transparent',
            background: selectedFolderId === null && !searchQuery
                ? 'var(--bg-active)'
                : 'transparent',
            color: selectedFolderId === null && !searchQuery
                ? 'var(--accent-light)'
                : 'var(--text-secondary)',
            cursor: 'pointer',
            fontSize: 'calc(13px * var(--ui-scale))',
            fontWeight: (selectedFolderId === null && !searchQuery) || (isNoteDragging && activeDropTargetId === 'all') ? 600 : 400,
            textAlign: 'left',
            transition: SIDEBAR_ROW_CSS_TRANSITION,
            marginBottom: 4,
            position: 'relative',
            boxShadow: 'none',
          }}
          variants={{
            hover: {
              x: 3,
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255,255,255,0.03)',
              background: selectedFolderId === null && !searchQuery ? 'var(--bg-active)' : 'rgba(255, 255, 255, 0.02)',
              transition: SIDEBAR_ROW_TRANSITION
            },
            tap: {
              scale: 0.98,
              x: 0,
              transition: SIDEBAR_ROW_TRANSITION
            }
          }}
        >
          <motion.span
            variants={{
              hover: { scale: 1.2, rotate: [0, -5, 5, 0], transition: SIDEBAR_ROW_ICON_TRANSITION }
            }}
            style={{ display: 'inline-flex', alignItems: 'center', pointerEvents: 'none' }}
          >
            <FileText size={15} />
          </motion.span>
          <span style={{ flex: 1, pointerEvents: 'none' }}>{t.sidebar.allNotes}</span>
          <span style={specialFilterBadgeStyle(selectedFolderId === null && !searchQuery, FILTER_COLORS.all)}>{noteCount}</span>
        </motion.button>

        {/* Favoritos / Favorites */}
        <motion.button
          className="note-drop-target"
          data-note-drop-state={isNoteDragging ? (activeDropTargetId === 'favorites' ? 'active' : 'ready') : undefined}
          onClick={() => onSelectFolder('favorites')}
          {...viewDropProps('favorites')}
          whileHover={isNoteDragging ? undefined : 'hover'}
          whileTap={isNoteDragging ? undefined : 'tap'}
          transition={SIDEBAR_ROW_TRANSITION}
          style={{
            '--note-drop-color': FILTER_COLORS.favorites,
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: 9,
            padding: '10px 12px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid transparent',
            background: selectedFolderId === 'favorites' && !searchQuery
              ? 'var(--bg-active)'
              : 'transparent',
            color: selectedFolderId === 'favorites' && !searchQuery
              ? 'var(--accent-light)'
              : 'var(--text-secondary)',
            cursor: 'pointer',
            fontSize: 'calc(13px * var(--ui-scale))',
            fontWeight: selectedFolderId === 'favorites' && !searchQuery ? 600 : 400,
            textAlign: 'left',
            transition: SIDEBAR_ROW_CSS_TRANSITION,
            marginBottom: 4,
            position: 'relative',
            boxShadow: selectedFolderId === 'favorites' && !searchQuery
              ? '0 0 12px var(--accent-glow), inset 0 0 4px rgba(255,255,255,0.01), inset 0 1px 0 rgba(255,255,255,0.02)'
              : 'none',
          } as CSSProperties}
          variants={{
            hover: {
              x: 3,
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255,255,255,0.03)',
              background: selectedFolderId === 'favorites' && !searchQuery ? 'var(--bg-active)' : 'rgba(255, 255, 255, 0.02)',
              transition: SIDEBAR_ROW_TRANSITION
            },
            tap: {
              scale: 0.98,
              x: 0,
              transition: SIDEBAR_ROW_TRANSITION
            }
          }}
        >
          <motion.span
            variants={{
              hover: { scale: 1.2, rotate: [0, -12, 12, 0], transition: SIDEBAR_ROW_ICON_TRANSITION }
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              pointerEvents: 'none',
            }}
          >
            <Star
              size={15}
              fill="currentColor"
              stroke="none"
            />
          </motion.span>
          <span style={{ flex: 1, pointerEvents: 'none' }}>{t.sidebar.favorites}</span>
          <span style={specialFilterBadgeStyle(selectedFolderId === 'favorites' && !searchQuery, FILTER_COLORS.favorites)}>{allNotes.filter(n => n.pinned === 1).length}</span>
        </motion.button>

        {/* Notas adhesivas / Sticky notes */}
        <motion.button
          className="note-drop-target"
          data-note-drop-state={isNoteDragging ? (activeDropTargetId === 'sticky' ? 'active' : 'ready') : undefined}
          onClick={() => onSelectFolder('sticky')}
          {...viewDropProps('sticky')}
          whileHover={isNoteDragging ? undefined : 'hover'}
          whileTap={isNoteDragging ? undefined : 'tap'}
          transition={SIDEBAR_ROW_TRANSITION}
          style={{
            '--note-drop-color': FILTER_COLORS.sticky,
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: 9,
            padding: '10px 12px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid transparent',
            background: selectedFolderId === 'sticky' && !searchQuery
              ? 'var(--bg-active)'
              : 'transparent',
            color: selectedFolderId === 'sticky' && !searchQuery
              ? 'var(--accent-light)'
              : 'var(--text-secondary)',
            cursor: 'pointer',
            fontSize: 'calc(13px * var(--ui-scale))',
            fontWeight: selectedFolderId === 'sticky' && !searchQuery ? 600 : 400,
            textAlign: 'left',
            transition: SIDEBAR_ROW_CSS_TRANSITION,
            marginBottom: 4,
            position: 'relative',
            boxShadow: selectedFolderId === 'sticky' && !searchQuery
              ? '0 0 12px var(--accent-glow), inset 0 0 4px rgba(255,255,255,0.01), inset 0 1px 0 rgba(255,255,255,0.02)'
              : 'none',
          } as CSSProperties}
          variants={{
            hover: {
              x: 3,
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255,255,255,0.03)',
              background: selectedFolderId === 'sticky' && !searchQuery ? 'var(--bg-active)' : 'rgba(255, 255, 255, 0.02)',
              transition: SIDEBAR_ROW_TRANSITION
            },
            tap: {
              scale: 0.98,
              x: 0,
              transition: SIDEBAR_ROW_TRANSITION
            }
          }}
        >
          <motion.span
            variants={{
              hover: { scale: 1.2, rotate: [-3, 3, -3, 0], transition: SIDEBAR_ROW_ICON_TRANSITION }
            }}
            style={{ display: 'inline-flex', alignItems: 'center', pointerEvents: 'none' }}
          >
            <AppWindow size={15} />
          </motion.span>
          <span style={{ flex: 1, pointerEvents: 'none' }}>{t.sidebar.stickyNotes}</span>
          <span style={specialFilterBadgeStyle(selectedFolderId === 'sticky' && !searchQuery, FILTER_COLORS.sticky)}>{stickyNoteIds.length}</span>
        </motion.button>

        {/* Sin carpeta / Unfiled */}
        <motion.button
          className="note-drop-target"
          data-note-drop-state={isNoteDragging ? (activeDropTargetId === 'floating' ? 'active' : 'ready') : undefined}
          onClick={() => onSelectFolder('floating')}
          {...viewDropProps('floating')}
          whileHover={isNoteDragging ? undefined : 'hover'}
          whileTap={isNoteDragging ? undefined : 'tap'}
          transition={SIDEBAR_ROW_TRANSITION}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: 9,
            padding: '10px 12px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid transparent',
            background: selectedFolderId === 'floating' && !searchQuery
                ? 'var(--bg-active)'
                : 'transparent',
            color: selectedFolderId === 'floating' && !searchQuery
                ? 'var(--accent-light)'
                : 'var(--text-secondary)',
            cursor: 'pointer',
            fontSize: 'calc(13px * var(--ui-scale))',
            fontWeight: (selectedFolderId === 'floating' && !searchQuery) || (isNoteDragging && activeDropTargetId === 'floating') ? 600 : 400,
            textAlign: 'left',
            transition: SIDEBAR_ROW_CSS_TRANSITION,
            marginBottom: 4,
            position: 'relative',
            boxShadow: 'none',
          }}
          variants={{
            hover: {
              x: 3,
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255,255,255,0.03)',
              background: selectedFolderId === 'floating' && !searchQuery ? 'var(--bg-active)' : 'rgba(255, 255, 255, 0.02)',
              transition: SIDEBAR_ROW_TRANSITION
            },
            tap: {
              scale: 0.98,
              x: 0,
              transition: SIDEBAR_ROW_TRANSITION
            }
          }}
        >
          <motion.span
            variants={{
              hover: { scale: 1.2, y: [0, -2, 2, 0], transition: SIDEBAR_ROW_ICON_TRANSITION }
            }}
            style={{ display: 'inline-flex', alignItems: 'center', pointerEvents: 'none' }}
          >
            <Inbox size={15} />
          </motion.span>
          <span style={{ flex: 1, pointerEvents: 'none' }}>{t.sidebar.floatingNotes}</span>
          <span style={specialFilterBadgeStyle(selectedFolderId === 'floating' && !searchQuery, FILTER_COLORS.unfiled)}>{allNotes.filter(n => !n.folder_id).length}</span>
        </motion.button>

        {/* Papelera / Trash */}
        <motion.button
          className="note-drop-target"
          data-note-drop-state={isNoteDragging ? (activeDropTargetId === 'trash' ? 'active' : 'ready') : undefined}
          onClick={() => onSelectFolder('trash')}
          {...viewDropProps('trash')}
          whileHover={isNoteDragging ? undefined : 'hover'}
          whileTap={isNoteDragging ? undefined : 'tap'}
          transition={SIDEBAR_ROW_TRANSITION}
          style={{
            '--note-drop-color': FILTER_COLORS.trash,
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: 9,
            padding: '10px 12px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid transparent',
            background: selectedFolderId === 'trash' && !searchQuery
              ? 'var(--bg-active)'
              : 'transparent',
            color: selectedFolderId === 'trash' && !searchQuery
              ? 'var(--accent-light)'
              : 'var(--text-secondary)',
            cursor: 'pointer',
            fontSize: 'calc(13px * var(--ui-scale))',
            fontWeight: selectedFolderId === 'trash' && !searchQuery ? 600 : 400,
            textAlign: 'left',
            transition: SIDEBAR_ROW_CSS_TRANSITION,
            marginBottom: 4,
            position: 'relative',
            boxShadow: selectedFolderId === 'trash' && !searchQuery
              ? '0 0 12px var(--accent-glow), inset 0 0 4px rgba(255,255,255,0.01), inset 0 1px 0 rgba(255,255,255,0.02)'
              : 'none',
          } as CSSProperties}
          variants={{
            hover: {
              x: 3,
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255,255,255,0.03)',
              background: selectedFolderId === 'trash' && !searchQuery ? 'var(--bg-active)' : 'rgba(255, 255, 255, 0.02)',
              transition: SIDEBAR_ROW_TRANSITION,
            },
            tap: { scale: 0.98, x: 0, transition: SIDEBAR_ROW_TRANSITION },
          }}
        >
          <motion.span
            variants={{
              hover: { scale: 1.15, rotate: [-4, 4, -2, 0], transition: SIDEBAR_ROW_ICON_TRANSITION },
            }}
            style={{ display: 'inline-flex', alignItems: 'center', pointerEvents: 'none' }}
          >
            <Trash2 size={15} />
          </motion.span>
          <span style={{ flex: 1, pointerEvents: 'none' }}>{t.sidebar.trash}</span>
          {trashCount > 0 && (
            <span style={specialFilterBadgeStyle(selectedFolderId === 'trash' && !searchQuery, FILTER_COLORS.trash)}>{trashCount}</span>
          )}
        </motion.button>
          </>
        )}

        {renderSectionHeader('folders', t.sidebar.folders)}
        {!foldersCollapsed && (
          <>

        {/* Lista de folders */}
        {folders.map(folder => {
          const isSelected = selectedFolderId === folder.id;
          const isTarget = isNoteDragging && activeDropTargetId === folder.id;
          const isContextActive = contextMenu?.folder.id === folder.id;

          return (
            <motion.button
              key={folder.id}
              className="note-drop-target"
              data-note-drop-state={isNoteDragging ? (isTarget ? 'active' : 'ready') : undefined}
              onClick={() => onSelectFolder(folder.id)}
              onContextMenu={e => handleContextMenu(e, folder)}
              onDragOver={e => {
                e.preventDefault();
                e.stopPropagation();
                e.dataTransfer.dropEffect = 'move';
                setActiveDropTargetId(prev => (prev === folder.id ? prev : folder.id));
              }}
              onDragLeave={e => {
                if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                setActiveDropTargetId(prev => (prev === folder.id ? null : prev));
              }}
              onDrop={event => { void handleNoteDrop(event, { folderId: folder.id }); }}
              whileHover={isNoteDragging ? undefined : 'hover'}
              whileTap={isNoteDragging ? undefined : 'tap'}
              transition={SIDEBAR_ROW_TRANSITION}
              style={{
                '--note-drop-color': folder.color,
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 9,
                padding: '10px 12px',
                borderRadius: 'var(--radius-md)',
                border: isContextActive
                    ? `1px solid ${folder.color}66`
                    : '1px solid transparent',
                background: isSelected || isContextActive
                    ? 'var(--bg-active)'
                    : 'transparent',
                color: isSelected || isContextActive
                    ? 'var(--text-primary)'
                    : 'var(--text-secondary)',
                cursor: 'pointer',
                fontSize: 'calc(13px * var(--ui-scale))',
                fontWeight: isSelected || isTarget || isContextActive ? 600 : 400,
                textAlign: 'left',
                transition: SIDEBAR_ROW_CSS_TRANSITION,
                marginBottom: 4,
                position: 'relative',
                boxShadow: isContextActive
                    ? `0 0 16px ${folder.color}33, inset 0 0 4px ${folder.color}15, inset 0 1px 0 rgba(255,255,255,0.04)`
                    : isSelected
                      ? `0 0 14px ${folder.color}18, inset 0 0 4px ${folder.color}0a, inset 0 1px 0 rgba(255,255,255,0.01)`
                      : 'none',
              } as CSSProperties}
              variants={{
                hover: {
                  x: 3,
                  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255,255,255,0.03)',
                  background: isSelected || isContextActive ? 'var(--bg-active)' : 'rgba(255, 255, 255, 0.02)',
                  transition: SIDEBAR_ROW_TRANSITION
                },
                tap: {
                  scale: 0.98,
                  x: 0,
                  transition: SIDEBAR_ROW_TRANSITION
                }
              }}
            >
              {/* Color bar */}
              {isSelected && !isTarget && (
                <div style={{
                  position: 'absolute',
                  left: 0,
                  top: '20%',
                  bottom: '20%',
                  width: 3,
                  borderRadius: 2,
                  background: folder.color,
                  pointerEvents: 'none',
                }} />
              )}
              <motion.span 
                variants={{
                  hover: { scale: 1.2, rotate: [0, -5, 5, 0], transition: SIDEBAR_ROW_ICON_TRANSITION }
                }}
                style={{ 
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 2,
                  pointerEvents: 'none',
                }}
              >
                <FolderIcon name={folder.icon} color={folder.color} size={15} />
              </motion.span>
              <span className="truncate" style={{ 
                flex: 1,
                textShadow: isTarget ? `0 0 4px ${folder.color}aa` : 'none',
                pointerEvents: 'none',
              }}>{folder.name}</span>
              <span style={{
                fontSize: 'calc(11px * var(--ui-scale))',
                background: isSelected
                  ? 'color-mix(in srgb, var(--accent) 28%, transparent)'
                  : `color-mix(in srgb, ${folder.color}22 var(--badge-color-share, 100%), var(--bg-surface))`,
                color: isSelected ? 'var(--accent-light)' : 'var(--folder-count-text, #fff)',
                padding: '1px 6px',
                borderRadius: 10,
                marginRight: 6,
                fontWeight: isSelected ? 600 : 400,
                pointerEvents: 'none',
                boxShadow: isSelected
                  ? '0 0 var(--badge-glow-size, 6px) var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.12)'
                  : `0 0 var(--badge-glow-size, 6px) ${folder.color}44, inset 0 1px 0 rgba(255,255,255,0.1)`,
              }}>{allNotes.filter(n => n.folder_id === folder.id).length}</span>
              <ChevronRight size={12} style={{ opacity: isTarget ? 0.8 : 0.4, color: isTarget ? folder.color : undefined, pointerEvents: 'none' }} />
            </motion.button>
          );
        })}

        <Tooltip placement="bottom" label={TRANSLATIONS[language].sidebar.newFolderCtrlShiftN}>
          <button
            className="btn btn-ghost"
            onClick={() => {
              setNewFolderName('');
              setNewFolderIcon('folder');
              const { available } = getAvailableColors();
              setNewFolderColor(available[0] || '#7c3aed');
              setShowNewFolder(true);
            }}
            style={{ width: '100%', justifyContent: 'flex-start', marginTop: 4, fontSize: 'calc(12px * var(--ui-scale))', gap: 8, padding: '7px 10px' }}
          >
            <Plus size={14} />
            {t.sidebar.newFolder}
          </button>
        </Tooltip>
          </>
        )}
      </div>
      </>
      )}

      {/* Bottom actions */}
      <div className="divider" />
      <div style={{ padding: '8px', display: 'flex', gap: 6, justifyContent: 'space-between', flexDirection: rail ? 'column' : 'row' }}>
        <Tooltip placement="top" label={TRANSLATIONS[language].sidebar.recentNotes}>
          <button
            ref={recentBtnRef}
            className="btn btn-ghost"
            onClick={(e) => { e.stopPropagation(); setShowRecent(prev => !prev); setClearConfirm(false); }}
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              fontSize: 'calc(12px * var(--ui-scale))',
              padding: '7px 8px',
              ...(showRecent ? {
                background: 'var(--accent-dim)',
                borderColor: 'var(--accent)',
                color: 'var(--accent-light)',
                boxShadow: '0 0 8px var(--accent-glow)',
              } : null),
            }}
          >
            <Clock size={14} />
            {!rail && <span>{TRANSLATIONS[language].noteList.recent}</span>}
          </button>
        </Tooltip>
        <Tooltip placement="top" label={TRANSLATIONS[language].sidebar.lockApplication}>
          <button
            className="btn btn-ghost"
            onClick={onLock}
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              fontSize: 'calc(12px * var(--ui-scale))',
              padding: '7px 8px',
            }}
          >
            <Lock size={14} />
            {!rail && <span>{TRANSLATIONS[language].sidebar.lock}</span>}
          </button>
        </Tooltip>
        {rail && (
          <Tooltip
            placement="top"
            label={TRANSLATIONS[language].sidebar.expandLeftSidebar}
          >
            <button
              type="button"
              className="btn btn-ghost"
              aria-label={TRANSLATIONS[language].sidebar.expandLeftSidebar}
              onClick={onToggleRail}
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '7px 8px',
              }}
            >
              <PanelLeftOpen size={14} />
            </button>
          </Tooltip>
        )}
      </div>

      {/* Drop-up recientes */}
      {showRecent && recentBtnRef.current && recentMenuLayout && createPortal(
        <div
          ref={recentMenuRef}
          className="glass-effect"
          style={{
            position: 'fixed',
            left: recentMenuLayout.left,
            top: recentMenuLayout.top,
            bottom: recentMenuLayout.bottom,
            width: recentMenuLayout.width,
            height: Math.min(500, recentMenuLayout.maxHeight),
            maxHeight: recentMenuLayout.maxHeight,
            boxSizing: 'border-box',
            overflow: 'hidden',
            background: 'var(--bg-modal)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)',
            padding: 8,
            boxShadow: 'var(--shadow-elevated, 0 -8px 24px rgba(0,0,0,0.4))',
            zIndex: 100000,
            display: 'flex',
            flexDirection: 'column',
            gap: 3,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 6px 6px 10px', flexShrink: 0 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: 0.5 }}>
              {t.sidebar.recentTitle}
            </span>
            <Tooltip placement="left" label={TRANSLATIONS[language].lockScreen.close}>
            <button
              onClick={() => { setShowRecent(false); setClearConfirm(false); }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; (e.currentTarget as HTMLElement).style.color = 'var(--text-primary)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; (e.currentTarget as HTMLElement).style.color = 'var(--text-muted)'; }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 26,
                height: 26,
                background: 'transparent',
                color: 'var(--text-muted)',
                border: 'none',
                borderRadius: 6,
                cursor: 'pointer',
                transition: 'background 0.12s, color 0.12s',
              }}
            >
              <X size={15} />
            </button>
            </Tooltip>
          </div>

          {/* Pestañas arriba: Editadas / Abiertas / Creadas */}
          <div style={{ display: 'flex', gap: 4, margin: '2px 0 8px', flexShrink: 0 }}>
            {recentTabs.map(tab => {
              const active = recentTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setRecentTab(tab.id)}
                  onMouseEnter={e => { if (!active) (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
                  onMouseLeave={e => { if (!active) (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
                  style={{
                    flex: 1,
                    padding: '6px 4px',
                    fontSize: 12.5,
                    fontWeight: active ? 600 : 500,
                    background: active ? 'var(--accent-dim)' : 'transparent',
                    color: active ? 'var(--text-accent)' : 'var(--text-secondary)',
                    border: '1px solid ' + (active ? 'var(--accent)' : 'var(--border)'),
                    borderRadius: 6,
                    cursor: 'pointer',
                    transition: 'background 0.12s, color 0.12s, border-color 0.12s',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Lista compacta para mostrar hasta 10 notas */}
          <div
            ref={recentListRef}
            style={{
              flex: '1 1 0',
              minHeight: 0,
              overflowY: 'auto',
              overscrollBehavior: 'contain',
              scrollbarGutter: 'stable',
              display: 'flex',
              flexDirection: 'column',
              gap: 1,
            }}
          >
            {recentForTab.length === 0 ? (
              <div style={{ margin: 'auto', fontSize: 13, color: 'var(--text-muted)', padding: '20px 10px', textAlign: 'center' }}>
                {t.noteList.noNotes}
              </div>
            ) : (
              recentForTab.map(({ note, ts }, i) => {
                const parentFolder = note.folder_id ? folders.find(f => f.id === note.folder_id) : null;
                return (
                <div key={note.id}>
                  {i > 0 && <div style={{ height: 1, background: 'var(--border)', margin: '1px 0' }} />}
                  <Tooltip
                    placement="right"
                    delay={400}
                    label={note.preview ? (
                      <span style={{
                        whiteSpace: 'normal', maxWidth: 250, textAlign: 'left',
                        fontWeight: 400, fontSize: 12, lineHeight: 1.5,
                        display: '-webkit-box', WebkitLineClamp: 5, WebkitBoxOrient: 'vertical',
                        overflow: 'hidden', wordBreak: 'break-word',
                      }}>
                        {note.preview.slice(0, 220)}
                      </span>
                    ) : ''}
                  >
                  <button
                    onClick={() => { onSelectNote(note.id); setShowRecent(false); }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      gap: 1,
                      padding: '4px 10px',
                      background: 'transparent',
                      color: 'var(--text-primary)',
                      border: 'none',
                      borderRadius: 6,
                      cursor: 'pointer',
                      textAlign: 'left',
                      width: '100%',
                    }}
                  >
                    <span style={{
                      fontSize: 11.5,
                      fontWeight: 600,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      width: '100%',
                    }}>
                      {note.title || t.noteList.unnamedNote}
                    </span>
                    <span style={{
                      fontSize: 10.5, color: 'var(--text-muted)',
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      width: '100%',
                    }}>
                      {timeAgo(ts, language)}
                      {parentFolder ? ` · ${parentFolder.name}` : ''}
                    </span>
                  </button>
                  </Tooltip>
                </div>
                );
              })
            )}
          </div>

          {/* Limpiar historial (con confirmación inline) */}
          {clearConfirm ? (
            <div style={{ marginTop: 4, padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 8, background: 'var(--bg-hover)', borderRadius: 6, flexShrink: 0 }}>
              <span style={{ fontSize: 13, color: 'var(--text-primary)', lineHeight: 1.5, textAlign: 'center' }}>
                {TRANSLATIONS[language].sidebar.clearTheRecentNotesHistory}
              </span>
              <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                <button
                  onClick={() => setClearConfirm(false)}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-surface)'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
                  style={{
                    flex: 1, padding: '6px 10px', fontSize: 13,
                    background: 'transparent', color: 'var(--text-secondary)',
                    border: '1px solid var(--border)', borderRadius: 6, cursor: 'pointer',
                  }}
                >
                  {TRANSLATIONS[language].general.cancel}
                </button>
                <button
                  onClick={() => { onClearRecent?.(); setClearConfirm(false); setShowRecent(false); }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--danger)'; (e.currentTarget as HTMLElement).style.color = 'var(--danger-fill-text)'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; (e.currentTarget as HTMLElement).style.color = 'var(--danger)'; }}
                  style={{
                    flex: 1, padding: '6px 10px', fontSize: 13, fontWeight: 600,
                    background: 'transparent', color: 'var(--danger)',
                    border: '1px solid var(--danger)', borderRadius: 6, cursor: 'pointer',
                  }}
                >
                  {TRANSLATIONS[language].sidebar.clear}
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setClearConfirm(true)}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; (e.currentTarget as HTMLElement).style.color = 'var(--danger)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; (e.currentTarget as HTMLElement).style.color = 'var(--text-muted)'; }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                marginTop: 4,
                padding: '8px',
                fontSize: 13.5,
                background: 'transparent',
                color: 'var(--text-muted)',
                border: 'none',
                borderRadius: 6,
                cursor: 'pointer',
                width: '100%',
                flexShrink: 0,
                transition: 'background 0.12s, color 0.12s',
              }}
            >
              <BrushCleaning size={14} />
              {t.sidebar.clearHistory}
            </button>
          )}
        </div>,
        document.body
      )}

      {/* Context Menu */}
      {contextMenu && createPortal(
        <div
          ref={contextMenuRef}
          onClick={e => e.stopPropagation()}
          style={{
            position: 'fixed',
            top: contextMenu.y,
            left: contextMenu.x,
            background: 'var(--bg-modal)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)',
            padding: 6,
            zIndex: 99999,
            minWidth: 160,
            boxShadow: 'var(--shadow-elevated, 0 8px 32px rgba(0,0,0,0.5))',
          }}
        >
          <button
            className="btn btn-ghost"
            style={{ width: '100%', justifyContent: 'flex-start', fontSize: 'calc(12px * var(--ui-scale))', padding: '6px 10px', gap: 8 }}
            onClick={() => {
              setEditingFolder(contextMenu.folder);
              setContextMenu(null);
            }}
          >
            <Pencil size={13} style={{ flexShrink: 0 }} />
            <span>{TRANSLATIONS[language].sidebar.context.edit}</span>
          </button>
          <button
            className="btn btn-ghost"
            style={{ width: '100%', justifyContent: 'flex-start', fontSize: 'calc(12px * var(--ui-scale))', padding: '6px 10px', gap: 8, marginTop: 2 }}
            onClick={() => {
              setFolderToDelete(contextMenu.folder);
              setContextMenu(null);
            }}
          >
            <Trash2 size={13} color="var(--danger)" style={{ color: 'var(--danger)', flexShrink: 0 }} />
            <span>{TRANSLATIONS[language].sidebar.context.delete}</span>
          </button>
        </div>,
        document.body
      )}

      {/* Modal Nueva carpeta */}
      {showNewFolder && createPortal(
        <div style={{
          position: 'fixed', inset: 0, background: 'var(--overlay-bg, rgba(5, 5, 8, 0.7))',
          backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999,
        }} onClick={() => setShowNewFolder(false)}>
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: 'var(--bg-modal)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-lg)',
              padding: 28,
              width: 540,
              maxWidth: 'calc(100vw - 32px)',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
              boxShadow: 'var(--shadow-elevated, 0 20px 50px rgba(0, 0, 0, 0.6), 0 0 20px var(--accent-glow))',
            }}
          >
            <h3 style={{ fontSize: 'calc(16px * var(--ui-scale))', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
              {t.sidebar.newFolder}
            </h3>

            <input
              ref={newFolderInputRef}
              type="text"
              value={newFolderName}
              onChange={e => setNewFolderName(e.target.value)}
              placeholder={t.sidebar.folderName}
              className="input"
              autoFocus
              onContextMenu={inputMenu.onContextMenu}
            />

            <label style={{ fontSize: 'calc(13px * var(--ui-scale))', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {TRANSLATIONS[language].sidebar.selectAnIcon}
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 6 }}>
              {FOLDER_ICONS.map(icon => {
                const isSelected = newFolderIcon === icon;
                return (
                  <button
                    key={icon}
                    type="button"
                    onClick={() => setNewFolderIcon(icon)}
                    style={{
                      border: isSelected ? '2px solid var(--accent)' : '1px solid var(--border)',
                      background: 'var(--bg-input)',
                      borderRadius: 6,
                      padding: '6px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      aspectRatio: '1',
                    }}
                  >
                    <FolderIcon name={icon} color={isSelected ? 'var(--accent)' : 'var(--text-secondary)'} size={16} />
                  </button>
                );
              })}
            </div>

            <label style={{ fontSize: 'calc(13px * var(--ui-scale))', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {TRANSLATIONS[language].sidebar.assignAUniqueFolderColor}
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 6 }}>
              {FOLDER_COLORS.map((c, i) => {
                const { usedColors } = getAvailableColors();
                const isUsed = usedColors.has(c);
                const isSelected = newFolderColor === c;
                return (
                  <button
                    key={`${c}-${i}`}
                    type="button"
                    onClick={() => !isUsed || isSelected ? setNewFolderColor(c) : null}
                    disabled={isUsed && !isSelected}
                    style={{
                      width: 24,
                      height: 24,
                      padding: 0,
                      borderRadius: '50%',
                      background: c,
                      border: isSelected ? '3px solid white' : '2px solid transparent',
                      cursor: isUsed && !isSelected ? 'not-allowed' : 'pointer',
                      boxShadow: isSelected ? `0 0 8px ${c}` : 'none',
                      boxSizing: 'border-box',
                      flexShrink: 0,
                      opacity: isUsed && !isSelected ? 0.4 : 1,
                      position: 'relative',
                    }}
                    title={isUsed && !isSelected ? (TRANSLATIONS[language].sidebar.colorInUse) : ''}
                  >
                    {isUsed && !isSelected && (
                      <span style={{
                        position: 'absolute',
                        top: -5,
                        right: -5,
                        width: 12,
                        height: 12,
                        background: 'var(--danger)',
                        borderRadius: '50%',
                        fontSize: '8px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--danger-fill-text)',
                      }}>✓</span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="modal-actions">
              <button type="button" className="modal-action-btn is-cancel" onClick={() => setShowNewFolder(false)}>
                {t.general.cancel}
                <KeyHint>Esc</KeyHint>
              </button>
              <button type="button" className="modal-action-btn is-save" onClick={handleCreateFolder}>
                {t.sidebar.create}
                <EnterGlyph />
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal Editar carpeta */}
      {editingFolder && createPortal(
        <div style={{
          position: 'fixed', inset: 0, background: 'var(--overlay-bg, rgba(5, 5, 8, 0.7))',
          backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999,
        }} onClick={() => setEditingFolder(null)}>
          <div
            onClick={e => e.stopPropagation()}
            style={{
            background: 'var(--bg-modal)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)',
            padding: 28,
            width: 540,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            boxShadow: 'var(--shadow-elevated, 0 20px 50px rgba(0, 0, 0, 0.6), 0 0 20px var(--accent-glow))',
          }}>
            <h3 style={{ fontSize: 'calc(16px * var(--ui-scale))', fontWeight: 600, color: 'var(--text-primary)' }}>{t.sidebar.context.edit}</h3>

            <input
              type="text"
              value={editingFolder.name}
              onChange={e => setEditingFolder({ ...editingFolder, name: e.target.value })}
              className="input"
              autoFocus
              onContextMenu={inputMenu.onContextMenu}
            />

            <label style={{ fontSize: 'calc(13px * var(--ui-scale))', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {TRANSLATIONS[language].sidebar.selectAnIcon}
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 6 }}>
              {FOLDER_ICONS.map(icon => {
                const isSelected = editingFolder.icon === icon;
                return (
                  <button
                    key={icon}
                    type="button"
                    onClick={() => setEditingFolder({ ...editingFolder, icon })}
                    style={{
                      border: isSelected ? '2px solid var(--accent)' : '1px solid var(--border)',
                      background: 'var(--bg-input)',
                      borderRadius: 6,
                      padding: '6px',
                      cursor: 'pointer',
                      opacity: 1,
                      position: 'relative',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      aspectRatio: '1',
                    }}
                  >
                    <FolderIcon name={icon} color={isSelected ? 'var(--accent)' : 'var(--text-secondary)'} size={16} />
                  </button>
                );
              })}
            </div>

            <label style={{ fontSize: 'calc(13px * var(--ui-scale))', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {TRANSLATIONS[language].sidebar.assignAUniqueFolderColor}
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 6 }}>
              {FOLDER_COLORS.map((c, i) => {
                const { usedColors } = getAvailableColors(editingFolder.id);
                const isUsed = usedColors.has(c);
                const isSelected = editingFolder.color === c;
                return (
                  <button
                    key={`${c}-${i}`}
                    type="button"
                    onClick={() => !isUsed || isSelected ? setEditingFolder({ ...editingFolder, color: c }) : null}
                    disabled={isUsed && !isSelected}
                    style={{
                      width: 24,
                      height: 24,
                      padding: 0,
                      borderRadius: '50%',
                      background: c,
                      border: isSelected ? '3px solid white' : '2px solid transparent',
                      cursor: isUsed && !isSelected ? 'not-allowed' : 'pointer',
                      boxShadow: isSelected ? `0 0 8px ${c}` : 'none',
                      boxSizing: 'border-box',
                      flexShrink: 0,
                      opacity: isUsed && !isSelected ? 0.4 : 1,
                      position: 'relative',
                    }}
                    title={isUsed && !isSelected ? TRANSLATIONS[language].sidebar.colorInUse : ''}
                  >
                    {isUsed && !isSelected && (
                      <span style={{
                        position: 'absolute',
                        top: -5,
                        right: -5,
                        width: 12,
                        height: 12,
                        background: 'var(--danger)',
                        borderRadius: '50%',
                        fontSize: '8px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--danger-fill-text)',
                      }}>✓</span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="modal-actions">
              <button type="button" className="modal-action-btn is-cancel" onClick={() => setEditingFolder(null)}>
                {t.general.cancel}
                <KeyHint>Esc</KeyHint>
              </button>
              <button type="button" className="modal-action-btn is-save" onClick={handleSaveEdit}>
                {t.general.save}
                <EnterGlyph />
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Custom delete folder confirmation dialog */}
      {folderToDelete && createPortal(
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'var(--overlay-bg, rgba(5, 5, 8, 0.72))',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 99999,
        }}>
          <motion.div
            {...modalCardMotion}
            className="glass-effect"
            style={{
              width: 'calc(400px * var(--ui-scale))',
              background: 'rgba(var(--dialog-rgb, 15, 15, 22), 0.95)',
              border: '1px solid rgba(var(--danger-rgb, 239, 68, 68), 0.3)',
              borderRadius: 'var(--radius-lg)',
              padding: '24px 28px',
              boxShadow: 'var(--shadow-elevated, 0 20px 50px rgba(0,0,0,0.6), 0 0 30px rgba(var(--danger-rgb, 239, 68, 68), 0.05))',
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
                background: 'rgba(var(--danger-rgb, 239, 68, 68), 0.1)',
                border: '1px solid rgba(var(--danger-rgb, 239, 68, 68), 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}>
                <Trash2 size={24} style={{ color: 'var(--danger)', filter: 'drop-shadow(0 0 6px rgba(var(--danger-rgb, 239, 68, 68), 0.6))' }} />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <h3 style={{
                  fontSize: 'calc(16px * var(--ui-scale))',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  margin: 0,
                  letterSpacing: '-0.01em',
                }}>
                  {TRANSLATIONS[language].sidebar.deleteFolder}
                </h3>
                <p style={{
                  fontSize: 'calc(13px * var(--ui-scale))',
                  color: 'var(--text-secondary)',
                  margin: '6px 0 0 0',
                  lineHeight: 1.4,
                }}>
                  {t.sidebar.context.deleteConfirm.replace('{name}', folderToDelete.name)}
                </p>
              </div>
            </div>

            <div className="modal-actions">
              <button type="button" className="modal-action-btn is-cancel" onClick={() => setFolderToDelete(null)}>
                {t.general.cancel}
                <KeyHint>Esc</KeyHint>
              </button>
              <button
                type="button"
                className="modal-action-btn is-danger"
                onClick={() => {
                  onDeleteFolder(folderToDelete.id);
                  setFolderToDelete(null);
                }}
              >
                {TRANSLATIONS[language].general.delete}
                <EnterGlyph />
              </button>
            </div>
          </motion.div>
        </div>,
        document.body
      )}

      {notesToTrash && <ConfirmDialog
        language={language}
        title={notesToTrash.length === 1
          ? (TRANSLATIONS[language].noteList.moveThisNoteToTheTrash)
          : (fill(TRANSLATIONS[language].noteList.moveLengthNotesToTheTrash, { length: notesToTrash.length }))}
        message={TRANSLATIONS[language].sidebar.youCanRestoreTheNotesFromTheTrash}
        confirm
        confirmLabel={t.noteList.moveToTrash}
        onResolve={resolveTrashDrop}
      />}
      {inputMenu.menu}
    </div>
  );
}
