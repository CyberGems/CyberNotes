import { lazy, Suspense, useEffect, useRef, useCallback, useState, useLayoutEffect, useMemo, useId, Fragment, type CSSProperties, type PointerEvent as ReactPointerEvent, type DragEvent as ReactDragEvent } from 'react';
import { createPortal } from 'react-dom';
import { useInputContextMenu } from '../hooks/useInputContextMenu';
import { useExclusiveMenu } from '../hooks/useExclusiveMenu';
import { motion, AnimatePresence } from 'motion/react';
import { useEditor, useEditorState, EditorContent, Editor, BubbleMenu, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { NodeSelection, TextSelection, type Selection } from '@tiptap/pm/state';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { Instance as TippyInstance } from 'tippy.js';
import { Node as TiptapNode, type CommandProps } from '@tiptap/core';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import Underline from '@tiptap/extension-underline';
import Highlight from '@tiptap/extension-highlight';
import TextStyle from '@tiptap/extension-text-style';
import TextAlign from '@tiptap/extension-text-align';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import { Table as TableIcon } from 'lucide-react';
import { Note, Folder, type NoteRevision } from '../types';
import { Language, TRANSLATIONS, fill, intlLocale } from '../languages';
import { EDITOR_FONTS, DEFAULT_EDITOR_FONT, type EditorFontId } from '../fonts';
import { playSynthSound } from '../utils/audio';
import { changedNotifiedLockKeys, type LockKeyId } from '../../shared/toast';
import { extractPreview, extractThumb, clampNoteTitle, NOTE_TITLE_MAX_LENGTH } from '../utils/notes';
import { tabHydrationStart, tabHydrationEnd } from '../utils/tabPerf';
import { TAB_HOVER_REVEAL_MS, computeClippedTabScrollDelta, computeTabMarqueeDuration } from '../utils/tabBarScroll';
import { loadEditorContent } from '../utils/editorContent';
import { ImageCaret } from '../utils/imageCaret';
import { cutSelectedImage } from '../utils/editorClipboard';
import { removeSelectedImage } from '../utils/editorImages';
import { createMinimapMirror, getMinimapGeometry } from '../utils/minimap';
import { layoutToolbar } from '../utils/balanceToolbar';
import { restoreFocusWithoutTooltip } from '../utils/focusModality';
import { getLastPointerPosition, getLastPointerTarget } from '../utils/pointerState';
import Tooltip from './Tooltip';
import EditorEmptyState from './EditorEmptyState';
import CustomSelect from './CustomSelect';
import { EnterGlyph, KeyHint, modalCardMotion, modalOverlayMotion, modalOverlayStyle, useModalKeys, useDialogFocusTrap } from './ModalActions';
import {
  Bold, Italic, Underline as UnderlineIcon, Strikethrough,
  Heading1, Heading2, List, ListOrdered, Link as LinkIcon,
  Image as ImageIcon, Highlighter, Quote, Minus, Code,
  ChevronLeft, ChevronRight, Plus, Star, AlignLeft, AlignCenter, AlignRight, Braces, PanelLeft,
  Undo, Redo, Save, Upload, FileDown, FileText, Printer, Globe, X, ExternalLink, Pencil, Unlink, Scissors, Copy, Clipboard,
   CheckSquare, Trash2, RemoveFormatting, BookPlus, AppWindow, RotateCcw, FolderInput, Check,
    ArrowRight, ArrowLeft, ArrowUp, ArrowDown, ALargeSmall, AlignJustify, MoreHorizontal, Type,
    Eye, EyeOff, History, CaseUpper, PanelTop, Search, Replace, Play, MonitorPlay, Languages, Info, Sigma, Smile,
    type LucideIcon,
  } from 'lucide-react';
import FolderIcon, { FILTER_COLORS } from './FolderIcon';
import { CopyableBlockquote, CopyableCodeBlock } from './CopyableBlocks';

const EmojiPickerModal = lazy(() => import('./EmojiPickerModal'));
const VersionHistoryModal = lazy(() => import('./VersionHistoryModal'));
const CharacterMapModal = lazy(() => import('./CharacterMapModal'));

export interface NoteExportActions {
  markdown: () => void;
  html: () => void;
  pdf: () => Promise<void>;
  text: () => void;
  print: () => Promise<void>;
}

/** Acciones de la barra de nota para hotkeys y el menú Nota actual. */
export interface NoteActionHandlers {
  manualSave: () => void;
  requestDelete: () => void;
  toggleFavorite: () => void;
  toggleSticky: () => void;
  toggleRaw: () => void;
  cycleLayout: () => void;
  showHistory: () => void;
  /** Returns keyboard focus to the editor without opening a tooltip. */
  focusEditor: () => boolean;
}

type NoteSaveStatus = 'saved' | 'pending' | 'saving' | 'error';

interface Props {
  language: Language;
  note: Note | null;
  readOnly?: boolean;
  /** Cargando content de otra nota: no mostrar bienvenida; overlay / preloader. */
  isNoteLoading?: boolean;
  onSave: (note: Note) => void | Promise<void>;
  onCreateNote: () => void;
  layoutMode: number;
  onToggleLayout: () => void;
  showLineCounter?: boolean;
  showKeyboardIndicators?: boolean;
  showLineGutter?: boolean;
  onShowLineGutterChange?: (v: boolean) => void;
  /** Guías ↳ en el gutter para renglones de continuación (default on). */
  showWrapGuides?: boolean;
  onShowWrapGuidesChange?: (v: boolean) => void;
  showWordCounter?: boolean;
  /** Barra flotante ante selección de texto (default on). */
  showFloatingToolbar?: boolean;
  showImageToolbar?: boolean;
  showTableToolbar?: boolean;
  /** Ids de botones ocultos hacia el menú "Más" (persistido en Ajustes). */
  hiddenToolbarIds?: string[];
  onHiddenToolbarIdsChange?: (ids: string[]) => void;
  autosaveEnabled?: boolean;
  autoUnlockCapsLock?: boolean;
  autoUnlockCapsLockTimeout?: number;
  onAutoUnlockCapsLockChange?: (v: boolean) => void;
  capsLockSound?: string;
  capsLockSoundEnabled?: boolean;
  capsLockSoundScope?: string;
  /** Lock keys enabled in the toast; the shared sound plays for these keys. */
  notifiedLockKeys?: LockKeyId[];
  /** Estado Caps Lock → TitleBar (indicador visible) */
  onCapsStatusChange?: (status: { active: boolean; timeLeft: number }) => void;
  uiScale?: number;
  onScaleChange?: (scale: number) => void;
  openNoteIds?: string[];
  notes?: Note[];
  folders?: Folder[];
  onSelectNote?: (id: string) => void;
  showBackButton?: boolean;
  onBack?: () => void;
  onCloseTab?: (id: string) => void;
  onMoveNote?: (noteId: string, folderId: string | null) => void | Promise<void>;
  onCloseOtherTabs?: (keepId: string) => void;
  onDuplicateNote?: (id: string) => void;
  onRequestDeleteNote?: (id: string) => void;
  onCloseTabsToRight?: (fromId: string) => void;
  onCloseAllTabs?: () => void;
  onReopenClosedTab?: () => void;
  canReopenClosedTab?: boolean;
  onReorderTabs?: (fromId: string, toId: string, edge: 'before' | 'after') => void;
  onRegisterExportActions?: (actions: NoteExportActions | null) => void;
  onRegisterNoteActions?: (actions: NoteActionHandlers | null) => void;
  draftCache?: Record<string, { title: string; content: string }>;
  onEditDraft?: (id: string, title: string, content: string) => void | Promise<void>;
  onDiscardDraft?: (id: string) => void;
  onRegisterDraftFlush?: (flush: (() => Promise<boolean>) | null) => void;
  draftRecoveryNonce?: number;
  tabsWidthMode?: 'normal' | 'wide';
  /** Scroll long tab titles on hover (default on). */
  tabsMarqueeEnabled?: boolean;
  editorFontId?: EditorFontId;
  showMinimap?: boolean;
  onShowMinimapChange?: (v: boolean) => void;
  openStickyIds?: string[];
  focusTitleNoteId?: string | null;
  onClearFocusTitle?: () => void;
}

// Extensión personalizada para imagen con soporte de tamaño y alineación (en línea, estilo Word)
const CustomImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: '100%',
        renderHTML: attributes => ({
          style: `width: ${attributes.width}; height: auto; display: inline-block; vertical-align: bottom; max-width: 100%; box-sizing: border-box; margin: 0;`,
        }),
        parseHTML: element => element.style.width || '100%',
      },
      align: {
        default: 'center',
        renderHTML: attributes => ({
          'data-align': attributes.align,
        }),
        parseHTML: element => element.getAttribute('data-align') || 'center',
      },
    };
  },
});

/**
 * Marca combinada de tamaño + familia por selección, estilo Word (spans con
 * font-size / font-family). Un solo `TextStyle` extendido: registrar dos
 * extensiones con el mismo nombre 'textStyle' duplicaba el mark y TipTap
 * avisaba `Duplicate extension names found: ['textStyle']`.
 * Se persiste sola en el HTML y el minimapa la hereda al clonar el DOM.
 */
export const CustomTextStyle = TextStyle.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      fontSize: {
        default: null,
        parseHTML: (element) => (element as HTMLElement).style.fontSize || null,
        renderHTML: (attributes) => {
          if (!attributes.fontSize) return {};
          return { style: `font-size: ${attributes.fontSize}` };
        },
      },
      fontFamily: {
        default: null,
        parseHTML: (element) => (element as HTMLElement).style.fontFamily || null,
        renderHTML: (attributes) => {
          if (!attributes.fontFamily) return {};
          return { style: `font-family: ${attributes.fontFamily}` };
        },
      },
    };
  },
  addCommands() {
    return {
      ...this.parent?.(),
      setFontSize:
        (fontSize: string) =>
        ({ chain }) =>
          chain().setMark('textStyle', { fontSize }).run(),
      unsetFontSize:
        () =>
        ({ chain }) =>
          chain().setMark('textStyle', { fontSize: null }).removeEmptyTextStyle().run(),
      setFontFamily:
        (fontFamily: string) =>
        ({ chain }) =>
          chain().setMark('textStyle', { fontFamily }).run(),
      unsetFontFamily:
        () =>
        ({ chain }) =>
          chain().setMark('textStyle', { fontFamily: null }).removeEmptyTextStyle().run(),
    };
  },
});

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    fontSize: {
      setFontSize: (fontSize: string) => ReturnType;
      unsetFontSize: () => ReturnType;
    };
    fontFamily: {
      setFontFamily: (fontFamily: string) => ReturnType;
      unsetFontFamily: () => ReturnType;
    };
  }
}

/** Position of the selected table, including selections inside its cells. */
function selectedTablePosition(editor: Editor): number | null {
  const selection = editor.state.selection;
  if (selection instanceof NodeSelection && selection.node.type.name === 'table') return selection.from;
  for (let depth = selection.$from.depth; depth > 0; depth--) {
    if (selection.$from.node(depth).type.name === 'table') return selection.$from.before(depth);
  }
  return null;
}

/**
 * ¿La tabla bajo el cursor tiene fila/columna de encabezado? Lee el nodo
 * tabla real para marcar los toggles (ambos pueden estar activos a la vez).
 */
function tableHeaderState(editor: Editor | null): { row: boolean; col: boolean } | null {
  try {
    if (!editor) return null;
    const { $from } = editor.state.selection;
    for (let d = $from.depth; d > 0; d--) {
      const node = $from.node(d);
      if (node.type.name !== 'table') continue;
      let row = true;
      let col = true;
      node.forEach((rowNode, _offset, rowIndex) => {
        rowNode.forEach((cell, _co, cellIndex) => {
          const isHeader = cell.type.name === 'tableHeader';
          if (rowIndex === 0 && !isHeader) row = false;
          if (cellIndex === 0 && !isHeader) col = false;
        });
      });
      return { row, col };
    }
  } catch {
    /* selección no válida */
  }
  return null;
}

function isTableHeaderRow(editor: Editor | null): boolean {
  return tableHeaderState(editor)?.row ?? false;
}

function isTableHeaderColumn(editor: Editor | null): boolean {
  return tableHeaderState(editor)?.col ?? false;
}

/** Rango de coincidencia del buscador en nota. */
export interface FindRange {
  from: number;
  to: number;
}

/**
 * Coincidencias literales (insensible a mayúsculas) recorriendo nodos de
 * texto. Sin regex: los caracteres especiales se buscan tal cual.
 */
export function findRanges(doc: ProseMirrorNode, query: string): FindRange[] {
  const q = (query || '').trim().toLowerCase();
  if (!q || !doc?.descendants) return [];
  const out: FindRange[] = [];
  try {
    doc.descendants((node, pos) => {
      if (!node.isText || !node.text) return;
      const text = node.text.toLowerCase();
      let idx = 0;
      while ((idx = text.indexOf(q, idx)) !== -1) {
        out.push({ from: pos + idx, to: pos + idx + q.length });
        idx += q.length;
      }
    });
  } catch {
    /* doc no válido */
  }
  return out;
}

/** Decorations del buscador: todas tenues, la actual acentuada. */
function buildFindDecos(doc: ProseMirrorNode, query: string, current: number): DecorationSet {
  const ranges = findRanges(doc, query);
  if (ranges.length === 0) return DecorationSet.empty;
  const norm = ((current % ranges.length) + ranges.length) % ranges.length;
  return DecorationSet.create(
    doc,
    ranges.map((r, i) =>
      Decoration.inline(r.from, r.to, { class: i === norm ? 'find-match-current' : 'find-match' }),
    ),
  );
}

/**
 * Agrupa rects de un rango en renglones visuales por solape vertical.
 * Los fragmentos inline (links, negritas, fuentes mixtas) del mismo renglón
 * tienen tops levemente distintos: compararlos por igualdad creaba filas
 * fantasma y marcas donde no hay wrap. Dos rects son el mismo renglón si se
 * solapan al menos un 40% de la altura del menor.
 */
export interface VisualRow {
  top: number;
  bottom: number;
  left: number;
}

export function groupVisualRows(rects: Array<{ top: number; bottom: number; left: number }>): VisualRow[] {
  const rows: VisualRow[] = [];
  for (const r of rects) {
    if (!(r.bottom > r.top)) continue;
    const h = r.bottom - r.top;
    const hit = rows.find(q => {
      const overlap = Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top);
      if (overlap <= 0) return false;
      const qh = q.bottom - q.top;
      return overlap >= Math.min(qh, h) * 0.4;
    });
    if (hit) {
      hit.top = Math.min(hit.top, r.top);
      hit.bottom = Math.max(hit.bottom, r.bottom);
      hit.left = Math.min(hit.left, r.left);
    } else {
      rows.push({ top: r.top, bottom: r.bottom, left: r.left });
    }
  }
  rows.sort((a, b) => a.top - b.top || a.left - b.left);
  return rows;
}

/**
 * Planifica las guías estilo Kate para un bloque con wrap: una flecha → por
 * renglón de continuación y, si hay dos o más, una línea vertical que los
 * conecta. Solo renglones que arrancan al borde del bloque (en texto
 * centrado/derecha se omiten antes que mentir). Coordenadas ya relativas
 * al contenido; `centerY` de cada renglón para las marcas.
 */
export interface WrapGuidePlan {
  marks: number[];
  link: { top: number; height: number } | null;
}

export function planWrapGuides(rows: VisualRow[]): WrapGuidePlan {
  if (rows.length < 2) return { marks: [], link: null };
  const firstLeft = rows[0].left;
  const marks = rows
    .slice(1)
    .filter(row => row.left <= firstLeft + 12)
    .map(row => (row.top + row.bottom) / 2);
  if (marks.length === 0) return { marks, link: null };
  const link = marks.length >= 2
    ? { top: marks[0], height: marks[marks.length - 1] - marks[0] }
    : null;
  return { marks, link };
}

interface LogicalLineUnit {
  node: ProseMirrorNode;
  pos: number;
  segmentIndex?: number;
  segmentStart?: number;
  segmentEnd?: number;
}

const logicalLineUnitsCache = new WeakMap<object, LogicalLineUnit[]>();
const logicalLineIndicesCache = new WeakMap<object, WeakMap<object, Map<number, number[]>>>();

/**
 * El contador y el gutter comparten líneas de texto, saltos explícitos, filas
 * de tabla y bloques atómicos. Las celdas de una fila cuentan juntas. El
 * resultado se guarda por documento inmutable para no recorrerlo al mover el
 * cursor o repintar el gutter durante el scroll.
 */
function collectLogicalLineUnits(doc: ProseMirrorNode): LogicalLineUnit[] {
  const cached = logicalLineUnitsCache.get(doc);
  if (cached) return cached;

  const lines: LogicalLineUnit[] = [];
  const visit = (node: ProseMirrorNode, pos: number) => {
    const tableRole = node.type?.spec?.tableRole;
    if (tableRole === 'row' || node.type?.name === 'tableRow') {
      lines.push({ node, pos });
      return;
    }
    if (node.isTextblock) {
      const isCodeBlock = Boolean(node.type?.spec?.code);
      let segmentStart = 0;
      let segmentIndex = 0;
      let hasExplicitBreak = false;
      const addSegment = (segmentEnd: number) => {
        lines.push({ node, pos, segmentIndex, segmentStart, segmentEnd });
        segmentIndex++;
        segmentStart = segmentEnd;
      };

      node.forEach((child, offset) => {
        if (child.isText) {
          const text = child.text || '';
          for (let i = 0; i < text.length; i++) {
            if (text[i] !== '\n') continue;
            const breakOffset = offset + i;
            addSegment(breakOffset);
            segmentStart = breakOffset + 1;
            hasExplicitBreak = true;
          }
        } else if (child.type?.name === 'hardBreak' || child.type?.spec?.linebreakReplacement) {
          addSegment(offset);
          segmentStart = offset + child.nodeSize;
          hasExplicitBreak = true;
        }
      });

      if (isCodeBlock || hasExplicitBreak) {
        addSegment(node.content.size);
      } else {
        lines.push({ node, pos });
      }
      return;
    }
    if (node.isBlock && (node.isAtom || node.isLeaf)) {
      lines.push({ node, pos });
      return;
    }
    node.forEach((child, offset) => visit(child, pos + 1 + offset));
  };

  doc.forEach((child, offset) => visit(child, offset));
  const byNode = new WeakMap<object, Map<number, number[]>>();
  lines.forEach((line, index) => {
    let byPosition = byNode.get(line.node);
    if (!byPosition) {
      byPosition = new Map();
      byNode.set(line.node, byPosition);
    }
    const indices = byPosition.get(line.pos) ?? [];
    indices.push(index);
    byPosition.set(line.pos, indices);
  });
  logicalLineIndicesCache.set(doc, byNode);
  logicalLineUnitsCache.set(doc, lines);
  return lines;
}

/**
 * Reemplaza un rango conservando las marcas del borde inicial.
 * Devuelve false si el editor no está listo (sin lanzar).
 */
export function replaceRangeInEditor(editor: Editor, from: number, to: number, text: string): boolean {
  if (!editor || editor.view.isDestroyed) return false;
  try {
    const state = editor.state;
    const marks = state.doc.resolve(from).marks();
    const tr = state.tr.replaceWith(from, to, state.schema.text(text, marks));
    editor.view.dispatch(tr);
    return true;
  } catch {
    return false;
  }
}

/**
 * Reemplaza todas las coincidencias de atrás hacia adelante en una sola
 * transacción (un solo paso de undo). Devuelve cuántas reemplazó.
 */
export function replaceAllInEditor(editor: Editor, query: string, replacement: string): number {
  if (!editor || editor.view.isDestroyed || !query.trim()) return 0;
  try {
    const state = editor.state;
    const ranges = findRanges(state.doc, query);
    if (ranges.length === 0) return 0;
    let tr = state.tr;
    for (let i = ranges.length - 1; i >= 0; i--) {
      const r = ranges[i];
      const marks = state.doc.resolve(r.from).marks();
      tr = tr.replaceWith(r.from, r.to, state.schema.text(replacement, marks));
    }
    editor.view.dispatch(tr);
    return ranges.length;
  } catch {
    return 0;
  }
}

/**
 * Videos embebidos (YouTube, Vimeo, Rumble, Dailymotion).
 * La URL del usuario se normaliza al embed de privacidad de cada proveedor.
 */
export type VideoProvider = 'youtube' | 'vimeo' | 'rumble' | 'dailymotion';

export interface ParsedVideo {
  provider: VideoProvider;
  embedUrl: string;
  /** Miniatura directa cuando el proveedor la expone sin API (YouTube, Dailymotion). */
  thumb?: string;
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

export function parseVideoUrl(raw: string): ParsedVideo | null {
  let url: URL;
  try {
    const trimmed = (raw || '').trim();
    if (!trimmed) return null;
    url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const path = url.pathname;

  // YouTube: watch?v=, youtu.be/, embed/, shorts/, live/
  if (host === 'youtube.com' || host === 'youtu.be' || host === 'music.youtube.com' || host === 'm.youtube.com') {
    let id = '';
    if (host === 'youtu.be') {
      id = path.split('/').filter(Boolean)[0] || '';
    } else if (path.startsWith('/embed/') || path.startsWith('/shorts/') || path.startsWith('/live/')) {
      id = path.split('/').filter(Boolean)[1] || '';
    } else {
      id = url.searchParams.get('v') || '';
    }
    if (YOUTUBE_ID.test(id)) {
      return {
        provider: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
        thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      };
    }
    return null;
  }

  // Vimeo: último segmento numérico (lleva ?h= si es privado).
  if (host === 'vimeo.com' || host.endsWith('.vimeo.com')) {
    const segs = path.split('/').filter(Boolean);
    const id = [...segs].reverse().find((s) => /^\d+$/.test(s)) || '';
    if (id) {
      const h = url.searchParams.get('h');
      return { provider: 'vimeo', embedUrl: `https://player.vimeo.com/video/${id}${h ? `?h=${h}` : ''}` };
    }
    return null;
  }

  // Dailymotion: /video/{id}, dai.ly/{id}.
  if (host === 'dailymotion.com' || host === 'dai.ly') {
    const m = path.match(/(?:\/video\/|^\/)([A-Za-z0-9]+)/);
    if (m) {
      return {
        provider: 'dailymotion',
        embedUrl: `https://www.dailymotion.com/embed/video/${m[1]}`,
        thumb: `https://www.dailymotion.com/thumbnail/video/${m[1]}`,
      };
    }
    return null;
  }

  // Rumble: /v{id}-slug.html o /embed/v{id}/.
  if (host === 'rumble.com' || host.endsWith('.rumble.com')) {
    const m = path.match(/\/v([A-Za-z0-9]+)(?:[-/.][^/]*)?$/);
    if (m) {
      return { provider: 'rumble', embedUrl: `https://rumble.com/embed/v${m[1]}/` };
    }
    return null;
  }

  return null;
}

export const VIDEO_PROVIDER_LABEL: Record<VideoProvider, string> = {
  youtube: 'YouTube',
  vimeo: 'Vimeo',
  rumble: 'Rumble',
  dailymotion: 'Dailymotion',
};

function VideoEmbedView(props: NodeViewProps) {
  const [playing, setPlaying] = useState(false);
  const [imgGone, setImgGone] = useState(false);
  const src = (props.node?.attrs?.src as string) || '';
  const provider = (props.node?.attrs?.provider as VideoProvider) || 'youtube';
  const thumb = (props.node?.attrs?.thumb as string) || '';
  const label = VIDEO_PROVIDER_LABEL[provider] || provider;
  return (
    <NodeViewWrapper className="video-embed" data-provider={provider}>
      <div className="video-embed-frame">
        {playing && src ? (
          <iframe
            src={src}
            title={label}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            frameBorder="0"
          />
        ) : (
          <button
            type="button"
            className="video-embed-preview"
            onClick={() => { if (src) setPlaying(true); }}
            aria-label={`${label} (reproducir)`}
          >
            {thumb && !imgGone && (
              <img
                src={thumb}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="video-embed-thumb"
                onError={() => setImgGone(true)}
              />
            )}
            <span className="video-embed-play">
              <Play size={26} fill="currentColor" stroke="none" />
            </span>
            <span className="video-embed-provider">{label}</span>
          </button>
        )}
      </div>
    </NodeViewWrapper>
  );
}

/**
 * Nodo atom de video: persiste src/provider/href y renderiza fachada local
 * (sin peticiones a terceros hasta pulsar reproducir).
 */
export const VideoEmbed = TiptapNode.create({
  name: 'videoEmbed',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      src: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-video-src'),
        renderHTML: (attributes) => (attributes.src ? { 'data-video-src': attributes.src } : {}),
      },
      provider: {
        default: 'youtube',
        parseHTML: (element) => element.getAttribute('data-provider') || 'youtube',
        renderHTML: (attributes) => ({ 'data-provider': attributes.provider || 'youtube' }),
      },
      href: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-video-href'),
        renderHTML: (attributes) => (attributes.href ? { 'data-video-href': attributes.href } : {}),
      },
      thumb: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-video-thumb'),
        renderHTML: (attributes) => (attributes.thumb ? { 'data-video-thumb': attributes.thumb } : {}),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-video-embed]' }];
  },
  renderHTML({ HTMLAttributes }) {
    const provider = (HTMLAttributes['data-provider'] as string) || 'youtube';
    const label = (VIDEO_PROVIDER_LABEL as Record<string, string>)[provider] || provider;
    return [
      'div',
      { 'data-video-embed': '', ...HTMLAttributes },
      ['a', { href: (HTMLAttributes['data-video-href'] as string) || (HTMLAttributes['data-video-src'] as string) || '#' }, `Video: ${label}`],
      ['iframe', { src: (HTMLAttributes['data-video-src'] as string) || '' }],
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(VideoEmbedView);
  },
  addCommands() {
    return {
      setVideoEmbed:
        (attrs: { src: string; provider: string; href: string; thumb?: string }) =>
        ({ chain }: CommandProps) =>
          chain()
            .insertContent({ type: 'videoEmbed', attrs })
            .run(),
    };
  },
});

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    videoEmbed: {
      setVideoEmbed: (attrs: { src: string; provider: string; href: string; thumb?: string }) => ReturnType;
    };
  }
}

/** Friendly names for the most common dictionary codes. */
const SPELL_LANG_KEYS: Record<string, keyof typeof TRANSLATIONS.en.editor.spellLanguages> = {
  'es': 'spanish',
  'es-es': 'spanishSpain',
  'es-mx': 'spanishMexico',
  'es-cr': 'spanishCostaRica',
  'en': 'english',
  'en-us': 'englishUS',
  'en-gb': 'englishUK',
  'fr': 'french',
  'de': 'german',
  'it': 'italian',
  'pt': 'portuguese',
  'pt-br': 'portugueseBrazil',
  'nl': 'dutch',
  'ru': 'russian',
  'pl': 'polish',
  'ca': 'catalan',
};

const spellDisplayNamesByLocale: Record<string, Intl.DisplayNames | null> = {};

function spellLangName(code: string, language: Language): string {
  // Curated names first for the common dictionaries.
  const hit = SPELL_LANG_KEYS[code.toLowerCase()];
  if (hit) return TRANSLATIONS[language].editor.spellLanguages[hit];
  // Chromium reports ~150 languages; Intl.DisplayNames names them all in the
  // UI language instead of growing a hand-written map ("sk" -> "Slovak").
  try {
    const locale = intlLocale(language);
    const dict = (spellDisplayNamesByLocale[locale] ??= new Intl.DisplayNames([locale], { type: 'language' }));
    const parts = code.split('-');
    const tag = parts.length > 1
      ? `${parts[0].toLowerCase()}-${parts.slice(1).join('-').toUpperCase()}`
      : code.toLowerCase();
    const name = dict.of(tag);
    if (name && name.toLowerCase() !== tag.toLowerCase()) {
      // Some languages tag the value as a common noun and return it lowercase,
      // while English already titles it. Capitalizing the first letter matches
      // the curated names above and is a no-op for words already capitalized.
      return name.charAt(0).toUpperCase() + name.slice(1);
    }
  } catch {
    /* código no válido: respaldo de abajo */
  }
  return code.toUpperCase();
}

/** Selector de diccionarios del corrector (varios a la vez + interruptor). */
export function SpellCheckSelect({ language }: { language: Language }) {
  const [open, setOpen] = useState(false);
  const [spell, setSpell] = useState<{ available: string[]; enabled: boolean; languages: string[] } | null>(null);
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  const menuStyle = useWordMenuPosition(open, anchorRef, { dropUp: true, minWidth: 200 });
  // Precarga al montar para que el badge muestre los idiomas activos sin
  // tener que abrir el menú primero.
  useEffect(() => {
    if (spell) return;
    window.cyberNotesAPI
      ?.getSpellState?.()
      .then((res) => {
        if (res?.ok) {
          setSpell({
            available: res.available || [],
            enabled: res.enabled !== false,
            languages: res.languages || [],
          });
        }
      })
      .catch(() => {});
  }, [spell]);
  if (!window.cyberNotesAPI?.getSpellState) return null;
  const short = !spell
    ? '…'
    : !spell.enabled
      ? 'OFF'
      : spell.languages.map((c) => c.split('-')[0].toUpperCase()).join('·') || '—';
  const apply = (patch: { enabled?: boolean; languages?: string[] }) => {
    window.cyberNotesAPI
      ?.setSpellState?.(patch)
      .then((res) => {
        if (res?.ok) {
          setSpell({
            available: res.available || [],
            enabled: res.enabled !== false,
            languages: res.languages || [],
          });
        }
      })
      .catch(() => {});
  };
  const toggleLang = (code: string) => {
    if (!spell) return;
    const next = spell.languages.includes(code)
      ? spell.languages.filter((c) => c !== code)
      : [...spell.languages, code];
    if (next.length === 0) return;
    apply({ languages: next });
  };
  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      <Tooltip label={TRANSLATIONS[language].editor.spellChecker} placement="top">
        <button
          ref={anchorRef}
          type="button"
          className="kb-badge"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setOpen((v) => !v)}
          aria-label={TRANSLATIONS[language].editor.spellChecker}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            padding: '2px 6px',
            borderRadius: 999,
            border: `1px solid ${spell && spell.enabled ? 'var(--accent)' : 'var(--border)'}`,
            background: spell && spell.enabled ? 'var(--accent-dim)' : 'rgba(255,255,255,0.03)',
            color: spell && spell.enabled ? 'var(--accent-light)' : 'var(--text-muted)',
            fontSize: 9,
            fontWeight: 700,
            letterSpacing: 0.2,
            opacity: spell && spell.enabled ? 1 : 0.72,
            userSelect: 'none',
            cursor: 'pointer',
          }}
        >
          <Languages size={10} style={{ flexShrink: 0 }} />
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>{short}</span>
        </button>
      </Tooltip>
      {open && createPortal(
        <>
          <div
            data-word-menu="true"
            data-word-menu-overlay="true"
            style={{ position: 'fixed', inset: 0, zIndex: WORD_MENU_OVERLAY_Z }}
            onClick={() => setOpen(false)}
          />
          <div data-word-menu="true" style={{ ...wordMenuBoxStyle, ...menuStyle }}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => spell && apply({ enabled: !spell.enabled })}
              className="word-menu-item"
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%',
                padding: '6px 10px', fontSize: 12, fontWeight: 700, borderRadius: 6, cursor: 'pointer',
                border: 'none', textAlign: 'left',
              }}
            >
              <span>{TRANSLATIONS[language].editor.spellChecker2}</span>
              <span className={`custom-switch ${spell?.enabled ? 'active' : ''}`} />
            </button>
            <div style={{ height: 1, background: 'var(--border)', margin: '2px 4px' }} />
            {!spell && (
              <div style={{ padding: '8px 10px', fontSize: 11, color: 'var(--text-muted)', textAlign: 'center' }}>
                {TRANSLATIONS[language].editor.loading}
              </div>
            )}
            {spell?.available.map((code) => {
              const on = spell.languages.includes(code);
              return (
                <button
                  key={code}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => toggleLang(code)}
                  className={`word-menu-item${on ? ' is-active' : ''}`}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                    padding: '6px 10px', fontSize: 12, borderRadius: 6, cursor: 'pointer',
                    border: 'none', textAlign: 'left',
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: 14, height: 14, borderRadius: 4, flexShrink: 0,
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                      border: on ? '1px solid var(--accent)' : '1px solid var(--border)',
                      background: on ? 'var(--accent)' : 'transparent',
                      color: 'var(--text-on-accent)', fontSize: 10, fontWeight: 800,
                    }}
                  >
                    {on ? '✓' : ''}
                  </span>
                  <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {spellLangName(code, language)}
                  </span>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                    {code.toUpperCase()}
                  </span>
                </button>
              );
            })}
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}

const ToolbarBtn = ({
  onClick, active = false, title, children, disabled = false, toolbarId, onToolbarContextMenu, suppressTooltip = false, tooltipSide = 'bottom',
}: {
  onClick: () => void; active?: boolean; title: string; children: React.ReactNode; disabled?: boolean;
  toolbarId?: ToolbarItemId; onToolbarContextMenu?: (e: React.MouseEvent, id: ToolbarItemId) => void;
  /** Oculta el tooltip (p. ej. mientras un menú de la barra está abierto). */
  suppressTooltip?: boolean;
  tooltipSide?: 'top' | 'bottom';
}) => {
  const btn = (
    <button
      onMouseDown={(e) => e.preventDefault()} // CRÍTICO: Previene pérdida de foco
      onClick={onClick}
      onContextMenu={toolbarId && onToolbarContextMenu ? (e) => onToolbarContextMenu(e, toolbarId) : undefined}
      disabled={disabled}
      aria-label={title}
      aria-pressed={active || undefined}
      className={`btn-icon toolbar-btn${active ? ' is-active' : ''}`}
      style={{ opacity: disabled ? 0.4 : 1 }}
    >
      {children}
    </button>
  );
  if (suppressTooltip) return btn;
  return (
    <Tooltip label={title} placement={tooltipSide}>
      {btn}
    </Tooltip>
  );
};

/** z-index por encima del BubbleMenu de TipTap (tippy usa 9999). */
export const WORD_MENU_OVERLAY_Z = 10000;
const WORD_MENU_Z = 10001;

/**
 * Calcula la posición fija del menú (portal en body) a partir del botón.
 * Escapa de contenedores con overflow (footer del mini) y pinta por
 * encima de la barra flotante, que nunca se desmonta (desmontar el
 * BubbleMenu de TipTap con el tippy visible rompe su DOM y tumba la app).
 */
export function useWordMenuPosition(
  open: boolean,
  anchorRef: React.RefObject<HTMLElement | null>,
  opts: { dropUp: boolean; minWidth: number; align?: 'left' | 'right'; width?: number; maxHeight?: number },
): CSSProperties | null {
  const [style, setStyle] = useState<CSSProperties | null>(null);
  useLayoutEffect(() => {
    if (!open) {
      setStyle(null);
      return;
    }
    const update = () => {
      const r = anchorRef.current?.getBoundingClientRect();
      if (!r) return;
      const menuWidth = Math.min(opts.width ?? Math.max(r.width, opts.minWidth), Math.max(0, window.innerWidth - 16));
      const left = opts.align === 'right'
        ? Math.max(8, Math.min(r.right - menuWidth, window.innerWidth - menuWidth - 8))
        : Math.max(8, Math.min(r.left, window.innerWidth - menuWidth - 8));
      const below = window.innerHeight - r.bottom - 14;
      const above = r.top - 14;
      const up = opts.dropUp ? above >= 180 || above > below : below < 180 && above > below;
      const maxH = Math.max(0, Math.min(opts.maxHeight ?? 260, window.innerHeight - 16, up ? above : below));
      setStyle({
        position: 'fixed',
        left,
        width: menuWidth,
        maxHeight: maxH,
        zIndex: WORD_MENU_Z,
        ...(up ? { bottom: Math.max(8, window.innerHeight - r.top + 6) } : { top: Math.max(8, r.bottom + 6) }),
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, anchorRef, opts.dropUp, opts.minWidth, opts.align, opts.width, opts.maxHeight]);
  return style;
}

const wordMenuBoxStyle: CSSProperties = {
  overflowY: 'auto',
  padding: 5,
  borderRadius: 9,
  background: 'rgba(var(--editor-menu-rgb, 10,10,18), 0.97)',
  border: '1px solid var(--border)',
  boxShadow: 'var(--shadow-elevated, 0 10px 28px rgba(0, 0, 0, 0.5))',
  display: 'flex',
  flexDirection: 'column',
  gap: 1,
};

/** Combo de fuente estilo Word: muestra la fuente de la selección y aplica solo a ella. */
export function WordFontFamilySelect({
  editor, language, compact = false, tooltipSide = 'bottom', dropUp = false, hideTooltip = false,
  baseFontId = DEFAULT_EDITOR_FONT,
}: {
  editor: Editor | null; language: Language; compact?: boolean; tooltipSide?: 'bottom' | 'top'; dropUp?: boolean; hideTooltip?: boolean;
  /** Fuente base configurada: se muestra por nombre cuando la selección no tiene familia propia. */
  baseFontId?: EditorFontId;
}) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  const menuStyle = useWordMenuPosition(open, anchorRef, { dropUp, minWidth: compact ? 150 : 200 });
  // Suscripción fina: el combo se actualiza por sí solo cuando cambia la
  // familia de la selección (el shell ya no se re-renderiza por transacción).
  const activeFamily = useEditorState({
    editor,
    selector: ({ editor: e }) => ((e?.getAttributes('textStyle')?.fontFamily as string | undefined) ?? null),
  });
  const matched = matchFontFamilyOption(activeFamily);
  const baseFont = EDITOR_FONTS.find(f => f.id === baseFontId) || EDITOR_FONTS[0];
  const baseFontName = baseFont.name;
  const defaultOption = matchFontFamilyOption(baseFont.family);
  // En blur los atributos se vacían: conservar la última vista en vez de
  // saltar a la base (con foco y sin familia, la base sí es lo correcto).
  const lastMatchedRef = useRef<string | null>(null);
  if (matched) lastMatchedRef.current = matched.label;
  const shownLabel = matched?.label
    ?? ((!editor?.view.hasFocus() && lastMatchedRef.current) || baseFontName);
  const t = TRANSLATIONS[language];
  // Ancho reservado estilo Word (nada salta al cambiar de fuente); el mini mantiene 76 fijos.
  const buttonWidth: number = compact ? 76 : 130;

  if (!editor) return null;
  const trigger = (
    <button
      ref={anchorRef}
      type="button"
      data-word-combo="family"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => setOpen((v) => !v)}
      className="word-combo"
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6,
            width: buttonWidth, maxWidth: buttonWidth,
            height: compact ? 24 : 30, padding: compact ? '0 6px' : '0 8px',
            // Indicador suave de formato no default: solo el valor teñido.
            // El borde acento se reserva al desplegable abierto.
            background: open ? 'var(--accent-dim)' : 'var(--bg-surface)',
            border: open ? '1px solid var(--accent)' : '1px solid var(--border)',
            borderRadius: 6, cursor: 'pointer', color: 'var(--text-primary)',
            fontSize: compact ? 11 : 12,
          }}
        >
          <span
            style={{
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, minWidth: 0, textAlign: 'left',
              fontFamily: matched ? matched.family : baseFont.family,
            }}
          >
        {shownLabel}
      </span>
      <span style={{ color: 'var(--text-muted)', display: 'inline-flex', flexShrink: 0 }}>▾</span>
    </button>
  );
  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      {hideTooltip ? trigger : (
        <Tooltip label={t.editor.fontFamily} placement={tooltipSide}>
          {trigger}
        </Tooltip>
      )}
      {open && createPortal(
        <>
          <div
            data-word-menu="true"
            data-word-menu-overlay="true"
            style={{ position: 'fixed', inset: 0, zIndex: WORD_MENU_OVERLAY_Z }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setOpen(false)}
          />
          <div data-word-menu="true" style={{ ...wordMenuBoxStyle, ...menuStyle }}>
            {FONT_FAMILY_OPTIONS.map((opt) => {
              const isDefault = defaultOption?.label === opt.label;
              const isCurrent = matched ? matched.label === opt.label : isDefault;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (isDefault) {
                      editor.chain().focus().unsetFontFamily().run();
                      lastMatchedRef.current = null;
                    } else {
                      editor.chain().focus().setFontFamily(opt.family).run();
                    }
                    setOpen(false);
                  }}
                  className={`word-menu-item${isCurrent ? ' is-active' : ''}`}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%',
                    padding: '6px 10px', borderRadius: 6, cursor: 'pointer',
                    border: 'none', textAlign: 'left',
                    fontFamily: opt.family, fontSize: compact ? 12 : 14,
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {opt.label}{isDefault && ` — ${t.editor.fontFamilyDefault}`}
                  </span>
                  {isCurrent && <span style={{ fontFamily: 'inherit' }}>✓</span>}
                </button>
              );
            })}
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}

/** Combo de tamaño estilo Word: input editable + lista (8-72). Aplica solo a la selección. */
export function WordFontSizeSelect({
  editor, language, compact = false, tooltipSide = 'bottom', dropUp = false, defaultSize = 15, hideTooltip = false,
}: {
  editor: Editor | null; language: Language; compact?: boolean; tooltipSide?: 'bottom' | 'top'; dropUp?: boolean;
  /** Tamaño base a mostrar cuando el cursor no tiene formato (p. ej. 15 * uiScale). */
  defaultSize?: number;
  hideTooltip?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const justFocusedRef = useRef(false);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const inputMenu = useInputContextMenu(language);
  const menuStyle = useWordMenuPosition(open, anchorRef, { dropUp, minWidth: 72, align: 'right', width: 120 });
  // Suscripción fina: sin re-render por transacción del shell, este combo
  // necesita actualizarse por sí solo cuando cambian el tamaño directo de la
  // selección o el del texto vecino al cursor.
  const { direct: directFontSize, neighbor: neighborFontSize, mixed, inherited } = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return { direct: null as string | null, neighbor: null as number | null, mixed: false, inherited: null as number | null };
      const direct = (e.getAttributes('textStyle')?.fontSize as string | undefined) ?? null;
      const neighbor = direct ? null : getCaretNeighborFontSize(e);
      // La marca directa solo devuelve el primer mark del rango: si el texto
      // mezcla tamaños, se detectan aparte para no mostrar un valor engañoso.
      const sizes = getSelectionFontSizes(e, defaultSize);
      const mixed = sizes.length > 1;
      // Tamaño efectivo heredado del bloque cuando el rango no lleva marca
      // propia (p. ej. un encabezado, que multiplica la base).
      const inherited = !direct && sizes.length === 1 ? sizes[0] : null;
      return { direct, neighbor, mixed, inherited };
    },
  }) ?? { direct: null as string | null, neighbor: null as number | null, mixed: false, inherited: null as number | null };
  const directNum = parseFontSizeNumber(directFontSize);
  // Tamaño "actual": marca directa, tamaño heredado del bloque, vecino del
  // caret o base. Siempre hay un número visible si no hay formatos mixtos.
  const neighborNum = neighborFontSize;
  const docNum = mixed ? null : (directNum ?? inherited ?? neighborNum);
  const displayNum = docNum ?? defaultSize;
  // Con varios tamaños en la selección no hay un valor único que resaltar.
  const isNormalActive = !docNum && !mixed;
  const t = TRANSLATIONS[language];

  useEffect(() => {
    if (!focused) setDraft(null);
  }, [directFontSize, mixed, focused]);

  if (!editor) return null;
  const shown = draft ?? (mixed ? '-' : String(displayNum));

  const sizeBox = (
    <div
      ref={anchorRef}
      data-word-combo="size"
      className="word-combo"
      style={{
        display: 'flex', alignItems: 'stretch',
        width: compact ? 52 : 62, height: compact ? 24 : 30,
        background: open ? 'var(--accent-dim)' : 'var(--bg-surface)',
        border: open ? '1px solid var(--accent)' : '1px solid var(--border)',
        borderRadius: 6, overflow: 'hidden',
      }}
    >
      <input
        value={shown}
        inputMode="numeric"
        onContextMenu={inputMenu.onContextMenu}
        aria-label={t.editor.fontSize}
        placeholder="—"
        onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
        onFocus={(e) => { setFocused(true); justFocusedRef.current = true; e.target.select(); }}
        onMouseUp={(e) => {
          // El mouseup del mismo clic colapsaría el select() del focus:
          // se conserva la selección lista para reemplazar.
          if (justFocusedRef.current) {
            justFocusedRef.current = false;
            e.preventDefault();
            (e.target as HTMLInputElement).select();
          }
        }}
        onBlur={() => { justFocusedRef.current = false; setFocused(false); if (draft !== null) commit(draft); }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); commit((e.target as HTMLInputElement).value); }
          else if (e.key === 'Escape') { setDraft(null); setOpen(false); (e.target as HTMLInputElement).blur(); }
          else if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); }
        }}
            style={{
              width: '100%', minWidth: 0, flex: 1, background: 'transparent', border: 'none', outline: 'none',
              color: docNum ? 'var(--accent-light)' : 'var(--text-secondary)',
              fontSize: compact ? 11 : 12, fontWeight: 600,
              textAlign: 'center', padding: 0, fontVariantNumeric: 'tabular-nums',
            }}
      />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
        aria-label={t.editor.fontSize}
        style={{
          flexShrink: 0, width: compact ? 16 : 20, border: 'none', cursor: 'pointer',
          background: 'transparent', color: 'var(--text-muted)', fontSize: 10,
        }}
      >
        ▾
      </button>
    </div>
  );

  const commit = (raw: string) => {
    const n = parseInt(raw, 10);
    if (!raw.trim()) {
      setDraft(null);
      setOpen(false);
      return;
    }
    if (!Number.isFinite(n)) {
      setDraft(null);
      return;
    }
    const clamped = clampWordFontSize(n);
    editor.chain().focus().setFontSize(`${clamped}px`).run();
    setDraft(null);
    setOpen(false);
  };

  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      {hideTooltip ? sizeBox : (
        <Tooltip label={t.editor.fontSize} placement={tooltipSide}>
          {sizeBox}
        </Tooltip>
      )}
      {inputMenu.menu}
      {open && createPortal(
        <>
          <div
            data-word-menu="true"
            data-word-menu-overlay="true"
            style={{ position: 'fixed', inset: 0, zIndex: WORD_MENU_OVERLAY_Z }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => { setOpen(false); setDraft(null); }}
          />
          <div data-word-menu="true" style={{ ...wordMenuBoxStyle, ...menuStyle }}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { editor.chain().focus().unsetFontSize().run(); setOpen(false); setDraft(null); }}
              className={`word-menu-item${isNormalActive ? ' is-active' : ' is-muted'}`}
              style={{
                padding: '6px 10px', fontSize: 11, borderRadius: 6, cursor: 'pointer', textAlign: 'center',
                border: 'none',
              }}
            >
              {t.editor.fontSizeNormal}
            </button>
            {WORD_FONT_SIZE_OPTIONS.map((size) => {
              const isCurrent = docNum === Number(size);
              return (
                <button
                  key={size}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { editor.chain().focus().setFontSize(`${size}px`).run(); setOpen(false); setDraft(null); }}
                  className={`word-menu-item${isCurrent ? ' is-active' : ''}`}
                  style={{
                    padding: '4px 10px', borderRadius: 6, cursor: 'pointer', textAlign: 'center',
                    border: 'none', fontSize: 12, fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {size}
                </button>
              );
            })}
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}

/** Selección explícita de tamaño en la barra flotante, sin entrada editable. */
export function FloatingFontSizeSelect({ editor, language, defaultSize = 15 }: {
  editor: Editor; language: Language; defaultSize?: number;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const menuStyle = useWordMenuPosition(open, anchorRef, { dropUp: false, minWidth: 112, width: 112 });
  const positioned = menuStyle !== null;
  const size = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const sizes = getSelectionFontSizes(e, defaultSize);
      return sizes.length > 1 ? null : (sizes[0]
        ?? parseFontSizeNumber(e.getAttributes('textStyle').fontSize)
        ?? defaultSize);
    },
  });
  const label = size === null ? (TRANSLATIONS[language].editor.mixed) : String(size);
  const title = TRANSLATIONS[language].editor.fontSize2;
  const options = [...new Set([...FONT_SIZE_OPTIONS.map(Number), ...(size === null ? [] : [size])])].sort((a, b) => a - b);
  const t = TRANSLATIONS[language];

  const close = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) editor.view.focus();
  };
  const choose = (index: number) => {
    if (index === options.length) editor.commands.unsetFontSize();
    else editor.commands.setFontSize(`${options[index]}px`);
    close(true);
  };
  const show = (last = false) => {
    setActiveIndex(last ? options.length : Math.max(0, options.findIndex(value => value === size)));
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    anchorRef.current?.focus({ preventScroll: true });
    const outside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!anchorRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    };
    const changed = () => setOpen(false);
    document.addEventListener('mousedown', outside, true);
    editor.on('selectionUpdate', changed);
    editor.on('update', changed);
    return () => {
      document.removeEventListener('mousedown', outside, true);
      editor.off('selectionUpdate', changed);
      editor.off('update', changed);
    };
  }, [open, editor]);

  useEffect(() => {
    if (open && positioned) menuRef.current?.children[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex, positioned]);

  return (
    <div data-word-menu="true" style={{ flexShrink: 0 }}>
      <Tooltip label={title} placement="top">
        <button
          ref={anchorRef}
          type="button"
          role="combobox"
          data-floating-font-size="true"
          className="word-combo"
          aria-label={`${title}: ${label}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          aria-activedescendant={open && positioned ? `${menuId}-${activeIndex}` : undefined}
          disabled={!editor.isEditable}
          onMouseDown={event => event.preventDefault()}
          onClick={() => { if (open) close(true); else show(); }}
          onKeyDown={event => {
            const { key } = event;
            if (key === 'Escape' && open) {
              event.preventDefault(); event.stopPropagation(); close(true);
            } else if (key === 'Tab') {
              setOpen(false);
            } else if (key === 'ArrowDown' || key === 'ArrowUp' || (open && (key === 'Home' || key === 'End'))) {
              event.preventDefault();
              if (!open) show(key === 'ArrowUp');
              else if (key === 'Home') setActiveIndex(0);
              else if (key === 'End') setActiveIndex(options.length);
              else setActiveIndex(index => (index + (key === 'ArrowUp' ? -1 : 1) + options.length + 1) % (options.length + 1));
            } else if (open && (key === 'Enter' || key === ' ')) {
              event.preventDefault(); choose(activeIndex);
            }
          }}
          style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'space-between', gap: 6,
            minWidth: 52, height: 28, padding: '0 7px', borderRadius: 6, cursor: 'pointer',
            border: `1px solid ${open ? 'var(--accent)' : 'var(--border)'}`,
            background: open ? 'var(--accent-dim)' : 'transparent', color: 'var(--text-primary)',
            fontSize: 12, fontWeight: 600, fontVariantNumeric: 'tabular-nums',
          }}
        >
          <span>{label}</span><span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>▾</span>
        </button>
      </Tooltip>
      {open && menuStyle && createPortal(
        <div
          ref={menuRef}
          id={menuId}
          role="listbox"
          aria-label={title}
          data-word-menu="true"
          data-floating-font-menu="true"
          style={{ ...wordMenuBoxStyle, ...menuStyle }}
        >
          {[...options, null].map((value, index) => (
            <button
              key={value ?? 'normal'}
              id={`${menuId}-${index}`}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={value !== null && size === value}
              aria-label={value === null ? t.editor.fontSizeNormal : undefined}
              className={`word-menu-item${value !== null && size === value ? ' is-active' : ''}`}
              onMouseDown={event => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => choose(index)}
              style={{
                padding: '4px 10px', border: 'none', borderRadius: 5, cursor: 'pointer',
                fontSize: 12, fontVariantNumeric: 'tabular-nums', textAlign: 'center',
                outline: index === activeIndex ? '1px solid var(--border)' : 'none',
              }}
            >{value ?? 'Normal'}</button>
          ))}
        </div>, document.body,
      )}
    </div>
  );
}

/** Combo Aa estilo Word: cambia mayúsculas de la selección. */
export function ChangeCaseSelect({
  editor, language, hideTooltip = false, disabled = false,
}: {
  editor: Editor | null; language: Language; hideTooltip?: boolean; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  const menuStyle = useWordMenuPosition(open, anchorRef, { dropUp: false, minWidth: 230 });
  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);
  if (!editor) return null;
  const items: { kind: ChangeCaseKind; label: string }[] = [
    { kind: 'sentence', label: TRANSLATIONS[language].editor.sentenceCase },
    { kind: 'lower', label: TRANSLATIONS[language].editor.lowercase },
    { kind: 'upper', label: TRANSLATIONS[language].editor.uPPERCASE },
    { kind: 'capitalize', label: TRANSLATIONS[language].editor.capitalizeEachWord },
    { kind: 'toggle', label: TRANSLATIONS[language].editor.tOGGLECASE },
  ];
  const trigger = (
    <button
      ref={anchorRef}
      type="button"
      data-word-combo="changecase"
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => { if (!disabled) setOpen((v) => !v); }}
      className="word-combo"
      aria-label={TRANSLATIONS[language].editor.changeCase}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        height: 30, padding: '0 5px',
        background: open ? 'var(--accent-dim)' : 'var(--bg-surface)',
        border: open ? '1px solid var(--accent)' : '1px solid var(--border)',
        borderRadius: 6, cursor: disabled ? 'default' : 'pointer', color: 'var(--text-muted)',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <CaseUpper size={15} />
    </button>
  );
  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      {hideTooltip ? trigger : (
        <Tooltip label={TRANSLATIONS[language].editor.changeCaseShiftF3} placement="bottom">
          {trigger}
        </Tooltip>
      )}
      {open && createPortal(
        <>
          <div
            data-word-menu="true"
            data-word-menu-overlay="true"
            style={{ position: 'fixed', inset: 0, zIndex: WORD_MENU_OVERLAY_Z }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setOpen(false)}
          />
          <div data-word-menu="true" style={{ ...wordMenuBoxStyle, ...menuStyle }}>
            {items.map((item) => (
              <button
                key={item.kind}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { applyChangeCase(editor, item.kind); setOpen(false); }}
                className="word-menu-item"
                style={{
                  padding: '6px 10px', borderRadius: 6, cursor: 'pointer', textAlign: 'left',
                  border: 'none', fontSize: 13, whiteSpace: 'nowrap',
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}

/** Botón tabla estilo Word: presets cuadrados + modal personalizado. */
export function TableSelect({
  editor, language, hideTooltip = false, active = false,
}: {
  editor: Editor | null; language: Language; hideTooltip?: boolean; active?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [rows, setRows] = useState(2);
  const [cols, setCols] = useState(2);
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  const menuStyle = useWordMenuPosition(open, anchorRef, { dropUp: false, minWidth: 170 });
  useModalKeys({ enabled: customOpen, onEsc: () => setCustomOpen(false) });
  if (!editor) return null;
  const insert = (r: number, c: number) => {
    editor.chain().focus().insertTable({ rows: Math.max(1, r), cols: Math.max(1, c), withHeaderRow: true }).run();
    setOpen(false);
    setCustomOpen(false);
  };
  const trigger = (
    <button
      ref={anchorRef}
      type="button"
      data-word-combo="table"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => setOpen((v) => !v)}
      className={`btn-icon toolbar-btn word-combo${active || open ? ' is-active' : ''}`}
      aria-label={TRANSLATIONS[language].editor.insertTable}
      style={{ height: 30, padding: '5px 5px' }}
    >
      <TableIcon size={15} />
    </button>
  );
  const countOptions = Array.from({ length: 12 }, (_, i) => i + 1);
  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      {hideTooltip ? trigger : (
        <Tooltip label={TRANSLATIONS[language].editor.insertTableCtrlT} placement="bottom">
          {trigger}
        </Tooltip>
      )}
      {open && createPortal(
        <>
          <div
            data-word-menu="true"
            data-word-menu-overlay="true"
            style={{ position: 'fixed', inset: 0, zIndex: WORD_MENU_OVERLAY_Z }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setOpen(false)}
          />
          <div data-word-menu="true" style={{ ...wordMenuBoxStyle, ...menuStyle }}>
            {[2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <button
                key={n}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insert(n, n)}
                className="word-menu-item"
                style={{
                  padding: '5px 10px', borderRadius: 6, cursor: 'pointer', textAlign: 'center',
                  border: 'none', fontSize: 12, fontVariantNumeric: 'tabular-nums',
                }}
              >
                {`${n}x${n}`}
              </button>
            ))}
            <div style={{ height: 1, background: 'var(--border)', margin: '2px 4px' }} />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { setOpen(false); setRows(2); setCols(2); setCustomOpen(true); }}
              className="word-menu-item is-muted"
              style={{
                padding: '5px 10px', borderRadius: 6, cursor: 'pointer', textAlign: 'center',
                border: 'none', fontSize: 12,
              }}
            >
              {TRANSLATIONS[language].editor.customCtrlT}
            </button>
          </div>
        </>,
        document.body,
      )}
      {customOpen && createPortal(
        <div className="modal-overlay" data-leave-guard="modal" onClick={() => setCustomOpen(false)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label={TRANSLATIONS[language].editor.insertTable}
            style={{ width: 380 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>
                {TRANSLATIONS[language].editor.insertTable}
              </h3>
            </div>
            <div className="modal-body" style={{ display: 'flex', gap: 12 }}>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>
                <span>{TRANSLATIONS[language].editor.rows}</span>
                <CustomSelect
                  value={rows}
                  onChange={(val) => setRows(Number(val))}
                  options={countOptions.map((n) => ({ value: n, label: String(n) }))}
                  ariaLabel={TRANSLATIONS[language].editor.rows}
                />
              </div>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>
                <span>{TRANSLATIONS[language].editor.columns}</span>
                <CustomSelect
                  value={cols}
                  onChange={(val) => setCols(Number(val))}
                  options={countOptions.map((n) => ({ value: n, label: String(n) }))}
                  ariaLabel={TRANSLATIONS[language].editor.columns}
                />
              </div>
            </div>
            <div className="modal-actions" style={{ padding: '4px 16px 16px' }}>
              <button type="button" className="modal-action-btn is-cancel" onClick={() => setCustomOpen(false)}>
                {TRANSLATIONS[language].general.cancel}
                <KeyHint>Esc</KeyHint>
              </button>
              <button type="button" className="modal-action-btn is-save" onClick={() => insert(rows, cols)}>
                {TRANSLATIONS[language].sidebar.create}
                <EnterGlyph />
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

/** Modal de video compartido: insertar nuevo o editar el existente. */
export function VideoInsertModal({
  language, initialLink = '', submitLabel, onClose, onInsert,
}: {
  language: Language;
  initialLink?: string;
  submitLabel: keyof typeof TRANSLATIONS.en.editor.dialogActions;
  onClose: () => void;
  onInsert: (parsed: ParsedVideo, href: string) => void;
}) {
  const [link, setLink] = useState(initialLink);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const overlayDownRef = useRef(false);
  const urlFocusDoneRef = useRef(false);
  const urlMenu = useInputContextMenu(language);
  const parsed = parseVideoUrl(link);
  useModalKeys({ enabled: true, onEsc: onClose });
  const insert = () => {
    if (!parsed) return;
    onInsert(parsed, link.trim());
  };
  return createPortal(
    <div
      className="modal-overlay"
      data-leave-guard="modal"
      onMouseDown={(e) => { overlayDownRef.current = e.target === e.currentTarget; }}
      onClick={() => { if (overlayDownRef.current) onClose(); overlayDownRef.current = false; }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={TRANSLATIONS[language].editor.insertVideo}
        style={{ width: 460 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>
            {TRANSLATIONS[language].editor.insertVideo}
          </h3>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input
            className="input"
            value={link}
            ref={(el) => {
              if (el && !urlFocusDoneRef.current) {
                urlFocusDoneRef.current = true;
                el.focus();
              }
            }}
            onChange={(e) => setLink(e.target.value)}
            onContextMenu={urlMenu.onContextMenu}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); insert(); }
            }}
            placeholder={TRANSLATIONS[language].editor.pasteAYouTubeVimeoRumbleOrDailymotionLink}
            aria-label={TRANSLATIONS[language].editor.videoLink}
            spellCheck={false}
          />
          <div
            style={{
              borderRadius: 8, border: '1px solid var(--border)', background: 'var(--inset-bg, rgba(0, 0, 0, 0.25))',
              aspectRatio: '16 / 9', overflow: 'hidden', display: 'flex',
              alignItems: 'center', justifyContent: 'center', position: 'relative',
            }}
          >
            {parsed ? (
              <>
                <iframe
                  key={parsed.embedUrl}
                  src={parsed.embedUrl}
                  title={VIDEO_PROVIDER_LABEL[parsed.provider]}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  frameBorder="0"
                  onLoad={() => setLoadedUrl(parsed.embedUrl)}
                  onError={() => setLoadedUrl(parsed.embedUrl)}
                  style={{ width: '100%', height: '100%', border: 'none' }}
                />
                {loadedUrl !== parsed.embedUrl && (
                  <div style={{
                    position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
                    alignItems: 'center', justifyContent: 'center', gap: 10, background: 'var(--inset-bg, rgba(0, 0, 0, 0.45))',
                  }}>
                    <span className="spin" style={{
                      width: 26, height: 26, borderRadius: '50%',
                      border: '2px solid rgba(255,255,255,0.15)', borderTopColor: 'var(--accent-light)',
                    }} />
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {TRANSLATIONS[language].editor.loadingPreview}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <span style={{ fontSize: 12, color: 'var(--text-muted)', padding: 16, textAlign: 'center' }}>
                {link.trim()
                  ? (TRANSLATIONS[language].editor.unsupportedLink)
                  : (TRANSLATIONS[language].editor.preview)}
              </span>
            )}
          </div>
        </div>
        <div className="modal-actions" style={{ padding: '4px 16px 16px' }}>
          <button type="button" className="modal-action-btn is-cancel" onClick={onClose}>
            {TRANSLATIONS[language].general.cancel}
            <KeyHint>Esc</KeyHint>
          </button>
          <button
            type="button"
            className="modal-action-btn is-save"
            disabled={!parsed}
            onClick={insert}
            style={{ opacity: parsed ? 1 : 0.45 }}
          >
            {TRANSLATIONS[language].editor.dialogActions[submitLabel]}
            <EnterGlyph />
          </button>
        </div>
      </div>
      {urlMenu.menu}
    </div>,
    document.body,
  );
}

/** Botón video estilo referencia: abre el modal de inserción. */
export function VideoSelect({
  editor, language, hideTooltip = false, active = false,
}: {
  editor: Editor | null; language: Language; hideTooltip?: boolean; active?: boolean;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  if (!editor) return null;
  const insert = (parsed: ParsedVideo, href: string) => {
    editor.chain().focus().setVideoEmbed({
      src: parsed.embedUrl,
      provider: parsed.provider,
      href,
      thumb: parsed.thumb || '',
    }).run();
    setModalOpen(false);
  };
  const trigger = (
    <button
      type="button"
      data-word-combo="video"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => setModalOpen(true)}
      className={`btn-icon toolbar-btn word-combo${active ? ' is-active' : ''}`}
      aria-label={TRANSLATIONS[language].editor.insertVideo}
      style={{ height: 30, padding: '5px 5px' }}
    >
      <MonitorPlay size={15} />
    </button>
  );
  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      {hideTooltip ? trigger : (
        <Tooltip label={TRANSLATIONS[language].editor.insertVideoAltV} placement="bottom">
          {trigger}
        </Tooltip>
      )}
      {modalOpen && (
        <VideoInsertModal
          language={language}
          submitLabel="insert"
          onClose={() => setModalOpen(false)}
          onInsert={insert}
        />
      )}
    </div>
  );
}

/** Misma huella táctil que ToolbarBtn (barra de formato del editor). */
const noteActionBtnStyle = (active: boolean, opts?: { warn?: boolean }): CSSProperties => ({
  background: active ? (opts?.warn ? 'rgba(var(--danger-rgb, 239, 68, 68), 0.12)' : 'var(--accent-dim)') : 'transparent',
  color: active
    ? (opts?.warn ? 'var(--danger-text)' : 'var(--accent-light)')
    : 'var(--text-muted)',
  border: active
    ? (opts?.warn ? '1px solid rgba(var(--danger-rgb, 239, 68, 68), 0.45)' : '1px solid var(--accent)')
    : '1px solid transparent',
  borderRadius: 6,
  padding: '6px 8px',
  minWidth: 32,
  minHeight: 32,
  boxSizing: 'border-box',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  transition: 'color 0.2s, border 0.2s, background 0.2s',
  outline: 'none',
  position: 'relative',
});

const TAB_DRAG_MIME = 'application/x-cybernotes-tab';

/** Tamaños del desplegable de letra (px), estilo Word. Compartido con stickies. */
export const FONT_SIZE_OPTIONS = ['12', '13', '14', '15', '16', '18', '20', '24', '28', '32'];

/** Lista Word para el combo editable (incluye 8-11 como en la captura). */
export const WORD_FONT_SIZE_OPTIONS = ['8', '9', '10', '11', '12', '13', '14', '15', '16', '18', '20', '22', '24', '26', '28', '36', '48', '72'];

export interface FontFamilyOption {
  label: string;
  family: string;
}

/** Familias del combo estilo Word. El `family` se guarda inline en la selección. */
export const FONT_FAMILY_OPTIONS: FontFamilyOption[] = [
  { label: 'Aptos', family: "'Aptos', 'Segoe UI', system-ui, sans-serif" },
  { label: 'Arial', family: "Arial, 'Helvetica Neue', sans-serif" },
  { label: 'Calibri', family: "Calibri, 'Segoe UI', sans-serif" },
  { label: 'Cambria', family: "Cambria, Georgia, serif" },
  { label: 'Courier New', family: "'Courier New', Courier, monospace" },
  { label: 'Georgia', family: "Georgia, 'Times New Roman', serif" },
  { label: 'Inter', family: "'Inter', system-ui, sans-serif" },
  { label: 'JetBrains Mono', family: "'JetBrains Mono', 'Fira Code', monospace" },
  { label: 'Merriweather', family: "'Merriweather', Georgia, serif" },
  { label: 'Montserrat', family: "'Montserrat', 'Inter', system-ui, sans-serif" },
  { label: 'Outfit', family: "'Outfit', system-ui, sans-serif" },
  { label: 'Segoe UI', family: "'Segoe UI', system-ui, sans-serif" },
  { label: 'Tahoma', family: "Tahoma, Geneva, sans-serif" },
  { label: 'Times New Roman', family: "'Times New Roman', Times, serif" },
  { label: 'Trebuchet MS', family: "'Trebuchet MS', Verdana, sans-serif" },
  { label: 'Verdana', family: "Verdana, Geneva, sans-serif" },
];

export function parseFontSizeNumber(value: string | null | undefined): number | null {
  if (!value) return null;
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function clampWordFontSize(n: number): number {
  if (!Number.isFinite(n)) return 11;
  return Math.min(96, Math.max(8, Math.round(n)));
}

function normalizeFamily(value: string | null | undefined): string {
  return (value || '').replace(/["']/g, '').trim().toLowerCase();
}

export function matchFontFamilyOption(activeFamily: string | null | undefined): FontFamilyOption | null {
  if (!activeFamily) return null;
  // Comparación exacta por primera familia: el substring matcheaba 'inter'
  // dentro de cualquier stack con ese fallback (p. ej. Montserrat) y dejaba
  // Inter atascado en el selector.
  const firstName = (v: string) => normalizeFamily(v).split(',')[0].trim();
  const norm = firstName(activeFamily);
  if (!norm) return null;
  return FONT_FAMILY_OPTIONS.find((opt) => firstName(opt.family) === norm) || null;
}

/**
 * Registro de botones de la barra del editor. Cada control tiene un id
 * estable para poder ocultarlo hacia el menú "Más" y sincronizarlo con Ajustes.
 */
export type ToolbarItemId =
  | 'undo' | 'redo' | 'copy' | 'paste'
  | 'fontFamily' | 'fontSize' | 'changeCase'
  | 'bold' | 'italic' | 'underline' | 'strike' | 'highlight' | 'clearFormat'
  | 'h1' | 'h2'
  | 'bullet' | 'ordered'
  | 'alignLeft' | 'alignCenter' | 'alignRight' | 'alignJustify'
  | 'quote' | 'code'
  | 'link' | 'image' | 'table' | 'find' | 'video' | 'characters' | 'emojis';

export interface ToolbarItemDef {
  id: ToolbarItemId;
  icon: LucideIcon;
}


/** Toolbar control label from the catalog, never from a parallel table. */
export function toolbarLabel(id: ToolbarItemId, language: Language): string {
  return (TRANSLATIONS[language].editor.toolbar as Record<string, string>)[id] ?? id;
}

export const TOOLBAR_ITEMS: ToolbarItemDef[] = [
  { id: 'undo', icon: Undo },
  { id: 'redo', icon: Redo },
  { id: 'copy', icon: Copy },
  { id: 'paste', icon: Clipboard },
  { id: 'fontFamily', icon: Type },
  { id: 'fontSize', icon: ALargeSmall },
  { id: 'changeCase', icon: CaseUpper },
  { id: 'bold', icon: Bold },
  { id: 'italic', icon: Italic },
  { id: 'underline', icon: UnderlineIcon },
  { id: 'strike', icon: Strikethrough },
  { id: 'highlight', icon: Highlighter },
  { id: 'clearFormat', icon: RemoveFormatting },
  { id: 'h1', icon: Heading1 },
  { id: 'h2', icon: Heading2 },
  { id: 'bullet', icon: List },
  { id: 'ordered', icon: ListOrdered },
  { id: 'alignLeft', icon: AlignLeft },
  { id: 'alignCenter', icon: AlignCenter },
  { id: 'alignRight', icon: AlignRight },
  { id: 'alignJustify', icon: AlignJustify },
  { id: 'quote', icon: Quote },
  { id: 'code', icon: Code },
  { id: 'link', icon: LinkIcon },
  { id: 'image', icon: ImageIcon },
  { id: 'table', icon: TableIcon },
  { id: 'video', icon: MonitorPlay },
  { id: 'find', icon: Search },
  { id: 'characters', icon: Sigma },
  { id: 'emojis', icon: Smile },
];

/** Grupos de la barra, en orden. El separador solo se pinta entre grupos visibles. */
export const TOOLBAR_GROUPS: ToolbarItemId[][] = [
  // Fuente/tamaño primero con ancho reservado (estándar Word): nada salta.
  ['fontFamily', 'fontSize', 'changeCase'],
  ['undo', 'redo'],
  ['copy', 'paste'],
  ['bold', 'italic', 'underline', 'strike', 'highlight', 'clearFormat'],
  ['h1', 'h2'],
  ['bullet', 'ordered'],
  ['alignLeft', 'alignCenter', 'alignRight', 'alignJustify'],
  ['quote', 'code'],
  ['link', 'image', 'table', 'video', 'find', 'characters', 'emojis'],
];

export function isToolbarItemId(value: unknown): value is ToolbarItemId {
  return typeof value === 'string' && TOOLBAR_ITEMS.some((d) => d.id === value);
}

/**
 * Cambio de mayúsculas estilo Word. Funciones puras (probables por test).
 */
export type ChangeCaseKind = 'sentence' | 'lower' | 'upper' | 'capitalize' | 'toggle';

export function applyChangeCaseText(text: string, kind: ChangeCaseKind): string {
  switch (kind) {
    case 'lower':
      return text.toLowerCase();
    case 'upper':
      return text.toUpperCase();
    case 'capitalize':
      return text
        .toLowerCase()
        .replace(/(^|[\s"'([{‘“\-–—])(\p{L})/gu, (_m: string, pre: string, ch: string) => pre + ch.toUpperCase());
    case 'sentence':
      return text
        .toLowerCase()
        .replace(/(^\s*\p{L})|([.!?…][\s¿¡«"'(']*\p{L})/gu, (m: string) => m.toUpperCase());
    case 'toggle':
      return text.replace(/\p{L}/gu, (ch: string) =>
        (ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase()));
  }
}

/** Orden de Mayús+F3: coincide con los cinco estilos del selector. */
export const CHANGE_CASE_CYCLE: ChangeCaseKind[] = ['sentence', 'lower', 'upper', 'capitalize', 'toggle'];

/**
 * Aplica el cambio a la selección; con cursor colapsado, a la palabra bajo
 * el cursor (como Word). Devuelve false si no había nada que transformar.
 */
export function applyChangeCase(editor: Editor, kind: ChangeCaseKind): boolean {
  const { selection } = editor.state;
  let { from, to } = selection;
  if (from === to) {
    const $from = selection.$from;
    const before = $from.nodeBefore?.text || '';
    const after = $from.nodeAfter?.text || '';
    const beforeMatch = before.match(/[\p{L}\p{N}]+$/u);
    const afterMatch = after.match(/^[\p{L}\p{N}]+/u);
    if (!beforeMatch && !afterMatch) return false;
    from = $from.pos - (beforeMatch?.[0].length ?? 0);
    to = $from.pos + (afterMatch?.[0].length ?? 0);
  }
  const slice = editor.state.doc.textBetween(from, to, '\n');
  if (!slice) return false;
  const replaced = applyChangeCaseText(slice, kind);
  if (replaced === slice) return true;
  editor.chain().focus().setTextSelection({ from, to }).deleteSelection().insertContent(replaced).run();
  return true;
}

/**
 * Reevalúa la barra flotante tras un arrastre de selección.
 *
 * BubbleMenuPlugin solo repinta cuando cambia la selección o el documento,
 * y el mouseup no dispara ninguno de los dos. Colapsar y restaurar la
 * selección en dos transacciones consecutivas lo obliga a reevaluar ya con el
 * arrastre terminado. Solo pasos de selección: nada entra en el undo.
 *
 * Tras un clic simple esto no debe hacerse: ProseMirror ya colapsa la
 * selección de forma nativa y dejar el caret en el punto pulsado. Por eso
 * solo se aplica si el gesto fue un arrastre real.
 */
/**
 * Fuerza la reevaluación de la barra flotante (BubbleMenu) re-emitiendo la selección.
 * Solo pasos de selección: nada entra en el undo.
 */
export function refreshBubbleMenu(editor: Editor): boolean {
  if (editor.isDestroyed || editor.state.selection.empty) return false;
  const sel = editor.state.selection;
  if (!(sel instanceof TextSelection)) return false;
  try {
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, sel.anchor, sel.anchor)));
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, sel.anchor, sel.head)));
  } catch {
    /* vista no lista */
  }
  return true;
}

export function refreshBubbleMenuAfterDrag(
  editor: Editor,
  start: { x: number; y: number } | null,
  end: { clientX: number; clientY: number },
): boolean {
  if (!wasDragSelection(start, end)) return false;
  return refreshBubbleMenu(editor);
}

/**
 * ¿El gesto fue un arrastre de selección o un clic simple?
 *
 * ProseMirror usa el mismo umbral de 4px para distinguir ambos. Un mouseup
 * fuera de la ventana no trae coordenadas fiables, así que se cuenta como
 * arrastre. La diferencia importa porque solo tras un arrastre hay que forzar
 * la reevaluación de la barra flotante: en un clic simple, ProseMirror ya
 * colapsa la selección de forma nativa y dejar el caret en el punto pulsado.
 */
export function wasDragSelection(
  start: { x: number; y: number } | null,
  end: { clientX: number; clientY: number },
): boolean {
  if (!start) return true;
  if (end.clientX === 0 && end.clientY === 0) return true;
  return Math.abs(start.x - end.clientX) > 4 || Math.abs(start.y - end.clientY) > 4;
}

/**
 * Multiplicadores de tamaño que el CSS aplica a cada nivel de encabezado.
 * El texto sin marca explícita hereda el tamaño del bloque.
 */
const HEADING_FONT_SIZE_FACTORS: Record<number, number> = { 1: 2, 2: 1.4, 3: 1.15 };
/**
 * Factor relativo (em) del bloque de código: el <pre> usa 0.9em y el <code>
 * que lleva dentro vuelve a aplicar 0.9em sobre ese tamaño.
 */
const CODE_BLOCK_FONT_SIZE_FACTOR = 0.9 * 0.9;
/** Factor relativo (em) que el CSS aplica al código en línea. */
const CODE_MARK_FONT_SIZE_FACTOR = 0.9;

/**
 * Tamaños de fuente efectivos dentro de la selección, para detectar texto
 * con formatos mixtos. Sin marca explícita manda el tamaño heredado del
 * bloque (encabezado, bloque de código) y de las marcas en línea (código).
 */
export function getSelectionFontSizes(editor: Editor, baseSize: number): number[] {
  const { selection } = editor.state;
  if (selection.empty) return [];
  const sizes = new Set<number>();
  try {
    editor.state.doc.nodesBetween(selection.from, selection.to, (node, pos) => {
      // Con dos tamaños distintos ya sabemos que la selección es mixta:
      // no hace falta seguir recorriendo el rango.
      if (sizes.size > 1) return false;
      if (!node.isText) return;
      const mark = node.marks.find((m) => m.type.name === 'textStyle');
      const explicit = parseFontSizeNumber(mark?.attrs.fontSize as string | undefined);
      if (explicit) {
        sizes.add(explicit);
        return;
      }
      // Tamaño heredado: los factores de bloque y de marca se multiplican
      // entre sí, igual que los valores em anidados en CSS.
      let factor = 1;
      const $pos = editor.state.doc.resolve(pos);
      for (let depth = $pos.depth; depth >= 0; depth--) {
        const ancestor = $pos.node(depth);
        if (ancestor.type.name === 'heading') {
          factor *= HEADING_FONT_SIZE_FACTORS[Number(ancestor.attrs.level)] ?? 1;
        } else if (ancestor.type.name === 'codeBlock') {
          factor *= CODE_BLOCK_FONT_SIZE_FACTOR;
        }
      }
      for (const m of node.marks) {
        if (m.type.name === 'code') factor *= CODE_MARK_FONT_SIZE_FACTOR;
      }
      sizes.add(Math.round(baseSize * factor));
    });
  } catch {
    /* rango no válido: sin tamaños que comparar */
  }
  return [...sizes];
}

/**
 * Tamaño al cursor estilo Word cuando no hay marca directa: mira los nodos
 * vecinos del caret (p. ej. cursor al final de un texto de 14px). Solo con
 * selección colapsada; con rango se usa getAttributes.
 */
function getCaretNeighborFontSize(editor: Editor): number | null {
  try {
    const { selection } = editor.state;
    if (!selection.empty) return null;
    const { $from } = selection;
    const neighbors = [$from.nodeBefore, $from.nodeAfter];
    for (const node of neighbors) {
      const mark = node?.marks.find((m) => m.type.name === 'textStyle');
      const n = parseFontSizeNumber(mark?.attrs.fontSize as string | undefined);
      if (n) return n;
    }
  } catch {
    /* selección no válida: sin tamaño heredado */
  }
  return null;
}

// La lista de notas se queda con el foco mientras se recorre con flechas, Inicio o Fin,
// y también cuando se enfoca directamente: el editor no debe robarlo hasta que Enter
// o un clic abran la nota para editar.
function isNoteListFocused(): boolean {
  const ae = document.activeElement as HTMLElement | null;
  return Boolean(ae?.closest?.('[data-notelist-container]'));
}

function tabDropEdge(e: ReactDragEvent<HTMLElement>): 'before' | 'after' {
  const rect = e.currentTarget.getBoundingClientRect();
  return e.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
}

const DEFAULT_NOTIFIED_LOCK_KEYS: LockKeyId[] = ['caps', 'num', 'scroll'];

export default function NoteEditor({ 
  language,
  note,
  readOnly = false,
  isNoteLoading = false,
  onSave, 
  onCreateNote, 
  layoutMode, 
  onToggleLayout, 
  showLineCounter, 
  showKeyboardIndicators = true,
  showLineGutter = false,
  onShowLineGutterChange,
  showWrapGuides = true,
  onShowWrapGuidesChange,
  showWordCounter = false,
  showFloatingToolbar = true,
  showImageToolbar = true,
  showTableToolbar = true,
  hiddenToolbarIds = [],
  onHiddenToolbarIdsChange,
  autosaveEnabled = true,
  autoUnlockCapsLock = false,
  autoUnlockCapsLockTimeout = 120,
  onAutoUnlockCapsLockChange,
  capsLockSound = 'cyber-beep',
  capsLockSoundEnabled = true,
  capsLockSoundScope = 'app',
  notifiedLockKeys = DEFAULT_NOTIFIED_LOCK_KEYS,
  onCapsStatusChange,
  uiScale = 1.0,
  onScaleChange,
  openNoteIds = [],
  notes = [],
  folders = [],
  onSelectNote,
  showBackButton = false,
  onBack,
  onCloseTab,
  onMoveNote,
  onCloseOtherTabs,
  onDuplicateNote,
  onRequestDeleteNote,
  onCloseTabsToRight,
  onCloseAllTabs,
  onReopenClosedTab,
  canReopenClosedTab = false,
  onReorderTabs,
  onRegisterExportActions,
  onRegisterNoteActions,
  draftCache = {},
  onEditDraft,
  onDiscardDraft,
  onRegisterDraftFlush,
  draftRecoveryNonce = 0,
  tabsWidthMode = 'normal',
  tabsMarqueeEnabled = true,
  editorFontId = DEFAULT_EDITOR_FONT,
  showMinimap = false,
  onShowMinimapChange,
  openStickyIds = [],
  focusTitleNoteId = null,
  onClearFocusTitle,
}: Props) {
  useDialogFocusTrap();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftSyncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentNoteRef = useRef<Note | null>(note);
  const hydratedNoteIdRef = useRef<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const editorRootRef = useRef<HTMLDivElement | null>(null);
  const lastContextMenuTargetRef = useRef<'title' | 'editor'>('editor');
  const lastContextMenuElementRef = useRef<HTMLElement | null>(null);
  const lastContextMenuTimeRef = useRef(0);
  const isDirtyRef = useRef(false);
  const tabStripRef = useRef<HTMLDivElement>(null);
  const tabWheelCancelRef = useRef<(() => void) | null>(null);
  const pressedTabRef = useRef<string | null>(null);
  const tabPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tabHoverRevealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tabScrollIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressTabRevealUntilMoveRef = useRef(false);
  const tabRevealPointerOriginRef = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => () => {
    if (tabPressTimerRef.current !== null) clearTimeout(tabPressTimerRef.current);
    if (tabHoverRevealTimerRef.current !== null) clearTimeout(tabHoverRevealTimerRef.current);
    if (tabScrollIdleTimerRef.current !== null) clearTimeout(tabScrollIdleTimerRef.current);
  }, []);
  // Degradados en los bordes de la tira cuando hay overflow (elegante).
  const [tabEdges, setTabEdges] = useState({ left: false, right: false });
  const updateTabEdges = useCallback(() => {
    const el = tabStripRef.current;
    if (!el) return;
    setTabEdges(prev => {
      const next = {
        left: el.scrollLeft > 1,
        right: el.scrollLeft < el.scrollWidth - el.clientWidth - 1,
      };
      return (prev.left === next.left && prev.right === next.right) ? prev : next;
    });
  }, []);
  const revealActiveTab = useCallback(() => {
    const strip = tabStripRef.current;
    if (!strip || !note?.id || strip.clientWidth === 0) return;
    const maximum = Math.max(0, strip.scrollWidth - strip.clientWidth);
    if (maximum <= 1) return;
    const tab = Array.from(strip.querySelectorAll<HTMLElement>('[data-note-id]'))
      .find(element => element.dataset.noteId === note.id);
    if (!tab) return;
    const stripRect = strip.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    const margin = 8;
    const left = stripRect.left + margin;
    const right = stripRect.right - margin;
    let delta = 0;
    if (tabRect.width > right - left || tabRect.left < left) delta = tabRect.left - left;
    else if (tabRect.right > right) delta = tabRect.right - right;
    // Move only this strip. Native scrollIntoView can also scroll the editor
    // and its ancestors, and smooth scrolling competes with note hydration.
    if (delta !== 0) {
      tabWheelCancelRef.current?.();
      strip.scrollLeft = Math.max(0, Math.min(maximum, strip.scrollLeft + delta));
    }
  }, [note?.id]);
  useLayoutEffect(() => {
    const strip = tabStripRef.current;
    if (!strip) return;
    const syncTabs = () => { revealActiveTab(); updateTabEdges(); };
    syncTabs();
    const observer = new ResizeObserver(syncTabs);
    observer.observe(strip);
    strip.querySelectorAll('.editor-tab').forEach(tab => observer.observe(tab));
    return () => observer.disconnect();
  }, [openNoteIds, tabsWidthMode, revealActiveTab, updateTabEdges]);
  const clearTabHoverRevealTimer = useCallback(() => {
    if (tabHoverRevealTimerRef.current !== null) {
      clearTimeout(tabHoverRevealTimerRef.current);
      tabHoverRevealTimerRef.current = null;
    }
  }, []);
  const handleTabStripScroll = useCallback(() => {
    clearTabHoverRevealTimer();
    if (tabScrollIdleTimerRef.current !== null) clearTimeout(tabScrollIdleTimerRef.current);
    tabScrollIdleTimerRef.current = setTimeout(() => {
      tabScrollIdleTimerRef.current = null;
    }, TAB_HOVER_REVEAL_MS);
    updateTabEdges();
  }, [clearTabHoverRevealTimer, updateTabEdges]);
  const handleTabStripPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!suppressTabRevealUntilMoveRef.current) return;
    const origin = tabRevealPointerOriginRef.current;
    if (!origin || Math.abs(event.clientX - origin.x) >= 3 || Math.abs(event.clientY - origin.y) >= 3) {
      suppressTabRevealUntilMoveRef.current = false;
      tabRevealPointerOriginRef.current = null;
    }
  }, []);
  const handleTabStripPointerLeave = useCallback(() => {
    clearTabHoverRevealTimer();
    suppressTabRevealUntilMoveRef.current = false;
    tabRevealPointerOriginRef.current = null;
  }, [clearTabHoverRevealTimer]);
  const scrollTabs = useCallback((direction: -1 | 1) => {
    const strip = tabStripRef.current;
    if (!strip) return;
    tabWheelCancelRef.current?.();
    strip.scrollBy({
      left: direction * Math.max(120, strip.clientWidth * 0.8),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }, []);
  const tabScrollHoldRef = useRef<{ timer: ReturnType<typeof setTimeout> | null; frame: number | null }>({ timer: null, frame: null });
  const stopTabScroll = useCallback(() => {
    const hold = tabScrollHoldRef.current;
    if (hold.timer !== null) clearTimeout(hold.timer);
    if (hold.frame !== null) cancelAnimationFrame(hold.frame);
    hold.timer = null;
    hold.frame = null;
  }, []);
  const startTabScroll = useCallback((event: ReactPointerEvent<HTMLButtonElement>, direction: -1 | 1) => {
    if (event.button !== 0) return;
    clearTabHoverRevealTimer();
    stopTabScroll();
    event.currentTarget.setPointerCapture(event.pointerId);
    scrollTabs(direction);
    tabScrollHoldRef.current.timer = setTimeout(() => {
      tabScrollHoldRef.current.timer = null;
      let previous = performance.now();
      const advance = (now: number) => {
        const strip = tabStripRef.current;
        if (!strip) { stopTabScroll(); return; }
        const maximum = Math.max(0, strip.scrollWidth - strip.clientWidth);
        const distance = 600 * Math.min(40, now - previous) / 1000;
        previous = now;
        strip.scrollLeft = Math.max(0, Math.min(maximum, strip.scrollLeft + direction * distance));
        if ((direction < 0 && strip.scrollLeft <= 0) || (direction > 0 && strip.scrollLeft >= maximum)) {
          stopTabScroll();
          return;
        }
        tabScrollHoldRef.current.frame = requestAnimationFrame(advance);
      };
      tabScrollHoldRef.current.frame = requestAnimationFrame(advance);
    }, 300);
  }, [clearTabHoverRevealTimer, scrollTabs, stopTabScroll]);
  useEffect(() => {
    window.addEventListener('blur', stopTabScroll);
    return () => { window.removeEventListener('blur', stopTabScroll); stopTabScroll(); };
  }, [stopTabScroll]);
  const [draggingTabId, setDraggingTabId] = useState<string | null>(null);
  const draggingTabIdRef = useRef<string | null>(null);
  const [tabDropHint, setTabDropHint] = useState<{ id: string; edge: 'before' | 'after' } | null>(null);
  const [tabContextMenu, setTabContextMenu] = useState<{ x: number; y: number; tabId: string } | null>(null);
  useExclusiveMenu(tabContextMenu !== null, () => setTabContextMenu(null));

  const clearTabDrag = useCallback(() => {
    pressedTabRef.current = null;
    draggingTabIdRef.current = null;
    setDraggingTabId(null);
    setTabDropHint(null);
    document.documentElement.classList.remove('tab-dragging');
  }, []);

  const handleTabMouseEnter = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (draggingTabIdRef.current) return;
    const tab = e.currentTarget;
    const pointerPos = { x: e.clientX, y: e.clientY };
    const container = tab.querySelector<HTMLElement>('.editor-tab-title');
    const text = tab.querySelector<HTMLElement>('.editor-tab-title-text');
    if (tabsMarqueeEnabled && container && text) {
      const overflow = text.scrollWidth - container.clientWidth;
      if (overflow > 2) {
        const travel = overflow + 12;
        text.style.setProperty('--marquee-dist', `${travel}px`);
        const duration = computeTabMarqueeDuration(travel);
        text.style.setProperty('--marquee-duration', `${duration}s`);
        text.classList.add('is-marquee');
        container.classList.add('has-marquee');
      }
    }

    clearTabHoverRevealTimer();
    const strip = tabStripRef.current;
    if (
      !strip ||
      strip.scrollWidth <= strip.clientWidth + 2 ||
      suppressTabRevealUntilMoveRef.current ||
      tabScrollIdleTimerRef.current !== null ||
      tabScrollHoldRef.current.frame !== null
    ) {
      return;
    }

    tabHoverRevealTimerRef.current = setTimeout(() => {
      tabHoverRevealTimerRef.current = null;
      const activeStrip = tabStripRef.current;
      if (
        !activeStrip ||
        !tab.isConnected ||
        !tab.matches(':hover') ||
        draggingTabIdRef.current ||
        suppressTabRevealUntilMoveRef.current ||
        tabScrollIdleTimerRef.current !== null ||
        tabScrollHoldRef.current.frame !== null
      ) {
        return;
      }
      const delta = computeClippedTabScrollDelta(
        tab.getBoundingClientRect(),
        activeStrip.getBoundingClientRect()
      );
      if (delta !== 0) {
        suppressTabRevealUntilMoveRef.current = true;
        tabRevealPointerOriginRef.current = pointerPos;
        activeStrip.scrollBy({
          left: delta,
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        });
      }
    }, TAB_HOVER_REVEAL_MS);
  }, [clearTabHoverRevealTimer, tabsMarqueeEnabled]);

  const handleTabMouseLeave = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    clearTabHoverRevealTimer();
    const tab = e.currentTarget;
    const container = tab.querySelector<HTMLElement>('.editor-tab-title');
    const text = tab.querySelector<HTMLElement>('.editor-tab-title-text');
    if (text) {
      text.classList.remove('is-marquee');
      text.style.removeProperty('--marquee-dist');
      text.style.removeProperty('--marquee-duration');
    }
    if (container) {
      container.classList.remove('has-marquee');
    }
  }, [clearTabHoverRevealTimer]);

  useEffect(() => {
    if (!tabContextMenu) return;
    const closeMenu = () => setTabContextMenu(null);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu();
      }
    };
    window.addEventListener('mousedown', closeMenu);
    window.addEventListener('resize', closeMenu);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', closeMenu);
      window.removeEventListener('resize', closeMenu);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [tabContextMenu]);

  useEffect(() => {
    const allowDrop = (e: DragEvent) => {
      if (!draggingTabIdRef.current) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    };
    document.addEventListener('dragenter', allowDrop);
    document.addEventListener('dragover', allowDrop);
    return () => {
      document.removeEventListener('dragenter', allowDrop);
      document.removeEventListener('dragover', allowDrop);
      document.documentElement.classList.remove('tab-dragging');
    };
  }, []);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const minimapRef = useRef<HTMLDivElement>(null);

  // ─── Minimap state ──────────────────────────────────────────────
  const minimapIndicatorRef = useRef<HTMLDivElement>(null);
  const minimapContentRef = useRef<HTMLDivElement>(null);
  const minimapPanRef = useRef<HTMLDivElement>(null);
  const showMinimapRef = useRef(showMinimap);
  showMinimapRef.current = showMinimap; // mantener actualizado para callbacks estables
  // El BubbleMenu de TipTap mueve su nodo al popper de tippy: desmontarlo
  // con el editor vivo rompe el DOM (NotFoundError). Nunca se desmonta;
  // su visibilidad se gobierna con shouldShow mediante estos refs (incluido
  // readOnly: al entrar a Papelera el editor pasa a solo lectura pero el
  // menú sigue montado y simplemente deja de mostrarse).
  const showFloatingToolbarRef = useRef(showFloatingToolbar);
  showFloatingToolbarRef.current = showFloatingToolbar;
  const textBubbleMenuRef = useRef<TippyInstance | null>(null);
  const contextMenuOpenRef = useRef(false);
  const dismissedTextSelectionRef = useRef<Selection | null>(null);
  const [imageToolbarDismissed, setImageToolbarDismissed] = useState(false);
  const [tableToolbarDismissed, setTableToolbarDismissed] = useState(false);
  const dismissedTablePositionRef = useRef<number | null>(null);
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  const editorRef = useRef<Editor | null>(null); // inicializado con null; editor se declara más abajo
  const hideTextToolbarForContextMenu = useCallback(() => {
    const ed = editorRef.current;
    if (ed && !ed.isDestroyed) dismissedTextSelectionRef.current = ed.state.selection;
    textBubbleMenuRef.current?.hide();
  }, []);
  // Spellcheck progresivo: el editor nace con spellcheck="false" y se activa
  // un instante después de hidratar cada nota. Con "true" desde la creación,
  // Chromium inicializa el corrector y escanea el documento justo al entrar,
  // y el caret no aparece hasta que el escaneo termina.
  const spellcheckOnRef = useRef(false);
  const spellcheckTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Click izquierdo presionado dentro del editor: arrastre de selección en
  // curso. Mientras dure, shouldShow de la barra flotante devuelve false.
  const isDragSelectingRef = useRef(false);
  // Teclas modificadoras (Shift, Ctrl, Alt, Meta) pulsadas/mantenidas durante
  // una selección. La barra flotante no se muestra hasta soltar el modificador.
  const isModifierSelectingRef = useRef(false);
  // Posición del mouse al iniciar el arrastre, para distinguir un clic
  // simple (colapsar la selección en el punto del clic) de un arrastre real.
  const dragStartPointRef = useRef<{ x: number; y: number } | null>(null);

  /** Activa spellcheck tras el primer pintado del contenido hidratado. */
  const enableSpellcheckSoon = useCallback((delayMs = 400) => {
    if (spellcheckTimer.current) clearTimeout(spellcheckTimer.current);
    spellcheckTimer.current = setTimeout(() => {
      spellcheckTimer.current = null;
      const ed = editorRef.current;
      if (!ed || ed.isDestroyed || spellcheckOnRef.current) return;
      spellcheckOnRef.current = true;
      // Reaplica editorProps para que PM recalcule el atributo ya (si no,
      // esperaría a la próxima transacción).
      try { ed.view.setProps(ed.options.editorProps); } catch { /* vista no lista */ }
    }, delayMs);
  }, []);

  // Al soltar el click tras un arrastre de selección, mostrar la barra
  // flotante. BubbleMenuPlugin reevalúa shouldShow solo en transacciones que
  // cambian selección o documento (handleDebouncedUpdate sale temprano si
  // nada cambió), y el mouseup no dispara ninguna: colapsar y restaurar la
  // selección en dos transacciones consecutivas lo obliga a reevaluar ya con
  // el arrastre terminado.
  //
  // Ese truco solo es válido tras un arrastre real. Aplicado también al clic
  // simple devolvía la selección intacta, así que pulsar sobre un texto ya
  // seleccionado no dejaba el caret donde se hizo clic. Por eso aquí solo se
  // fuerza la reevaluación cuando el puntero se movió: en un clic simple
  // ProseMirror ya colapsa la selección de forma nativa, con el caret en el
  // punto pulsado.
  useEffect(() => {
    const onMouseUp = (event: MouseEvent) => {
      if (!isDragSelectingRef.current) return;
      isDragSelectingRef.current = false;
      const start = dragStartPointRef.current;
      dragStartPointRef.current = null;
      const ed = editorRef.current;
      if (!ed || ed.isDestroyed) return;
      // Clic simple: ProseMirror ya colapsó la selección con el caret en el
      // punto pulsado. No hay que tocar nada.
      refreshBubbleMenuAfterDrag(ed, start, event);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'Shift' ||
        event.key === 'Control' ||
        event.key === 'Alt' ||
        event.key === 'Meta' ||
        event.shiftKey ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey
      ) {
        isModifierSelectingRef.current = true;
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (!event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) {
        const wasModifierActive = isModifierSelectingRef.current;
        isModifierSelectingRef.current = false;
        if (wasModifierActive) {
          const ed = editorRef.current;
          if (ed && !ed.isDestroyed && !ed.state.selection.empty) {
            const text = ed.state.doc.textBetween(ed.state.selection.from, ed.state.selection.to);
            if (text.trim().length > 0) {
              refreshBubbleMenu(ed);
            }
          }
        }
      }
    };

    const onBlur = () => {
      isModifierSelectingRef.current = false;
      isDragSelectingRef.current = false;
    };

    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('keydown', onKeyDown, { capture: true });
    window.addEventListener('keyup', onKeyUp, { capture: true });
    window.addEventListener('blur', onBlur);

    return () => {
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      window.removeEventListener('keyup', onKeyUp, { capture: true });
      window.removeEventListener('blur', onBlur);
    };
  }, []);
  const [minimapScale, setMinimapScale] = useState(0.075);
  const minimapScaleRef = useRef(0.075);
  const [minimapMenu, setMinimapMenu] = useState<{ x: number; y: number } | null>(null);
  const [gutterMenu, setGutterMenu] = useState<{ x: number; y: number } | null>(null);
  const MINIMAP_WIDTH = 96;

  // Cerrar el menú contextual del minimapa al hacer click en cualquier sitio
  useEffect(() => {
    if (!minimapMenu) return;
    const close = () => setMinimapMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('contextmenu', close);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('contextmenu', close);
    };
  }, [minimapMenu]);

  // Cerrar el menú contextual de la barra de líneas al hacer click en cualquier sitio
  useEffect(() => {
    if (!gutterMenu) return;
    const close = () => setGutterMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('contextmenu', close);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('contextmenu', close);
    };
  }, [gutterMenu]);

  const openGutterMenu = (clientX: number, clientY: number) => {
    const MENU_WIDTH = 180;
    const MENU_HEIGHT = 48;
    const margin = 10;
    let x = clientX;
    let y = clientY;
    if (x + MENU_WIDTH + margin > window.innerWidth) {
      x = window.innerWidth - MENU_WIDTH - margin;
    }
    if (y + MENU_HEIGHT + margin > window.innerHeight) {
      y = window.innerHeight - MENU_HEIGHT - margin;
    }
    setGutterMenu({ x: Math.max(margin, x), y: Math.max(margin, y) });
  };

  const minimapIndicatorFrame = useRef(0);
  const minimapMirrorRef = useRef<ReturnType<typeof createMinimapMirror> | null>(null);
  const minimapDragCleanup = useRef<(() => void) | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const readMinimapGeometry = useCallback(() => {
    const el = scrollContainerRef.current;
    const mm = minimapRef.current;
    const content = minimapContentRef.current;
    if (!el || !mm || !content) return null;
    return getMinimapGeometry({
      total: el.scrollHeight, view: el.clientHeight, top: el.scrollTop,
      contentHeight: content.offsetHeight, scale: minimapScaleRef.current,
      height: mm.clientHeight,
    });
  }, []);

  // Coalesce scroll, resize and snapshot updates without re-rendering React.
  const updateMinimapIndicator = useCallback(() => {
    if (minimapIndicatorFrame.current || !showMinimapRef.current) return;
    minimapIndicatorFrame.current = requestAnimationFrame(() => {
      minimapIndicatorFrame.current = 0;
      if (!showMinimapRef.current) return;
      const geometry = readMinimapGeometry();
      const indicator = minimapIndicatorRef.current;
      const pan = minimapPanRef.current;
      if (!geometry || !indicator || !pan) return;
      pan.style.transform = `translateY(${-geometry.pan}px)`;
      indicator.style.display = 'block';
      indicator.style.top = `${geometry.indicatorTop}px`;
      indicator.style.height = `${geometry.indicatorHeight}px`;
    });
  }, [readMinimapGeometry]);

  const minimapSyncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const minimapSyncFrame = useRef(0);
  const minimapSyncIdle = useRef<number | null>(null);
  const cancelMinimapSync = useCallback(() => {
    if (minimapSyncTimer.current) clearTimeout(minimapSyncTimer.current);
    if (minimapSyncFrame.current) cancelAnimationFrame(minimapSyncFrame.current);
    if (minimapSyncIdle.current !== null) cancelIdleCallback(minimapSyncIdle.current);
    minimapSyncTimer.current = null;
    minimapSyncFrame.current = 0;
    minimapSyncIdle.current = null;
  }, []);
  const syncMinimapHtml = useCallback((immediate = false): void => {
    if (!showMinimapRef.current) return;
    const run = () => {
      if (minimapSyncFrame.current) cancelAnimationFrame(minimapSyncFrame.current);
      if (minimapSyncIdle.current !== null) cancelIdleCallback(minimapSyncIdle.current);
      minimapSyncIdle.current = null;
      // Preserve the editor's first frame and coalesce rapid tab changes.
      minimapSyncFrame.current = requestAnimationFrame(() => {
        minimapSyncFrame.current = 0;
        const copySnapshot = () => {
          minimapSyncIdle.current = null;
          minimapSyncFrame.current = 0;
          const target = minimapContentRef.current;
          const source = editorRef.current?.view?.dom as HTMLElement | undefined;
          if (!showMinimapRef.current || !target || !source) return;
          let mirror = minimapMirrorRef.current;
          if (!mirror || mirror.source !== source || mirror.target !== target) {
            mirror?.destroy();
            mirror = createMinimapMirror(source, target, () => syncMinimapHtml());
            minimapMirrorRef.current = mirror;
          }
          mirror.flush();
          updateMinimapIndicator();
        };
        if (typeof requestIdleCallback === 'function') {
          minimapSyncIdle.current = requestIdleCallback(copySnapshot, { timeout: 200 });
        } else {
          minimapSyncFrame.current = requestAnimationFrame(copySnapshot);
        }
      });
    };
    if (minimapSyncTimer.current) clearTimeout(minimapSyncTimer.current);
    minimapSyncTimer.current = null;
    if (immediate) run();
    else minimapSyncTimer.current = setTimeout(run, 400);
  }, [updateMinimapIndicator]);

  // Same width and wrapping as the rich editor. Preview image loads also
  // change geometry, even when they finish after the editor's own images.
  useEffect(() => {
    if (!showMinimap) return;
    const updateScale = () => {
      const prose = editorRef.current?.view?.dom as HTMLElement | undefined;
      if (!prose) return;
      // Keep fractional widths so images and line wrapping match after resize.
      const editorWidth = prose.getBoundingClientRect().width;
      if (editorWidth > 0) {
        const next = MINIMAP_WIDTH / editorWidth;
        minimapScaleRef.current = next;
        setMinimapScale(next);
        updateMinimapIndicator();
      }
    };
    updateScale();
    const observer = new ResizeObserver(updateScale);
    const prose = editorRef.current?.view?.dom as HTMLElement | undefined;
    if (prose) observer.observe(prose);
    if (scrollContainerRef.current) observer.observe(scrollContainerRef.current);
    if (minimapContentRef.current) observer.observe(minimapContentRef.current);
    return () => observer.disconnect();
  }, [showMinimap, note?.id, showLineGutter, updateMinimapIndicator]);

  useEffect(() => {
    if (showMinimap) syncMinimapHtml(true);
    return () => {
      cancelMinimapSync();
      if (minimapIndicatorFrame.current) cancelAnimationFrame(minimapIndicatorFrame.current);
      minimapIndicatorFrame.current = 0;
      minimapMirrorRef.current?.destroy();
      minimapMirrorRef.current = null;
      minimapDragCleanup.current?.();
    };
  }, [showMinimap, syncMinimapHtml, cancelMinimapSync]);

  useEffect(() => {
    if (!showMinimap) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    updateMinimapIndicator();
    el.addEventListener('scroll', updateMinimapIndicator, { passive: true });
    return () => el.removeEventListener('scroll', updateMinimapIndicator);
  }, [showMinimap, note?.id, updateMinimapIndicator]);

  useEffect(() => () => minimapDragCleanup.current?.(), [note?.id]);

  const handleMinimapClick = (event: React.MouseEvent) => {
    const el = scrollContainerRef.current;
    const mm = minimapRef.current;
    const geometry = readMinimapGeometry();
    const scale = minimapScaleRef.current;
    if (!el || !mm || !geometry || scale <= 0) return;
    // Center the position actually shown in the panned preview.
    const y = event.clientY - mm.getBoundingClientRect().top + geometry.pan;
    el.scrollTop = Math.max(0, Math.min(geometry.maxScroll, y / scale - el.clientHeight / 2));
  };

  const handleMinimapIndicatorMouseDown = (event: React.MouseEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const el = scrollContainerRef.current;
    const geometry = readMinimapGeometry();
    if (!el || !geometry || geometry.travel <= 0 || geometry.maxScroll <= 0) return;
    minimapDragCleanup.current?.();
    const startY = event.clientY;
    const startScroll = el.scrollTop;
    let latestY = startY;
    let frame = 0;
    setIsDragging(true);
    const move = () => {
      frame = 0;
      el.scrollTop = Math.max(0, Math.min(geometry.maxScroll,
        startScroll + (latestY - startY) * geometry.maxScroll / geometry.travel));
    };
    const onMove = (ev: MouseEvent) => {
      latestY = ev.clientY;
      if (!frame) frame = requestAnimationFrame(move);
    };
    const stop = (finishPending: boolean) => {
      if (frame) {
        cancelAnimationFrame(frame);
        if (finishPending) move();
        frame = 0;
      }
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      window.removeEventListener('blur', onBlur);
      minimapDragCleanup.current = null;
      setIsDragging(false);
    };
    const onUp = () => stop(true);
    const onBlur = () => stop(false);
    minimapDragCleanup.current = onBlur;
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    window.addEventListener('blur', onBlur);
  };

  // Bind to each actual strip, including replacements when entering/leaving
  // the empty editor. Overflow on the other axis must never consume the wheel.
  const attachTabStrip = useCallback((element: HTMLDivElement | null) => {
    tabStripRef.current = element;
    if (!element) return;
    // Rueda suave: la rueda acumula un destino y un frame anima el scroll
    // hacia él, en lugar de saltar de golpe en cada evento.
    let target: number | null = null;
    let frame = 0;
    const cancel = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      target = null;
    };
    const animate = () => {
      frame = 0;
      if (target === null) return;
      const maximum = Math.max(0, element.scrollWidth - element.clientWidth);
      const goal = Math.max(0, Math.min(maximum, target));
      const current = element.scrollLeft;
      const distance = goal - current;
      if (Math.abs(distance) <= 0.5) {
        element.scrollLeft = goal;
        target = null;
        return;
      }
      element.scrollLeft = current + distance * 0.25;
      frame = requestAnimationFrame(animate);
    };
    const handleWheel = (event: WheelEvent) => {
      const maximum = element.scrollWidth - element.clientWidth;
      if (maximum <= 0 || event.ctrlKey || event.metaKey) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (delta === 0) return;
      const unit = event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? element.clientWidth : 1;
      event.preventDefault();
      const start = target ?? element.scrollLeft;
      const next = Math.max(0, Math.min(maximum, start + delta * unit));
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        cancel();
        element.scrollLeft = next;
        return;
      }
      target = next;
      if (!frame) frame = requestAnimationFrame(animate);
    };
    element.addEventListener('wheel', handleWheel, { passive: false });
    tabWheelCancelRef.current = cancel;
    return () => {
      element.removeEventListener('wheel', handleWheel);
      cancel();
      if (tabWheelCancelRef.current === cancel) tabWheelCancelRef.current = null;
      if (tabStripRef.current === element) tabStripRef.current = null;
    };
  }, []);

  // Sincronizar ref con cada render para que scheduleAutoSave siempre tenga la note actual
  const [pinned, setPinned] = useState(note?.pinned === 1);
  const isFloatingNote = !!(note?.id && openStickyIds.includes(note.id));
  const pinColor = `color-mix(in srgb, ${FILTER_COLORS.favorites} var(--status-color-share, 100%), var(--accent-light))`;
  const floatingColor = `color-mix(in srgb, ${FILTER_COLORS.sticky} var(--status-color-share, 100%), var(--accent-light))`;
  const identityBorder = pinned && isFloatingNote
    ? '1px solid color-mix(in srgb, rgb(var(--pin-rgb, 245, 158, 11)) 55%, rgb(var(--floating-rgb, 34, 211, 238)))'
    : pinned
      ? '1px solid rgba(var(--pin-rgb, 245, 158, 11), 0.30)'
      : isFloatingNote
        ? '1px solid rgba(var(--floating-rgb, 34, 211, 238), 0.30)'
        : '1px solid rgba(255, 255, 255, 0.05)';
  const identityGlow = pinned && isFloatingNote
    ? '0 0 8px rgba(var(--pin-rgb, 245, 158, 11), 0.09), 0 0 8px rgba(var(--floating-rgb, 34, 211, 238), 0.07), inset 0 1px 3px rgba(0,0,0,0.2)'
    : pinned
      ? '0 0 8px rgba(var(--pin-rgb, 245, 158, 11), 0.11), inset 0 1px 3px rgba(0,0,0,0.2)'
      : isFloatingNote
        ? '0 0 8px rgba(var(--floating-rgb, 34, 211, 238), 0.11), inset 0 1px 3px rgba(0,0,0,0.2)'
        : 'inset 0 1px 3px rgba(0,0,0,0.2)';
  const [isRaw, setIsRaw] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [characterMapOpen, setCharacterMapOpen] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const changeCaseCycleRef = useRef(0);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    linkHref?: string;
    suggestions?: string[];
    misspelledWord?: string;
    target?: 'title' | 'editor';
    imageSrc?: string | null;
    hasSelection: boolean;
    hasContent: boolean;
    canPaste: boolean;
    canUndo: boolean;
    canRedo: boolean;
  } | null>(null);
  contextMenuOpenRef.current = contextMenu !== null;
  const contextMenuRef = useRef<HTMLDivElement>(null);
  useExclusiveMenu(contextMenu !== null, () => setContextMenu(null));
  const linkInputMenu = useInputContextMenu(language);
  const [editLinkData, setEditLinkData] = useState<{ href: string } | null>(null);
  const [lineInfo, setLineInfo] = useState({ line: 1, col: 1, total: 1 });
  const [textMetrics, setTextMetrics] = useState({ words: 0, chars: 0, readingTime: 0 });
  const [localTitle, setLocalTitle] = useState(note?.title || '');
  const localTitleRef = useRef(localTitle);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const hasUnsavedChangesRef = useRef(hasUnsavedChanges);
  hasUnsavedChangesRef.current = hasUnsavedChanges;
  const autosaveEnabledRef = useRef(autosaveEnabled);
  autosaveEnabledRef.current = autosaveEnabled;
  const [saveStatus, setSaveStatus] = useState<NoteSaveStatus>(() => (
    note && draftCache[note.id] ? 'pending' : 'saved'
  ));
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(note?.updated_at || null);
  const saveRequestRef = useRef(0);
  const editRevisionRef = useRef(0);

  const markSavePending = useCallback(() => {
    editRevisionRef.current += 1;
    setSaveStatus('pending');
  }, []);

  const pendingSavesRef = useRef(new Set<Promise<boolean>>());
  const persistNote = useCallback((updatedNote: Note): Promise<boolean> => {
    const requestId = ++saveRequestRef.current;
    const revision = editRevisionRef.current;
    setSaveStatus('saving');
    const pendingSave = (async () => {
      try {
        await onSave(updatedNote);
        const isLatestRequest = requestId === saveRequestRef.current;
        if (isLatestRequest) {
          setLastSavedAt(new Date().toISOString());
          const manualDraftRemains = !autosaveEnabledRef.current && hasUnsavedChangesRef.current;
          setSaveStatus(revision === editRevisionRef.current && !manualDraftRemains ? 'saved' : 'pending');
        }
        return isLatestRequest;
      } catch (error) {
        console.error('Failed to save note:', error);
        if (requestId === saveRequestRef.current) {
          if (revision === editRevisionRef.current) isDirtyRef.current = true;
          setSaveStatus('error');
        }
        return false;
      }
    })();
    pendingSavesRef.current.add(pendingSave);
    void pendingSave.then(() => pendingSavesRef.current.delete(pendingSave));
    return pendingSave;
  }, [onSave]);
  const persistNoteRef = useRef(persistNote);
  persistNoteRef.current = persistNote;

  /**
   * Flushes a pending debounce synchronously before the editor can lose its
   * document (blur, note switch, unmount). Autosave persists the note; manual
   * mode at least hands the latest draft to the parent so a fast tab switch
   * cannot drop the edit. Returns the save promise in autosave mode when one
   * was started.
   */
  const flushPendingSave = useCallback((leavingNote?: Note | null): Promise<boolean> | null => {
    const current = leavingNote ?? currentNoteRef.current;
    const ed = editorRef.current;
    const hadSaveTimer = !!saveTimer.current;
    const hadDraftTimer = !!draftSyncTimer.current;
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    if (draftSyncTimer.current) {
      clearTimeout(draftSyncTimer.current);
      draftSyncTimer.current = null;
    }
    if (!current || !ed || ed.isDestroyed || typeof ed.getHTML !== 'function') return null;
    if (autosaveEnabledRef.current) {
      if (!isDirtyRef.current && !hadSaveTimer) return null;
      const html = ed.getHTML();
      isDirtyRef.current = false;
      return persistNoteRef.current({
        ...current,
        title: localTitleRef.current,
        content: html,
        preview: extractPreview(html),
        thumb: extractThumb(html),
      });
    }
    if (!hasUnsavedChangesRef.current && !isDirtyRef.current && !hadDraftTimer) return null;
    isDirtyRef.current = false;
    void onEditDraft?.(current.id, localTitleRef.current, ed.getHTML());
    return null;
  }, [onEditDraft]);

  const updateTitle = (newTitle: string) => {
    newTitle = clampNoteTitle(newTitle);
    setLocalTitle(newTitle);
    localTitleRef.current = newTitle;
    const current = currentNoteRef.current;
    if (current && hydratedNoteIdRef.current === current.id) {
      const updated = { ...current, title: newTitle };
      currentNoteRef.current = updated;
      // Mismo camino con debounce que el cuerpo del editor: persistir por
      // pulsación disparaba IPC + SQL + re-render de las listas por letra.
      markSavePending();
      if (!autosaveEnabled) {
        setHasUnsavedChanges(true);
        hasUnsavedChangesRef.current = true;
      }
      scheduleAutoSave();
    }
  };
  /** El brillo del botón Guardar entra poco después del despliegue (no durante). */
  const [saveShineOn, setSaveShineOn] = useState(false);
  useEffect(() => {
    if (autosaveEnabled || !hasUnsavedChanges) {
      setSaveShineOn(false);
      return;
    }
    const timer = setTimeout(() => setSaveShineOn(true), 250);
    return () => clearTimeout(timer);
  }, [autosaveEnabled, hasUnsavedChanges]);
  const [showLeaveEditorWarning, setShowLeaveEditorWarning] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuAnchorRef = useRef<HTMLButtonElement | null>(null);
  const exportMenuStyle = useWordMenuPosition(showExportMenu, exportMenuAnchorRef, { dropUp: false, minWidth: 300, align: 'right' });
  /** Menú dedicado del nodo video bajo el cursor derecho. */
  const [videoMenu, setVideoMenu] = useState<{ x: number; y: number; pos: number } | null>(null);
  useExclusiveMenu(videoMenu !== null, () => setVideoMenu(null));
  const [videoEdit, setVideoEdit] = useState<{ pos: number; href: string } | null>(null);
  const [isCapsLockActive, setIsCapsLockActive] = useState(false);
  const [isNumLockActive, setIsNumLockActive] = useState(false);
  const [isScrollLockActive, setIsScrollLockActive] = useState(false);
  /** Badge waiting for the system to apply a click toggle. */
  const [pendingBadgeToggle, setPendingBadgeToggle] = useState<'caps' | 'num' | 'insert' | null>(null);
  const pendingBadgeToggleRef = useRef<'caps' | 'num' | 'insert' | null>(null);
  /** Ignore the Insert keydown produced by the badge's own injected press. */
  const insertBadgeToggleUntilRef = useRef(0);
  /** Sobreescritura (tecla INS): al escribir reemplaza el carácter siguiente. */
  const [isOvertype, setIsOvertype] = useState(false);
  const isOvertypeRef = useRef(false);

  // Relee Bloq Mayús / Bloq Num del sistema (tras un toggle por clic).
  const refreshLockBadges = useCallback(async () => {
    if (!window.cyberNotesAPI) return;
    try {
      const [caps, num, scroll] = await Promise.all([
        window.cyberNotesAPI.checkCapsLock?.() ?? Promise.resolve(false),
        window.cyberNotesAPI.checkNumLock?.() ?? Promise.resolve(false),
        window.cyberNotesAPI.checkScrollLock?.() ?? Promise.resolve(false),
      ]);
      setIsCapsLockActive(!!caps);
      setIsNumLockActive(!!num);
      setIsScrollLockActive(!!scroll);
      if (!caps) setTimeLeft(0);
    } catch {
      /* ignorar */
    }
  }, []);

  const toggleLockBadge = useCallback(async (kind: 'caps' | 'num') => {
    if (pendingBadgeToggleRef.current) return;
    pendingBadgeToggleRef.current = kind;
    setPendingBadgeToggle(kind);
    try {
      if (kind === 'caps') await window.cyberNotesAPI?.toggleCapsLock?.().catch(() => false);
      else await window.cyberNotesAPI?.toggleNumLock?.().catch(() => false);
      await refreshLockBadges();
    } finally {
      pendingBadgeToggleRef.current = null;
      setPendingBadgeToggle(null);
    }
  }, [refreshLockBadges]);

  const handleCapsBadgeClick = useCallback(() => { void toggleLockBadge('caps'); }, [toggleLockBadge]);
  const handleNumBadgeClick = useCallback(() => { void toggleLockBadge('num'); }, [toggleLockBadge]);

  // El clic en la insignia INS inyecta una tecla Insert real, como los badges
  // de Caps/Num pasan por el sistema: el watcher detecta el cambio y dispara el
  // aviso y el sonido global. El estado final lo confirma el worker.
  const handleInsBadgeClick = useCallback(async () => {
    if (pendingBadgeToggleRef.current) return;
    pendingBadgeToggleRef.current = 'insert';
    insertBadgeToggleUntilRef.current = Date.now() + 250;
    setPendingBadgeToggle('insert');
    try {
      const next = await window.cyberNotesAPI?.toggleInsertLock?.().catch(() => null);
      if (typeof next === 'boolean') {
        isOvertypeRef.current = next;
        setIsOvertype(next);
      } else {
        // Sin worker del sistema (plataforma no soportada): alternar local.
        setIsOvertype((v) => {
          isOvertypeRef.current = !v;
          return !v;
        });
      }
    } finally {
      pendingBadgeToggleRef.current = null;
      setPendingBadgeToggle(null);
    }
  }, []);
  const [timeLeft, setTimeLeft] = useState(0);
  const [capsToast, setCapsToast] = useState<string | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const prevCapsActiveRef = useRef<boolean | null>(null);
  const capsAutoUnlockPendingRef = useRef(false);
  const prevLockKeysForSoundRef = useRef<{ caps: boolean; num: boolean; scroll: boolean; insert: boolean } | null>(null);
  const [isFocused, setIsFocused] = useState(false);
  // Ref espejo para las decorations del buscador (se leen sin transacción,
  // así no se marca dirty ni se dispara autoguardado al navegar resultados).
  const findDecorRef = useRef<{ query: string; current: number }>({ query: '', current: 0 });
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findIndex, setFindIndex] = useState(0);
  const [findReplace, setFindReplace] = useState('');
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const findInputMenu = useInputContextMenu(language);
  findDecorRef.current = { query: findOpen ? findQuery : '', current: findIndex };

  const openFindBar = useCallback(() => {
    const ed = editorRef.current;
    let seed = '';
    try {
      const sel = ed?.state.selection;
      if (sel && !sel.empty && ed) {
        seed = ed.state.doc.textBetween(sel.from, sel.to, ' ').slice(0, 60);
      }
    } catch {
      /* sin selección usable */
    }
    setFindQuery(seed);
    setFindIndex(0);
    setFindOpen(true);
  }, []);
  /** Menú "Más" y menú contextual de la barra (ocultar selectivo). */
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const moreMenuAnchorRef = useRef<HTMLButtonElement | null>(null);
  const moreMenuStyle = useWordMenuPosition(showMoreMenu, moreMenuAnchorRef, { dropUp: false, minWidth: 240, align: 'right', maxHeight: 320 });
  const [toolbarMenu, setToolbarMenu] = useState<{ x: number; y: number; id: ToolbarItemId; inMore: boolean } | null>(null);
  useExclusiveMenu(toolbarMenu !== null, () => setToolbarMenu(null));
  useExclusiveMenu(showMoreMenu, () => setShowMoreMenu(false));
  const hiddenToolbarSet = useMemo(() => new Set(hiddenToolbarIds.filter(isToolbarItemId)), [hiddenToolbarIds]);
  // Desbordamiento solo como último recurso: si los controles no caben en dos
  // filas, los sobrantes pasan a "Más" en lugar de crear una tercera fila.
  const [toolbarOverflowCount, setToolbarOverflowCount] = useState(0);
  const [toolbarBreakIndex, setToolbarBreakIndex] = useState<number | null>(null);
  const toolbarUnitWidthsRef = useRef(new Map<ToolbarItemId, number>());
  const toolbarWidthScaleRef = useRef(uiScale);

  const openToolbarMenu = useCallback((e: React.MouseEvent, id: ToolbarItemId, inMore: boolean) => {
    e.preventDefault();
    e.stopPropagation();
    const MENU_W = 200;
    const MENU_H = 110;
    const margin = 8;
    setShowMoreMenu(false);
    setToolbarMenu({
      id,
      inMore,
      x: Math.max(margin, Math.min(e.clientX, window.innerWidth - MENU_W - margin)),
      y: Math.max(margin, Math.min(e.clientY, window.innerHeight - MENU_H - margin)),
    });
  }, []);

  const hideToolbarItem = useCallback((id: ToolbarItemId) => {
    setToolbarMenu(null);
    if (hiddenToolbarSet.has(id)) return;
    onHiddenToolbarIdsChange?.([...hiddenToolbarIds.filter(isToolbarItemId), id]);
  }, [hiddenToolbarSet, hiddenToolbarIds, onHiddenToolbarIdsChange]);

  /** Posición del nodo videoEmbed bajo un elemento del DOM (con tolerancia). */
  const findVideoNodePos = useCallback((ed: Editor, el: HTMLElement): number | null => {
    try {
      const pos = ed.view.posAtDOM(el, 0);
      for (const candidate of [pos, pos - 1, pos + 1]) {
        if (candidate < 0) continue;
        const node = ed.state.doc.nodeAt(candidate);
        if (node && node.type.name === 'videoEmbed') return candidate;
      }
    } catch {
      /* DOM no mapeable */
    }
    return null;
  }, []);

  const openVideoMenu = useCallback((x: number, y: number, pos: number) => {
    const margin = 8;
    const MENU_W = 210;
    const MENU_H = 190;
    setVideoMenu({
      pos,
      x: Math.max(margin, Math.min(x, window.innerWidth - MENU_W - margin)),
      y: Math.max(margin, Math.min(y, window.innerHeight - MENU_H - margin)),
    });
  }, []);

  /** Reemplaza el nodo video (editar URL) conservando su posición. */
  const applyVideoEdit = useCallback((pos: number, parsed: ParsedVideo, href: string) => {
    const ed = editorRef.current;
    if (!ed) return;
    setVideoEdit(null);
    ed.chain().focus().setNodeSelection(pos).deleteSelection().insertContent({
      type: 'videoEmbed',
      attrs: { src: parsed.embedUrl, provider: parsed.provider, href, thumb: parsed.thumb || '' },
    }).run();
  }, []);

  const deleteVideoNode = useCallback((pos: number) => {
    const ed = editorRef.current;
    if (!ed) return;
    setVideoMenu(null);
    ed.chain().focus().setNodeSelection(pos).deleteSelection().run();
  }, []);

  const showToolbarItem = useCallback((id: ToolbarItemId) => {
    setToolbarMenu(null);
    onHiddenToolbarIdsChange?.(hiddenToolbarIds.filter((x) => x !== id));
  }, [hiddenToolbarIds, onHiddenToolbarIdsChange]);

  const resetToolbarItems = useCallback(() => {
    setToolbarMenu(null);
    setShowMoreMenu(false);
    onHiddenToolbarIdsChange?.([]);
  }, [onHiddenToolbarIdsChange]);

  // Descarte de los menús de la barra sin overlay bloqueante: clic fuera los
  // cierra, y un segundo clic derecho cae directo sobre el botón de abajo,
  // que abre su propio menú reemplazando al anterior.
  useEffect(() => {
    if (!toolbarMenu && !showMoreMenu) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && moreMenuAnchorRef.current?.contains(target)) return;
      // Los menús desplegables (y su overlay) viven en un portal: interactuar
      // con ellos mantiene abierto "Más"; el overlay sí cuenta como fuera.
      if (target?.closest?.('[data-toolbar-menu],[data-more-menu]')) return;
      if (target?.closest?.('[data-word-menu]') && !target.closest?.('[data-word-menu-overlay]')) return;
      setToolbarMenu(null);
      setShowMoreMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setToolbarMenu(null);
        setShowMoreMenu(false);
      }
    };
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [toolbarMenu, showMoreMenu]);

  // El menú dedicado del video también cierra con Escape, como el resto.
  useEffect(() => {
    if (!videoMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setVideoMenu(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [videoMenu]);

  // Refs sincronizados arriba: garantizan valores frescos dentro de callbacks de TipTap.

  // 1. Initial check on startup / mount
  useEffect(() => {
    const checkInitialCaps = async () => {
      if (window.cyberNotesAPI?.checkCapsLock || window.cyberNotesAPI?.checkNumLock || window.cyberNotesAPI?.checkScrollLock) {
        const [isActive, isNumActive, isScrollActive] = await Promise.all([
          window.cyberNotesAPI.checkCapsLock?.() ?? Promise.resolve(false),
          window.cyberNotesAPI.checkNumLock?.() ?? Promise.resolve(false),
          window.cyberNotesAPI.checkScrollLock?.() ?? Promise.resolve(false),
        ]);
        setIsNumLockActive(isNumActive);
        setIsScrollLockActive(isScrollActive);
        if (isActive) {
          setIsCapsLockActive(true);
          prevCapsActiveRef.current = true;
          if (autoUnlockCapsLock) {
            setTimeLeft(autoUnlockCapsLockTimeout);
          }
        } else {
          prevCapsActiveRef.current = false;
        }
      }
      if (window.cyberNotesAPI?.checkInsertLock) {
        try {
          const insertActive = await window.cyberNotesAPI.checkInsertLock();
          if (typeof insertActive === 'boolean') {
            isOvertypeRef.current = insertActive;
            setIsOvertype(insertActive);
          }
        } catch {
          /* ignore */
        }
      }
    };
    checkInitialCaps();
  }, [autoUnlockCapsLock, autoUnlockCapsLockTimeout]);

  // 2. Keyboard event listeners to capture physical typing updates
  useEffect(() => {
    const handleKeyboardActivity = (e: KeyboardEvent) => {
      const capActive = e.getModifierState && e.getModifierState("CapsLock");
      const numActive = e.getModifierState && e.getModifierState("NumLock");
      const scrollActive = e.getModifierState && e.getModifierState("ScrollLock");
      setIsCapsLockActive(!!capActive);
      setIsNumLockActive(!!numActive);
      setIsScrollLockActive(!!scrollActive);

      if (autoUnlockCapsLock && capActive) {
        setTimeLeft(autoUnlockCapsLockTimeout);
      } else {
        setTimeLeft(0);
      }
    };

    window.addEventListener('keydown', handleKeyboardActivity, true);
    window.addEventListener('keyup', handleKeyboardActivity, true);

    return () => {
      window.removeEventListener('keydown', handleKeyboardActivity, true);
      window.removeEventListener('keyup', handleKeyboardActivity, true);
    };
  }, [autoUnlockCapsLock, autoUnlockCapsLockTimeout]);

  // 3. Toast solo si nosotros apagamos Caps (no si el usuario lo hace a mano)
  useEffect(() => {
    if (prevCapsActiveRef.current === null) {
      prevCapsActiveRef.current = isCapsLockActive;
      return;
    }

    if (prevCapsActiveRef.current !== isCapsLockActive) {
      if (!isCapsLockActive && capsAutoUnlockPendingRef.current) {
        capsAutoUnlockPendingRef.current = false;
        setCapsToast(TRANSLATIONS[language].editor.capsLockToastAuto);
        if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
        toastTimeoutRef.current = setTimeout(() => {
          setCapsToast(null);
          toastTimeoutRef.current = null;
        }, 3600);
      } else if (!isCapsLockActive) {
        // Apagado manual: no toast
        capsAutoUnlockPendingRef.current = false;
      }
      prevCapsActiveRef.current = isCapsLockActive;
    }
  }, [isCapsLockActive, language]);

  // Reportar estado Caps Lock a TitleBar
  useEffect(() => {
    onCapsStatusChange?.({ active: isCapsLockActive, timeLeft });
  }, [isCapsLockActive, timeLeft, onCapsStatusChange]);

  // Limpiar indicador al desmontar
  useEffect(() => {
    return () => onCapsStatusChange?.({ active: false, timeLeft: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 3.5 Shared lock-key sound for app scope: plays for the keys enabled in
  //     "Notified keys" whenever their state changes while the app is active.
  useEffect(() => {
    const next = { caps: isCapsLockActive, num: isNumLockActive, scroll: isScrollLockActive, insert: isOvertype };
    const changed = changedNotifiedLockKeys(prevLockKeysForSoundRef.current, next, notifiedLockKeys);
    prevLockKeysForSoundRef.current = next;
    if (changed.length === 0) return;
    if (capsLockSoundScope !== 'app') return;
    if (!capsLockSoundEnabled) return;
    if (!capsLockSound || capsLockSound === 'off') return;
    playSynthSound(capsLockSound);
  }, [isCapsLockActive, isNumLockActive, isScrollLockActive, isOvertype, capsLockSound, capsLockSoundEnabled, capsLockSoundScope, notifiedLockKeys]);

  // 3.6 Global lock keys from background watcher: keep UI + timer in sync and
  //     play the shared sound for the notified keys. The watcher also polls
  //     Insert via GetKeyState(VK_INSERT), so INS toasts and sounds work even
  //     when the key is pressed outside the editor.
  useEffect(() => {
    if (capsLockSoundScope !== 'global') return;
    if (!window.cyberNotesAPI?.onLockKeyChanged) return;

    const unsubscribe = window.cyberNotesAPI.onLockKeyChanged((change) => {
      if (!change) return;
      const { active, key: kind } = change;
      if (kind === 'caps') {
        setIsCapsLockActive(active);
        if (active && autoUnlockCapsLock) {
          setTimeLeft(autoUnlockCapsLockTimeout);
        } else {
          setTimeLeft(0);
        }
      } else if (kind === 'num') {
        setIsNumLockActive(active);
      } else if (kind === 'scroll') {
        setIsScrollLockActive(active);
      } else if (kind === 'insert') {
        // The watcher also polls Insert outside the editor, so keep the
        // overtype badge in sync with the real system toggle.
        isOvertypeRef.current = active;
        setIsOvertype(active);
      }
      if (capsLockSoundEnabled && capsLockSound && capsLockSound !== 'off' && notifiedLockKeys.includes(kind)) {
        playSynthSound(capsLockSound);
      }
    });
    return unsubscribe;
  }, [capsLockSoundScope, capsLockSound, capsLockSoundEnabled, autoUnlockCapsLock, autoUnlockCapsLockTimeout, notifiedLockKeys]);

  // 3.7 Resync lock keys when returning to the app (tray / other window).
  // Covers missed IPC while hidden and app-scope (no global worker).
  useEffect(() => {
    const syncCapsFromSystem = async () => {
      if (!window.cyberNotesAPI?.checkCapsLock && !window.cyberNotesAPI?.checkNumLock && !window.cyberNotesAPI?.checkScrollLock && !window.cyberNotesAPI?.checkInsertLock) return;
      try {
        const [active, numActive, scrollActive, insertActive] = await Promise.all([
          window.cyberNotesAPI.checkCapsLock?.() ?? Promise.resolve(false),
          window.cyberNotesAPI.checkNumLock?.() ?? Promise.resolve(false),
          window.cyberNotesAPI.checkScrollLock?.() ?? Promise.resolve(false),
          window.cyberNotesAPI.checkInsertLock?.() ?? Promise.resolve(null),
        ]);
        setIsCapsLockActive(active);
        setIsNumLockActive(numActive);
        setIsScrollLockActive(scrollActive);
        if (typeof insertActive === 'boolean') {
          isOvertypeRef.current = insertActive;
          setIsOvertype(insertActive);
        }
        if (!active) {
          setTimeLeft(0);
        } else if (autoUnlockCapsLock) {
          // Only (re)start countdown if we weren't already counting.
          setTimeLeft(prev => (prev > 0 ? prev : autoUnlockCapsLockTimeout));
        }
      } catch {
        /* ignore */
      }
    };

    const onFocus = () => { void syncCapsFromSystem(); };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void syncCapsFromSystem();
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [autoUnlockCapsLock, autoUnlockCapsLockTimeout]);

  // 4. Isolated cleanup for toast timeout on component unmount
  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    };
  }, []);

  // 5. Countdown timer loop effect
  useEffect(() => {
    if (!autoUnlockCapsLock || !isCapsLockActive || timeLeft <= 0) return;

    const timer = setTimeout(() => {
      setTimeLeft(prev => prev - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [autoUnlockCapsLock, isCapsLockActive, timeLeft]);

  // 6. Unlock Caps Lock trigger effect when countdown hits 0 (Unconditional visual reset!)
  //    Also handles "Instantly" mode (autoUnlockCapsLockTimeout === 0) where the
  //    unlock must fire immediately as soon as Caps Lock is detected as active.
  useEffect(() => {
    if (autoUnlockCapsLock && isCapsLockActive && timeLeft === 0) {
      const triggerUnlock = async () => {
        // Marca el apagado como automático (para el toast)
        capsAutoUnlockPendingRef.current = true;
        // Unconditionally clear visual indicators immediately!
        setIsCapsLockActive(false);

        if (window.cyberNotesAPI && window.cyberNotesAPI.unlockCapsLock) {
          await window.cyberNotesAPI.unlockCapsLock();
        }
      };
      triggerUnlock();
    }
  }, [autoUnlockCapsLock, isCapsLockActive, timeLeft, autoUnlockCapsLockTimeout]);

  useEffect(() => {
    // Escuchar el menú contextual desde Electron
    let unregisterContext: (() => void) | undefined;
    if (window.cyberNotesAPI && window.cyberNotesAPI.onContextMenuData) {
      unregisterContext = window.cyberNotesAPI.onContextMenuData((data) => {
        // Usamos las coordenadas reales del ratón (capturadas globalmente)
        const mousePos = getLastPointerPosition({ x: data.x, y: data.y });
        
        const timeDiff = Date.now() - lastContextMenuTimeRef.current;
        if (timeDiff > 200) {
          return;
        }

        hideTextToolbarForContextMenu();

        // Clic derecho sobre un video: menú dedicado (editar/borrar) en vez
        // del contextual habitual, para no mezclar acciones de texto.
        const downEl = getLastPointerTarget();
        const videoEl = downEl?.closest?.('.video-embed') as HTMLElement | null;
        if (videoEl && editorRef.current) {
          const videoPos = findVideoNodePos(editorRef.current, videoEl);
          if (videoPos !== null) {
            try {
              editorRef.current.commands.setNodeSelection(videoPos);
            } catch {
              /* selección opcional */
            }
            setContextMenu(null);
            openVideoMenu(mousePos.x, mousePos.y, videoPos);
            return;
          }
        }

        // El reposicionamiento dentro de la ventana lo afina useLayoutEffect tras medir el menú.
        const target = lastContextMenuTargetRef.current;
        let hasSelection = false;
        let hasContent = false;
        let canUndo = false;
        let canRedo = false;
        let imageSrc: string | null = null;

        if (target === 'title') {
          const input = titleInputRef.current;
          if (input) {
            hasSelection = input.selectionStart !== input.selectionEnd;
            hasContent = (input.value?.length ?? 0) > 0;
          }
          // queryCommandEnabled('undo') suele devolver true sin historial real → no exponer undo/redo aquí.
          // El input sigue soportando Ctrl+Z nativo.
          canUndo = false;
          canRedo = false;
        } else if (editorRef.current) {
          const ed = editorRef.current;
          const { from, to } = ed.state.selection;
          hasSelection = from !== to;
          hasContent = ed.state.doc.textContent.length > 0;
          canUndo = ed.can().undo();
          canRedo = ed.can().redo();
          // La URL puede repetirse. Resolver el elemento pulsado a su posición
          // real evita seleccionar o borrar la primera copia de otra imagen.
          const img = lastContextMenuElementRef.current?.closest('img:not(.ProseMirror-separator)');
          if (img && ed.view.dom.contains(img)) {
            let imagePos: number | null = null;
            if (img.parentElement) {
              const childIdx = Array.from(img.parentElement.childNodes).indexOf(img);
              if (childIdx !== -1) {
                try {
                  const pPos = ed.view.posAtDOM(img.parentElement, childIdx);
                  if (ed.state.doc.nodeAt(pPos)?.type.name === 'image') imagePos = pPos;
                } catch {
                  /* fallback */
                }
              }
            }
            if (imagePos === null) {
              try {
                const pos = ed.view.posAtDOM(img, 0);
                for (const candidate of [pos, pos - 1, pos + 1]) {
                  if (candidate >= 0 && ed.state.doc.nodeAt(candidate)?.type.name === 'image') {
                    imagePos = candidate;
                    break;
                  }
                }
              } catch {
                /* fallback */
              }
            }
            if (imagePos !== null) ed.commands.setNodeSelection(imagePos);
          }
          const selection = ed.state.selection;
          if (selection instanceof NodeSelection && selection.node.type.name === 'image') {
            imageSrc = selection.node.attrs.src || null;
            hasSelection = true;
          }
        }

        setContextMenu({
          x: mousePos.x,
          y: mousePos.y,
          linkHref: data.linkURL,
          suggestions: data.suggestions || [],
          misspelledWord: data.misspelledWord || '',
          target,
          imageSrc,
          hasSelection: hasSelection || !!imageSrc,
          hasContent,
          canPaste: false,
          canUndo,
          canRedo,
        });

        // Las imágenes nativas no tienen por qué incluir texto en el portapapeles.
        const canPaste = target === 'editor' && navigator.clipboard.read
          ? navigator.clipboard.read().then(items => items.some(item =>
            item.types.some(type => type.startsWith('image/') || type === 'text/plain' || type === 'text/html')))
          : navigator.clipboard.readText().then(text => text.length > 0);
        canPaste
          .then(available => {
            setContextMenu(cm => (cm ? { ...cm, canPaste: available } : cm));
          })
          .catch(() => {
            // Sin permiso de clipboard: permitir pegar (el SO puede gestionar el paste)
            setContextMenu(cm => (cm ? { ...cm, canPaste: true } : cm));
          });
      });
    }
    
    return () => {
      if (unregisterContext) unregisterContext();
    };
  }, [findVideoNodePos, hideTextToolbarForContextMenu, openVideoMenu]);

  // Reposiciona el menú contextual para que no se desborde de la ventana.
  // Mide el tamaño real (su ancho varía: sugerencias, "agregar al diccionario", etc.).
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

  // Placeholder resolves through a ref so language switches update in place
  // without recreating the editor or leaking a global window property.
  const languageRef = useRef(language);
  languageRef.current = language;

  const editor = useEditor({
    editable: !readOnly,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        codeBlock: false,
        blockquote: false,
      }),
      CopyableCodeBlock,
      CopyableBlockquote,
      CustomImage.configure({
        allowBase64: true,
        inline: true,
        HTMLAttributes: {
          class: 'editor-image',
        },
      }),
      ImageCaret,
      Link.configure({
        openOnClick: true,
        autolink: true,
        // false: al pegar una URL sobre una selección, reemplaza el texto en vez
        // de aplicar el enlace al texto seleccionado ("adoptarlo"). autolink sigue
        // haciendo clicable la URL pegada.
        linkOnPaste: false,
        HTMLAttributes: {
          target: '_blank',
          rel: 'noopener noreferrer',
        },
      }),
      Placeholder.configure({
        placeholder: () => TRANSLATIONS[languageRef.current].editor.placeholderBody,
      }),
      Underline,
      Highlight.configure({ multicolor: false }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      CustomTextStyle,
      VideoEmbed,
    ],
    editorProps: {
      // Función de estado: PM la reevalúa en cada update/setProps, así el
      // flag del ref se refleja sin recrear el editor (los atributos como
      // objeto fijo reaplicarían el valor viejo en cada render de TipTap).
      attributes: () => ({
        spellcheck: spellcheckOnRef.current ? 'true' : 'false',
      }),
      // Resaltado del buscador en nota (no toca el documento).
      decorations: (state) => buildFindDecos(state.doc, findDecorRef.current.query, findDecorRef.current.current),
      handleDOMEvents: {
        cut: (_view, event) => {
          const ed = editorRef.current;
          const selection = _view.state.selection;
          if (!ed || !(selection instanceof NodeSelection) || selection.node.type.name !== 'image') return false;
          event.preventDefault();
          void cutSelectedImage(ed);
          return true;
        },
        mousedown: (_view, event) => {
          if (event.button === 2) {
            hideTextToolbarForContextMenu();
            const { from, to } = _view.state.selection;
            if (from !== to) {
              // Prevenir que el click derecho colapse la selección de texto existente
              lastContextMenuTargetRef.current = 'editor';
              lastContextMenuTimeRef.current = Date.now();
              event.preventDefault();
              return true;
            }
          }
          // Botón izquierdo: arrastre de selección en curso. La barra flotante
          // no debe asomarse hasta soltar (el mouseup global la reevalúa).
          if (event.button === 0) {
            isDragSelectingRef.current = true;
            dragStartPointRef.current = { x: event.clientX, y: event.clientY };
          }
          return false;
        },
        contextmenu: (_view, _event) => {
          hideTextToolbarForContextMenu();
          const { from, to } = _view.state.selection;
          if (from !== to) {
            // Si ya hay texto seleccionado, preservar la selección activa al hacer click derecho lejos
            lastContextMenuTargetRef.current = 'editor';
            lastContextMenuTimeRef.current = Date.now();
            return true;
          }
          return false;
        },
      },
      handleKeyDown: (_view, event) => {
        // Esc: si hay una imagen seleccionada, colapsa el caret al lado izquierdo de la imagen (estilo Word)
        if (event.key === 'Escape') {
          const selection = _view.state.selection;
          if (selection instanceof NodeSelection && selection.node.type.name === 'image') {
            event.preventDefault();
            const from = selection.from;
            _view.dispatch(_view.state.tr.setSelection(TextSelection.create(_view.state.doc, from)));
            setImageToolbarDismissed(true);
            return true;
          }
        }
        // Shift+Supr conserva el corte nativo. Los demás borrados de una
        // imagen seleccionada comparten el mismo destino explícito del caret.
        if (
          !event.altKey && !(event.key === 'Delete' && event.shiftKey)
          && (event.key === 'Delete' || event.key === 'Backspace')
          && editorRef.current && removeSelectedImage(editorRef.current)
        ) {
          event.preventDefault();
          return true;
        }
        // INS = alternar sobreescritura (el badge INS lo refleja). El clic en
        // el badge ya inyecta la tecla y confirma el estado con el worker, así
        // que su propio keydown no debe alternar una segunda vez.
        if (event.key === 'Insert') {
          event.preventDefault();
          if (Date.now() < insertBadgeToggleUntilRef.current) return true;
          setIsOvertype((v) => {
            isOvertypeRef.current = !v;
            return !v;
          });
          return true;
        }

        // Sobreescritura: al escribir un carácter simple con cursor colapsado,
        // se elimina el carácter siguiente y se deja insertar el nuevo.
        if (
          isOvertypeRef.current
          && !event.ctrlKey && !event.metaKey && !event.altKey
          && event.key.length === 1 && !event.isComposing
        ) {
          const { state, dispatch } = _view;
          if (state.selection.empty) {
            const { $from } = state.selection;
            const after = $from.nodeAfter;
            if (after && after.isText && after.text && $from.parentOffset < $from.parent.content.size) {
              dispatch(state.tr.delete($from.pos, $from.pos + 1));
            }
          }
        }

        // Tab = sangría / espacios; evita saltar el foco a otros controles de la UI.
        // Dentro de tablas se deja pasar: TipTap navega entre celdas.
        if (event.key === 'Tab') {
          const { $from: $tabFrom } = _view.state.selection;
          for (let d = $tabFrom.depth; d > 0; d--) {
            if ($tabFrom.node(d).type.name === 'table') return false;
          }
          event.preventDefault();

          const { state, dispatch } = _view;
          if (event.shiftKey) {
            // Shift+Tab: quitar un tabulador o hasta 4 espacios antes del cursor
            const { $from } = state.selection;
            const before = $from.parent.textBetween(
              Math.max(0, $from.parentOffset - 4),
              $from.parentOffset,
              undefined,
              '\ufffc',
            );
            if (before.endsWith('\t')) {
              dispatch(state.tr.delete($from.pos - 1, $from.pos));
              return true;
            }
            const spaces = before.match(/ +$/)?.[0] ?? '';
            if (spaces.length > 0) {
              const n = Math.min(4, spaces.length);
              dispatch(state.tr.delete($from.pos - n, $from.pos));
              return true;
            }
            return true;
          }

          dispatch(state.tr.insertText('\t'));
          return true;
        }

        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
          event.preventDefault();
          handleManualSave();
          return true;
        }

        // Ctrl+K = diálogo de enlace (la wiki lo documenta y el botón lo anuncia).
        if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'k') {
          event.preventDefault();
          handleSetLink();
          return true;
        }

        // Atajos simples de formato (un solo modificador para lo frecuente).
        if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey) {
          if (!editor) return false;
          const k = event.key.toLowerCase();
          const runFormat = (): boolean => {
            switch (k) {
              case 'd': editor.chain().focus().toggleStrike().run(); break;
              case 'h': editor.chain().focus().toggleHighlight().run(); break;
              case '1': editor.chain().focus().toggleHeading({ level: 1 }).run(); break;
              case '2': editor.chain().focus().toggleHeading({ level: 2 }).run(); break;
              case '7': editor.chain().focus().toggleOrderedList().run(); break;
              case '8': editor.chain().focus().toggleBulletList().run(); break;
              case 'q': editor.chain().focus().toggleBlockquote().run(); break;
              case 'l': editor.chain().focus().setTextAlign('left').run(); break;
              case 'e': editor.chain().focus().setTextAlign('center').run(); break;
              case 'r': editor.chain().focus().setTextAlign('right').run(); break;
              case 'j': editor.chain().focus().setTextAlign('justify').run(); break;
              case 'g': handleInsertImage(); break;
              case ' ':
                editor.chain().focus().clearNodes().unsetAllMarks().run();
                break;
              default: return false;
            }
            return true;
          };
          if (runFormat()) {
            event.preventDefault();
            return true;
          }
        }

        // Atajos simples con Alt (un solo modificador):
        // Alt+F fuente, Alt+T tamaño, Alt+C código, Alt+V video, Alt+M caracteres, Alt+E emojis.
        if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
          const k = event.key.toLowerCase();
          if (k === 'f' || k === 't') {
            event.preventDefault();
            const target = editorRootRef.current?.querySelector(
              k === 'f' ? '[data-word-combo="family"]' : '[data-word-combo="size"] input',
            ) as HTMLElement | null;
            if (k === 'f') target?.click();
            else (target as HTMLInputElement | null)?.focus();
            return true;
          }
          if (k === 'c') {
            event.preventDefault();
            editor?.chain().focus().toggleCodeBlock().run();
            return true;
          }
          if (k === 'v') {
            event.preventDefault();
            const target = editorRootRef.current?.querySelector('[data-word-combo="video"]') as HTMLElement | null;
            target?.click();
            return true;
          }
          if (k === 'm') {
            event.preventDefault();
            setShowMoreMenu(false);
            setCharacterMapOpen((v) => !v);
            return true;
          }
          if (k === 'e') {
            event.preventDefault();
            setShowMoreMenu(false);
            setEmojiPickerOpen((v) => !v);
            return true;
          }
        }

        // Mayús+F3 recorre los cinco estilos disponibles en el selector.
        if (event.key === 'F3' && event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
          event.preventDefault();
          if (editor) {
            const kind = CHANGE_CASE_CYCLE[changeCaseCycleRef.current % CHANGE_CASE_CYCLE.length];
            if (applyChangeCase(editor, kind)) changeCaseCycleRef.current += 1;
          }
          return true;
        }

        // Ctrl+T = abrir el picker de tablas.
        if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 't') {
          event.preventDefault();
          const btn = editorRootRef.current?.querySelector('[data-word-combo="table"]') as HTMLElement | null;
          btn?.click();
          return true;
        }

        if (event.key === 'Escape') {
          const listEl = document.querySelector('[data-notelist-container="true"]') as HTMLElement | null;
          if (listEl) {
            _view.dom.blur();
            listEl.focus();
            return true;
          }
        }

        return false;
      },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
        if (files.length === 0 || !editorRef.current?.isEditable) return false;
        event.preventDefault();
        void insertImageFiles(files);
        return true;
      },
      handleDrop: (_view, event, _slice, moved) => {
        if (moved) return false;
        const files = Array.from(event.dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'));
        if (files.length === 0 || !editorRef.current?.isEditable) return false;
        event.preventDefault();
        void insertImageFiles(files);
        return true;
      },
    },
    content: '',
    // false: el shell completo no se re-renderiza en cada transacción de
    // ProseMirror. Los estados que la UI lee del editor (activos de la barra,
    // undo/redo, atributos de imagen) viven en useEditorState, que re-renderiza
    // solo cuando cambian; los contadores van coalescidos en scheduleMetrics.
    shouldRerenderOnTransaction: false,
    onUpdate: ({ transaction }) => {
      const current = currentNoteRef.current;
      const isHydrated = !!current && hydratedNoteIdRef.current === current.id;
      // Editable/focus updates also emit this event. Only document edits are dirty.
      if (transaction.docChanged && isHydrated) {
        isDirtyRef.current = true;
        scheduleAutoSave();
      }
      scheduleMetrics();
      // Refresh changed preview blocks after the editor has painted.
      syncMinimapHtml();
    },
    onSelectionUpdate: ({ editor: ed }) => {
      dismissedTextSelectionRef.current = null;
      setImageToolbarDismissed(false);
      // Moving the caret or typing inside the same table is still the same
      // appearance. Reopen only after leaving it or entering another table.
      if (dismissedTablePositionRef.current !== null && selectedTablePosition(ed) !== dismissedTablePositionRef.current) {
        dismissedTablePositionRef.current = null;
        setTableToolbarDismissed(false);
      }
      scheduleMetrics();
    },
    onFocus: () => {
      setIsFocused(true);
    },
    onBlur: ({ editor, event }) => {
      setIsFocused(false);
      if (isDirtyRef.current || saveTimer.current || (!autosaveEnabledRef.current && hasUnsavedChangesRef.current)) {
        const html = editor.getHTML();
        const current = currentNoteRef.current;
        if (current && hydratedNoteIdRef.current === current.id) {
          if (autosaveEnabledRef.current) {
            void flushPendingSave(current);
          } else {
            // Modo manual: NO persistir al perder el foco; solo mantener el borrador al día.
            if (draftSyncTimer.current) clearTimeout(draftSyncTimer.current);
            draftSyncTimer.current = null;
            onEditDraft?.(current.id, localTitleRef.current, html);
          }
        }
      }
      if (saveTimer.current) {
        clearTimeout(saveTimer.current);
        saveTimer.current = null;
      }

      // Caso B — Modo manual con cambios sin guardar: avisar si el foco abandona el
      // editor hacia una zona neutra (no el título, ni controles internos, ni navegación).
      // document.hasFocus() evita falsos positivos al cambiar de ventana (alt-tab).
      if (!autosaveEnabledRef.current && hasUnsavedChangesRef.current && document.hasFocus()) {
        const target = (event?.relatedTarget as HTMLElement | null) || getLastPointerTarget();
        const goesToTitle = !!target && target === titleInputRef.current;
        const goesInsideEditor = !!target && !!editorRootRef.current?.contains(target);
        const goesToNav = !!target && !!target.closest?.('[data-leave-guard="nav"]');
        const goesToAppChrome = !!target && !!target.closest?.('.titlebar-glass');
        // Los menús de fuente/tamaño viven en un portal (fuera del editor),
        // pero son parte de él: tocarlos no es abandonar la nota.
        const goesToWordMenu = !!target && !!target.closest?.('[data-word-menu="true"]');
        // Igual los modales propios (enlace, tabla, video): usan sus inputs
        // sin salir del flujo de edición.
        const goesToEditorModal = !!target && !!target.closest?.('[data-leave-guard="modal"]');
        if (target && !goesToTitle && !goesInsideEditor && !goesToNav && !goesToAppChrome && !goesToWordMenu && !goesToEditorModal) {
          // Enfocar un iframe (reproducir video) deja relatedTarget en nulo y
          // el mousedown no cruza documentos: se confirma en el próximo tick,
          // cuando el elemento activo ya migró al iframe.
          setTimeout(() => {
            if (!autosaveEnabledRef.current && hasUnsavedChangesRef.current && document.hasFocus()) {
              const activeEl = document.activeElement as HTMLElement | null;
              const inFrame = !!activeEl && activeEl.tagName === 'IFRAME' && !!(
                editorRootRef.current?.contains(activeEl) || activeEl.closest?.('[data-leave-guard="modal"]')
              );
              if (!inFrame) setShowLeaveEditorWarning(true);
            }
          }, 0);
        }
      }
    },
  });

  useEffect(() => {
    editor?.setEditable(!readOnly);
  }, [editor, readOnly]);

  useEffect(() => {
    if (!showFloatingToolbar) textBubbleMenuRef.current?.hide();
  }, [showFloatingToolbar]);

  // Refresca el resaltado del buscador sin transacción (no ensucia la nota).
  useEffect(() => {
    if (!editor || editor.view.isDestroyed) return;
    if (!findOpen && !findQuery) return;
    try {
      editor.view.updateState(editor.state);
    } catch {
      /* vista no lista */
    }
  }, [editor, findOpen, findQuery, findIndex]);

  const findMatches = useMemo<FindRange[]>(() => editor && findOpen && findQuery.trim()
    ? findRanges(editor.state.doc, findQuery)
    : [], [editor, findOpen, findQuery]);
  const findCount = findMatches.length;
  const findCurrent = findCount > 0 ? (((findIndex % findCount) + findCount) % findCount) : 0;

  const scrollToFindRange = useCallback((range: FindRange) => {
    const scroller = scrollContainerRef.current;
    if (!scroller || !editor || editor.view.isDestroyed) return;
    try {
      const coords = editor.view.coordsAtPos(range.from);
      const rect = scroller.getBoundingClientRect();
      scroller.scrollTop += (coords.top - rect.top) - Math.max(80, scroller.clientHeight * 0.3);
    } catch {
      /* posición no visible */
    }
  }, [editor]);

  const stepFindMatch = useCallback((dir: 1 | -1) => {
    if (findMatches.length === 0) return;
    const next = (((findIndex % findMatches.length) + findMatches.length) % findMatches.length + dir + findMatches.length) % findMatches.length;
    setFindIndex(next);
    scrollToFindRange(findMatches[next]);
  }, [findMatches, findIndex, scrollToFindRange]);

  const closeFindBar = useCallback(() => {
    setFindOpen(false);
    setFindQuery('');
    setFindReplace('');
    setFindIndex(0);
    editor?.commands.focus();
  }, [editor]);

  /** Reemplaza un rango conservando las marcas del borde inicial. */
  const replaceFindRange = useCallback((from: number, to: number, text: string) => (
    editor ? replaceRangeInEditor(editor, from, to, text) : false
  ), [editor]);

  /** Reemplaza la coincidencia actual y centra la siguiente. */
  const replaceFindCurrent = useCallback(() => {
    if (!editor || !findQuery.trim() || findMatches.length === 0) return;
    const norm = (((findIndex % findMatches.length) + findMatches.length) % findMatches.length);
    const range = findMatches[norm];
    if (!replaceFindRange(range.from, range.to, findReplace)) return;
    const after = findRanges(editor.state.doc, findQuery);
    if (after.length > 0) {
      const next = norm % after.length;
      setFindIndex(next);
      scrollToFindRange(after[next]);
    }
  }, [editor, findQuery, findMatches, findIndex, findReplace, replaceFindRange, scrollToFindRange]);

  /** Reemplaza todas de atrás hacia adelante (una sola entrada de undo). */
  const replaceFindAll = useCallback(() => {
    if (!editor) return;
    const count = replaceAllInEditor(editor, findQuery, findReplace);
    if (count > 0) setFindIndex(0);
  }, [editor, findQuery, findReplace]);

  useEffect(() => {
    if (findOpen) findInputRef.current?.focus();
  }, [findOpen]);

  // F3 = buscar en la nota (con lo seleccionado como consulta inicial).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'F3' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      if (!note) return;
      e.preventDefault();
      if (findOpen && document.activeElement === findInputRef.current) {
        stepFindMatch(1);
        return;
      }
      openFindBar();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [note, findOpen, stepFindMatch, openFindBar]);

  // Sincronizar editorRef después de que useEditor lo haya inicializado
  editorRef.current = editor;

  // Estados del editor que pinta la UI. Con shouldRerenderOnTransaction en
  // false, este hook es la única vía por la que la barra de herramientas,
  // el menú flotante y los menús de imagen reaccionan a cambios de selección
  // o de formato: solo re-renderiza cuando algún valor de aquí cambia de
  // verdad (deepEqual), no en cada transacción de ProseMirror.
  const editorUi = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return null;
      const imageAttrs = e.getAttributes('image');
      return {
        canUndo: e.can().undo(),
        canRedo: e.can().redo(),
        selectionEmpty: e.state.selection.empty,
        bold: e.isActive('bold'),
        italic: e.isActive('italic'),
        underline: e.isActive('underline'),
        strike: e.isActive('strike'),
        highlight: e.isActive('highlight'),
        h1: e.isActive('heading', { level: 1 }),
        h2: e.isActive('heading', { level: 2 }),
        bulletList: e.isActive('bulletList'),
        orderedList: e.isActive('orderedList'),
        alignLeft: e.isActive({ textAlign: 'left' }),
        alignCenter: e.isActive({ textAlign: 'center' }),
        alignRight: e.isActive({ textAlign: 'right' }),
        alignJustify: e.isActive({ textAlign: 'justify' }),
        blockquote: e.isActive('blockquote'),
        codeBlock: e.isActive('codeBlock'),
        link: e.isActive('link'),
        image: e.isActive('image'),
        table: e.isActive('table'),
        imageAlign: (imageAttrs?.align as string | undefined) ?? (e.isActive({ textAlign: 'center' }) ? 'center' : e.isActive({ textAlign: 'right' }) ? 'right' : 'left'),
        imageWidth: (imageAttrs?.width as string | undefined) ?? null,
      };
    },
  });
  const ui = editorUi ?? {
    canUndo: false, canRedo: false, selectionEmpty: true, bold: false, italic: false,
    underline: false, strike: false, highlight: false, h1: false, h2: false,
    bulletList: false, orderedList: false, alignLeft: false, alignCenter: false,
    alignRight: false, alignJustify: false, blockquote: false, codeBlock: false,
    link: false, image: false, table: false, imageAlign: 'center', imageWidth: null,
  };

  useEffect(() => {
    if (!onRegisterDraftFlush) return;

    const flushBeforeLock = async () => {
      await Promise.all(pendingSavesRef.current);
      const current = currentNoteRef.current;
      if (!current || !editor || hydratedNoteIdRef.current !== current.id) return true;

      if (autosaveEnabledRef.current) {
        if (saveTimer.current) {
          clearTimeout(saveTimer.current);
          saveTimer.current = null;
        }
        if (isDirtyRef.current) {
          const html = editor.getHTML();
          const preview = extractPreview(html);
          isDirtyRef.current = false;
          return await persistNote({ ...current, content: html, preview, thumb: extractThumb(html) });
        }
        return true;
      }

      if (draftSyncTimer.current) {
        clearTimeout(draftSyncTimer.current);
        draftSyncTimer.current = null;
      }
      if (hasUnsavedChangesRef.current || isDirtyRef.current) {
        await onEditDraft?.(current.id, localTitleRef.current, editor.getHTML());
      }
      return true;
    };

    onRegisterDraftFlush(flushBeforeLock);
    return () => onRegisterDraftFlush(null);
  }, [editor, onEditDraft, onRegisterDraftFlush, persistNote]);

  const updateLineInfo = useCallback((editor: Editor) => {
    const doc = editor.state.doc;
    const logicalLines = collectLogicalLineUnits(doc);
    if (logicalLines.length === 0) {
      setLineInfo({ line: 1, col: 1, total: 1 });
      return;
    }

    const selection = editor.state.selection;
    const headPos = selection.$head?.pos ?? selection.to;
    let currentLineIndex = -1;

    // Prefer the selection head's actual ancestor, so a reversed selection
    // reports the active end and nested table/list blocks resolve correctly.
    if (selection.$head) {
      for (let depth = selection.$head.depth; depth >= 0; depth--) {
        const node = selection.$head.node(depth);
        const pos = depth === 0 ? 0 : selection.$head.before(depth);
        const matchingIndices = logicalLineIndicesCache.get(doc)?.get(node)?.get(pos);
        if (!matchingIndices?.length) continue;

        const parentOffset = selection.$head.parentOffset;
        const matchingSegment = matchingIndices.find(index => {
          const line = logicalLines[index];
          return line.segmentStart !== undefined && line.segmentEnd !== undefined &&
            parentOffset >= line.segmentStart && parentOffset <= line.segmentEnd;
        });
        currentLineIndex = matchingSegment ?? matchingIndices[0];
        break;
      }
    }

    if (currentLineIndex < 0 && selection instanceof NodeSelection) {
      const selectedNode = selection.node;
      currentLineIndex = logicalLines.findIndex(line => line.node === selectedNode);
    }
    if (currentLineIndex < 0) {
      currentLineIndex = logicalLines.findIndex(line =>
        headPos >= line.pos && headPos <= line.pos + line.node.nodeSize,
      );
    }
    if (currentLineIndex < 0) currentLineIndex = logicalLines.length - 1;

    const currentUnit = logicalLines[currentLineIndex];
    const lineStart = currentUnit.segmentStart === undefined
      ? currentUnit.pos
      : currentUnit.pos + 1 + currentUnit.segmentStart;
    const textBefore = doc.textBetween(lineStart, Math.max(lineStart, headPos), '\n');
    const currentCol = textBefore.split('\n').pop()!.length + 1;
    setLineInfo({ line: currentLineIndex + 1, col: currentCol, total: logicalLines.length });
  }, []);

  useEffect(() => {
    if (editor) updateLineInfo(editor);
  }, [editor, showLineCounter, updateLineInfo]);

  const updateTextMetrics = useCallback((editor: Editor) => {
    const text = editor.getText();
    const chars = text.length;
    const words = text.trim() === '' ? 0 : text.trim().split(/\s+/).length;
    const readingTime = Math.ceil(words / 200);
    setTextMetrics({ words, chars, readingTime });
  }, []);

  // Métricas (línea/col y palabras/caracteres) con coalescido de 120 ms:
  // ambas recorren el documento completo y hacerlo por tecla es O(doc) por
  // pulsación. Coalesciendo, el indicador sigue percibiéndose inmediato.
  const metricsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleMetrics = useCallback(() => {
    if (metricsTimer.current) return;
    metricsTimer.current = setTimeout(() => {
      metricsTimer.current = null;
      const ed = editorRef.current;
      if (!ed || ed.isDestroyed) return;
      updateLineInfo(ed);
      updateTextMetrics(ed);
    }, 120);
  }, [updateLineInfo, updateTextMetrics]);

  // ─── Números y guías de continuación del gutter ─────────────────────
  // Ambos indicadores comparten unidades de línea y coordenadas DOM. La capa
  // sigue el viewport desplazable y se repinta al hacer scroll.
  const wrapGuidesRef = useRef<HTMLDivElement>(null);
  const visibleGutterNodesRef = useRef<Set<Element>>(new Set());
  const intersectionObserverActiveRef = useRef(false);
  const awaitingGutterVisibilityRef = useRef(false);
  const syncGutterObserverRef = useRef<(() => void) | null>(null);
  const showWrapGuidesRef = useRef(showWrapGuides);
  showWrapGuidesRef.current = showWrapGuides;
  const wrapGuidesRaf = useRef(0);

  const paintWrapGuides = useCallback(() => {
    const layer = wrapGuidesRef.current;
    const liveEditor = editorRef.current;
    if (!layer) return;
    if (!liveEditor || liveEditor.view.isDestroyed || !showLineGutter || isRaw) {
      if (layer.childNodes.length > 0) layer.innerHTML = '';
      return;
    }
    // La primera notificación ya incluye las líneas visibles. Medir todo el
    // documento antes de recibirla bloqueaba el primer frame innecesariamente.
    if (awaitingGutterVisibilityRef.current) return;
    try {
      const dom = liveEditor.view.dom as HTMLElement;
      const scroller = scrollContainerRef.current;
      if (!scroller) return;
      const viewHeight = scroller.clientHeight;
      // A stale overlay below a resized document can otherwise keep empty
      // space scrollable. Keep it within the real document's bounds.
      const maxLayerTop = Math.max(0, dom.offsetHeight - viewHeight);
      layer.style.top = `${Math.min(scroller.scrollTop, maxLayerTop)}px`;
      layer.style.height = `${viewHeight}px`;
      const wrapBox = layer.getBoundingClientRect();
      if (wrapBox.width <= 0) return;
      const viewport = scroller.getBoundingClientRect();
      const range = document.createRange();
      const MAX_GUIDES = 2500;
      const lineNumberHtml: string[] = [];
      const guideHtml: string[] = [];
      const seenLineY = new Set<number>();
      const seenMarkY = new Set<number>();
      const seenLink = new Set<string>();
      const logicalLines = collectLogicalLineUnits(liveEditor.state.doc);
      const lineElementsByPos = new Map<number, HTMLElement | null>();
      const getLineElement = (pos: number): HTMLElement | null => {
        if (lineElementsByPos.has(pos)) return lineElementsByPos.get(pos) ?? null;
        const node = liveEditor.view.nodeDOM(pos);
        const element = node instanceof HTMLElement ? node : node?.parentElement ?? null;
        lineElementsByPos.set(pos, element);
        return element;
      };
      const isVisible = (element: Element) => {
        if (intersectionObserverActiveRef.current) return visibleGutterNodesRef.current.has(element);
        const rect = element.getBoundingClientRect();
        return rect.bottom >= viewport.top && rect.top <= viewport.bottom;
      };
      const getCodeTextBlock = (element: HTMLElement) => (
        element.matches('pre') ? element : element.querySelector('pre') as HTMLElement | null
      ) || element;
      const codeOwners = new Set<Element>();
      const textBlockOwners = new Map<Element, Element>();
      if (showWrapGuidesRef.current) {
        for (const line of logicalLines) {
          if (!line.node.type?.spec?.code) continue;
          const element = getLineElement(line.pos);
          if (!element || codeOwners.has(element) || !isVisible(element)) continue;
          const block = getCodeTextBlock(element);
          codeOwners.add(element);
          textBlockOwners.set(block, element);
        }
      }

      const collectVisualSegments = (block: Element): VisualRow[][] => {
        const rawSegments: DOMRect[][] = [];
        let segmentRects: DOMRect[] = [];
        const flushSegment = () => {
          rawSegments.push(segmentRects);
          segmentRects = [];
        };
        const addTextRects = (text: Text, start: number, end: number) => {
          if (end <= start) return;
          range.setStart(text, start);
          range.setEnd(text, end);
          for (const rect of Array.from(range.getClientRects())) {
            if (rect.width > 1 && rect.height > 1) segmentRects.push(rect);
          }
        };
        const visitInline = (node: Node) => {
          if (node.nodeType === Node.TEXT_NODE) {
            const text = node as Text;
            const value = text.nodeValue || '';
            let start = 0;
            for (let i = 0; i < value.length; i++) {
              if (value[i] === '\n') {
                addTextRects(text, start, i);
                flushSegment();
                start = i + 1;
              }
            }
            addTextRects(text, start, value.length);
            return;
          }
          if (node instanceof HTMLBRElement) {
            if (node.classList.contains('ProseMirror-trailingBreak')) return;
            flushSegment();
            return;
          }
          node.childNodes.forEach(visitInline);
        };
        block.childNodes.forEach(visitInline);
        flushSegment();
        return rawSegments.map(rects => groupVisualRows(
          rects.map(rect => ({ top: rect.top, bottom: rect.bottom, left: rect.left })),
        ));
      };

      const textBlocks = showWrapGuidesRef.current
        ? Array.from(dom.querySelectorAll('p,h1,h2,h3,h4,h5,h6,pre')) : [];
      for (const block of textBlocks) {
        // El wrapper de ProseMirror ya está observado aunque React todavía
        // no hubiera montado el <pre> al registrar las intersecciones.
        const visible = isVisible(textBlockOwners.get(block) ?? block);
        if (!visible) continue;
        const segments = collectVisualSegments(block);

        for (const rows of segments) {
          if (rows.length < 2 || guideHtml.length >= MAX_GUIDES) continue;
          const plan = planWrapGuides(rows);
          for (const y of plan.marks) {
            if (guideHtml.length >= MAX_GUIDES) break;
            const relativeY = y - wrapBox.top;
            const key = Math.round(relativeY);
            if (seenMarkY.has(key)) continue;
            seenMarkY.add(key);
            guideHtml.push(`<span class="wrap-guide-mark" style="top:${relativeY.toFixed(1)}px">→</span>`);
          }
          if (plan.link && guideHtml.length < MAX_GUIDES) {
            const top = plan.link.top - wrapBox.top;
            const key = `${Math.round(top)}:${Math.round(plan.link.height)}`;
            if (!seenLink.has(key)) {
              seenLink.add(key);
              guideHtml.push(
                `<span class="wrap-guide-link" style="top:${top.toFixed(1)}px;height:${plan.link.height.toFixed(1)}px"></span>`,
              );
            }
          }
        }
      }

      logicalLines.forEach((line, index) => {
        const element = getLineElement(line.pos);
        if (!element || !isVisible(element)) return;
        const rect = element.getBoundingClientRect();
        if (rect.height <= 0) return;
        let y = rect.top - wrapBox.top;
        if (line.node.isTextblock) {
          // Usar la posición real del cursor al inicio de cada línea, también
          // en saltos vacíos. Así la alineación no depende del padding, de una
          // fuente estimada ni de que las guías de continuación estén activas.
          const caret = liveEditor.view.coordsAtPos(line.pos + 1 + (line.segmentStart ?? 0));
          if (caret.bottom <= caret.top) return;
          y = (caret.top + caret.bottom) / 2 - wrapBox.top;
        }
        const key = Math.round(y);
        if (seenLineY.has(key)) return;
        seenLineY.add(key);
        const textClass = line.node.isTextblock ? ' is-text-line' : '';
        lineNumberHtml.push(`<span class="line-number-mark${textClass}" style="top:${y.toFixed(1)}px">${index + 1}</span>`);
      });

      layer.innerHTML = lineNumberHtml.concat(guideHtml).join('');
    } catch {
      /* DOM en transición: se reintenta en el próximo update */
    }
  }, [showLineGutter, isRaw]);

  const scheduleWrapGuides = useCallback(() => {
    if (wrapGuidesRaf.current) return;
    wrapGuidesRaf.current = requestAnimationFrame(() => {
      wrapGuidesRaf.current = 0;
      paintWrapGuides();
    });
  }, [paintWrapGuides]);

  // Recalcular ante contenido, nota, zoom, fuente, gutter y resize
  // (imágenes que cargan cambian alturas: ResizeObserver al dom).
  useEffect(() => {
    const visibleGutterNodes = visibleGutterNodesRef.current;
    scheduleWrapGuides();
    if (!showLineGutter || isRaw) return;
    const liveEditor = editorRef.current;
    const scroller = scrollContainerRef.current;
    const observedNodes = new Set<Element>();
    let disposed = false;
    visibleGutterNodesRef.current.clear();
    intersectionObserverActiveRef.current = false;
    const observer = scroller && typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver((entries) => {
          if (disposed) return;
          const initialVisibility = awaitingGutterVisibilityRef.current;
          awaitingGutterVisibilityRef.current = false;
          let changed = false;
          for (const entry of entries) {
            const target = entry.target;
            if (!observedNodes.has(target)) continue;
            if (entry.isIntersecting) {
              if (!visibleGutterNodesRef.current.has(target)) {
                visibleGutterNodesRef.current.add(target);
                changed = true;
              }
            } else if (visibleGutterNodesRef.current.delete(target)) {
              changed = true;
            }
          }
          intersectionObserverActiveRef.current = true;
          if (changed || initialVisibility) scheduleWrapGuides();
        }, { root: scroller, rootMargin: '100px 0px' })
      : null;
    awaitingGutterVisibilityRef.current = !!observer;
    wrapGuidesRef.current?.replaceChildren();

    const syncObservedNodes = () => {
      if (!observer || !liveEditor || liveEditor.view.isDestroyed) return;
      const dom = liveEditor.view.dom as HTMLElement;
      const nextNodes = new Set<Element>();
      const lineElementsByPos = new Map<number, HTMLElement | null>();
      for (const line of collectLogicalLineUnits(liveEditor.state.doc)) {
        let element: HTMLElement | null;
        if (lineElementsByPos.has(line.pos)) {
          element = lineElementsByPos.get(line.pos) ?? null;
        } else {
          const node = liveEditor.view.nodeDOM(line.pos);
          element = node instanceof HTMLElement ? node : node?.parentElement ?? null;
          lineElementsByPos.set(line.pos, element);
        }
        if (element) {
          nextNodes.add(element);
          if (line.segmentIndex !== undefined && line.node.type?.spec?.code) {
            const textBlock = element.matches('pre') ? element : element.querySelector('pre');
            if (textBlock) nextNodes.add(textBlock);
          }
        }
      }
      if (showWrapGuidesRef.current) {
        dom.querySelectorAll('p,h1,h2,h3,h4,h5,h6,pre').forEach(node => nextNodes.add(node));
      }

      for (const node of observedNodes) {
        if (nextNodes.has(node)) continue;
        observer.unobserve(node);
        observedNodes.delete(node);
        visibleGutterNodesRef.current.delete(node);
      }
      for (const node of nextNodes) {
        if (observedNodes.has(node)) continue;
        observedNodes.add(node);
        observer.observe(node);
      }
    };
    const handleEditorUpdate = () => {
      syncObservedNodes();
      scheduleWrapGuides();
    };

    syncGutterObserverRef.current = syncObservedNodes;
    syncObservedNodes();
    liveEditor?.on('update', handleEditorUpdate);
    const ro = new ResizeObserver(scheduleWrapGuides);
    if (scroller) ro.observe(scroller);
    const dom = liveEditor?.view?.dom as HTMLElement | undefined;
    if (dom) ro.observe(dom);
    scroller?.addEventListener('scroll', scheduleWrapGuides, { passive: true });
    window.addEventListener('resize', scheduleWrapGuides);
    return () => {
      disposed = true;
      liveEditor?.off('update', handleEditorUpdate);
      observer?.disconnect();
      observedNodes.clear();
      if (syncGutterObserverRef.current === syncObservedNodes) syncGutterObserverRef.current = null;
      visibleGutterNodes.clear();
      intersectionObserverActiveRef.current = false;
      awaitingGutterVisibilityRef.current = false;
      ro.disconnect();
      scroller?.removeEventListener('scroll', scheduleWrapGuides);
      window.removeEventListener('resize', scheduleWrapGuides);
      if (wrapGuidesRaf.current) {
        cancelAnimationFrame(wrapGuidesRaf.current);
        wrapGuidesRaf.current = 0;
      }
    };
  }, [editor, note?.id, uiScale, editorFontId, showLineGutter, showWrapGuides, isRaw, scheduleWrapGuides]);

  const handleManualSave = useCallback(async () => {
    if (!editor || !note || hydratedNoteIdRef.current !== note.id) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (draftSyncTimer.current) {
      clearTimeout(draftSyncTimer.current);
      draftSyncTimer.current = null;
    }
    const html = editor.getHTML();
    const preview = extractPreview(html);
    isDirtyRef.current = false;
    const revision = editRevisionRef.current;
    const didSave = await persistNote({ ...note, content: html, title: localTitle, preview, thumb: extractThumb(html) });
    if (didSave && revision === editRevisionRef.current) {
      hasUnsavedChangesRef.current = false;
      setHasUnsavedChanges(false);
      setSaveStatus('saved');
    }
  }, [editor, note, localTitle, persistNote]);

  /** Restaura una versión del historial: recarga el editor y persiste. */
  const handleRestoreRevision = useCallback((rev: NoteRevision) => {
    if (!editor || !note) return;
    const content = rev.content || '';
    const restored: Note = {
      ...note,
      title: rev.title || note.title,
      content,
      preview: extractPreview(content),
      thumb: extractThumb(content),
    };
    setShowHistory(false);
    setLocalTitle(restored.title);
    localTitleRef.current = restored.title;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (draftSyncTimer.current) {
      clearTimeout(draftSyncTimer.current);
      draftSyncTimer.current = null;
    }
    isDirtyRef.current = false;
    loadEditorContent(editor, content);
    hydratedNoteIdRef.current = note.id;
    syncGutterObserverRef.current?.();
    scheduleWrapGuides();
    updateTextMetrics(editor);
    updateLineInfo(editor);
    syncMinimapHtml(true);
    hasUnsavedChangesRef.current = false;
    setHasUnsavedChanges(false);
    void persistNote(restored);
  }, [editor, note, persistNote, scheduleWrapGuides, syncMinimapHtml, updateLineInfo, updateTextMetrics]);

  // Descarta el borrador y restaura el editor al último estado guardado en disco.
  const handleRevertToSaved = useCallback(() => {
    if (!editor || !note) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (draftSyncTimer.current) {
      clearTimeout(draftSyncTimer.current);
      draftSyncTimer.current = null;
    }
    hydratedNoteIdRef.current = null;
    loadEditorContent(editor, note.content || '');
    syncGutterObserverRef.current?.();
    scheduleWrapGuides();
    updateLineInfo(editor);
    setLocalTitle(note.title || '');
    localTitleRef.current = note.title || '';
    isDirtyRef.current = false;
    hasUnsavedChangesRef.current = false;
    setHasUnsavedChanges(false);
    onDiscardDraft?.(note.id);
    hydratedNoteIdRef.current = note.id;
    syncMinimapHtml(true);
  }, [editor, note, onDiscardDraft, scheduleWrapGuides, syncMinimapHtml, updateLineInfo]);

  useModalKeys({
    enabled: showLeaveEditorWarning,
    onEsc: () => { setShowLeaveEditorWarning(false); editor?.commands.focus(); },
    onEnter: () => { handleManualSave(); setShowLeaveEditorWarning(false); },
  });

  // Sincronizar estado de cambios no guardados con el proceso principal
  useEffect(() => {
    window.cyberNotesAPI?.setUnsavedChanges(hasUnsavedChanges);
  }, [hasUnsavedChanges]);

  // Posicionar foco y selection range en el editor garantizando que Chromium y ProseMirror
  // pinten el caret parpadeante en la posición actual (o posición 1) sin requerir clic.
  const focusEditorAtSelection = useCallback(() => {
    if (!editor || editor.isDestroyed) return;
    if (hydratedNoteIdRef.current === null) return;
    const dom = editor.view.dom;
    if (!dom || !dom.isConnected) return;

    const pos = editor.state.selection ? editor.state.selection.from : 1;
    let targetPos: { node: Node; offset: number } | null = null;
    try {
      // side = 1 es crítico: con side = 0 (default), domAtPos(1) devuelve el elemento <p>
      // en vez del nodo #text interno, y como ProseMirror considera (<p>, 0) equivalente a
      // (#text, 0), no corrige la selección y Chromium deja el caret invisible hasta hacer clic.
      targetPos = editor.view.domAtPos(pos, 1);
    } catch (_) {}

    const sel = window.getSelection();
    const alreadyFocused = document.activeElement === dom && editor.view.hasFocus();
    const alreadyAnchored =
      !!sel &&
      sel.rangeCount > 0 &&
      sel.isCollapsed &&
      !!targetPos &&
      sel.anchorNode === targetPos.node &&
      sel.anchorOffset === targetPos.offset;

    // Si el editor ya tiene el foco y la selección apunta al nodo hoja exacto (#text),
    // no tocar la selección de nuevo para no reiniciar el ciclo de parpadeo del caret.
    if (alreadyFocused && alreadyAnchored) {
      setIsFocused(true);
      return;
    }

    if (!document.hasFocus()) {
      try { window.focus(); } catch (_) {}
    }

    editor.view.focus();
    if (document.activeElement !== dom) {
      dom.focus({ preventScroll: true });
    }
    setIsFocused(true);

    if (sel && targetPos && targetPos.node) {
      try {
        if (
          sel.rangeCount === 0 ||
          sel.anchorNode !== targetPos.node ||
          sel.anchorOffset !== targetPos.offset
        ) {
          const anyView = editor.view as Editor['view'] & {
            domObserver?: { stop?: () => void; setCurSelection?: () => void; start?: () => void };
          };
          anyView.domObserver?.stop?.();
          sel.collapse(targetPos.node, targetPos.offset);
          anyView.domObserver?.setCurSelection?.();
          anyView.domObserver?.start?.();
        }
      } catch (_) {}
    }
  }, [editor]);

  // Autofoco garantizado del editor al cargar o desbloquear la app,
  // y al volver a una nota existente una vez que el DOM está conectado.
  const focusTargetNoteId = note?.id;
  useEffect(() => {
    if (!editor || editor.isDestroyed || !focusTargetNoteId || readOnly || isNoteLoading) return;

    let cancelled = false;
    let attempts = 0;

    const tryFocus = () => {
      if (cancelled || editor.isDestroyed) return;

      const ae = document.activeElement as HTMLElement | null;
      if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT')) return;
      if (ae?.closest?.('[role="dialog"], .modal, .modal-backdrop')) return;
      if (isNoteListFocused()) return;

      const dom = editor.view.dom;
      if (!dom || !dom.isConnected) {
        if (attempts < 40) {
          attempts++;
          requestAnimationFrame(tryFocus);
        }
        return;
      }

      // If the user already placed focus and a selection in the editor, the
      // delayed retries must not overwrite it.
      if (document.activeElement === dom && editor.view.hasFocus()) return;

      // Si se acaba de crear una nota, respetar el foco del título
      if (focusTitleNoteId && focusTitleNoteId === focusTargetNoteId) return;

      focusEditorAtSelection();
    };

    const rafId = requestAnimationFrame(tryFocus);
    const t1 = setTimeout(tryFocus, 60);
    const t2 = setTimeout(tryFocus, 180);
    const t3 = setTimeout(tryFocus, 360);
    const t4 = setTimeout(tryFocus, 600);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [editor, focusTargetNoteId, readOnly, focusTitleNoteId, isNoteLoading, focusEditorAtSelection]);

  // Al reactivar o enfocar la ventana de la app (arranque, Alt+Tab), asegurar que el editor
  // recupere el foco y pinte el caret si no se está interactuando con otro campo o modal.
  useEffect(() => {
    if (!editor || editor.isDestroyed || readOnly) return;

    const handleWindowFocus = () => {
      const ae = document.activeElement as HTMLElement | null;
      if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT')) return;
      if (document.querySelector('.modal-backdrop, .modal, [role="dialog"]')) return;
      if (isNoteListFocused()) return;
      if (focusTitleNoteId && focusTitleNoteId === note?.id) return;
      const dom = editor.view.dom;
      if (dom && dom.isConnected) {
        focusEditorAtSelection();
      }
    };

    window.addEventListener('focus', handleWindowFocus);
    return () => {
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [editor, note?.id, readOnly, focusTitleNoteId, focusEditorAtSelection]);

  // Actualizar editor cuando cambia la nota seleccionada o cuando se monta/desmonta
  useLayoutEffect(() => {
    const draft = note ? draftCache[note.id] : null;
    saveRequestRef.current += 1;
    editRevisionRef.current += 1;
    setPinned(note?.pinned === 1);
    setLocalTitle(draft ? draft.title : (note?.title || ''));
    localTitleRef.current = draft ? draft.title : (note?.title || '');
    hasUnsavedChangesRef.current = !!draft;
    setHasUnsavedChanges(!!draft);
    setLastSavedAt(note?.updated_at || null);
    setSaveStatus(draft ? 'pending' : 'saved');

    hydratedNoteIdRef.current = null;
    dismissedTextSelectionRef.current = null;
    setImageToolbarDismissed(false);
    dismissedTablePositionRef.current = null;
    setTableToolbarDismissed(false);
    setVideoMenu(null);
    setVideoEdit(null);
    if (!editor || !note) return;
    let cancelled = false;
    // TipTap renders React node views with flushSync. Hydrate after React's
    // commit, before the browser paints, rather than inside this lifecycle.
    queueMicrotask(() => {
      if (cancelled || editor.isDestroyed) return;
      tabHydrationStart(note.id);

      isDirtyRef.current = false;

      if (saveTimer.current) clearTimeout(saveTimer.current);

      // Apagar el corrector ANTES de insertar el nuevo documento. Hacerlo
      // después dejaba spellcheck=true durante la carga de la siguiente pestaña.
      spellcheckOnRef.current = false;
      editor.view.dom.setAttribute('spellcheck', 'false');

      // Carga limpia: sin meter el cambio de nota en el historial de Undo
      const content = draft ? draft.content : (note.content || '');
      loadEditorContent(editor, content);
      hydratedNoteIdRef.current = note.id;

      // The gutter observer may already be mounted when this microtask runs.
      syncGutterObserverRef.current?.();
      scheduleWrapGuides();

      // Reactivar el corrector después de dar tiempo a pintar la nueva nota.
      enableSpellcheckSoon();

      // Métricas aquí mismo: la sonda mostró hidratación de ~2ms, así que no
      // tiene sentido pagar un render pasivo extra por estos números.
      updateTextMetrics(editor);
      updateLineInfo(editor);

      // Sincronizar minimap con el nuevo contenido de la nota
      syncMinimapHtml(true);
    
      // Nunca robar el foco desde un campo de texto (p. ej. buscar filtra y
      // cambia la selección: el foco debe quedarse escribiendo).
      const focusedTag = (document.activeElement as HTMLElement | null)?.tagName;
      const typingElsewhere = focusedTag === 'INPUT' || focusedTag === 'TEXTAREA' || focusedTag === 'SELECT';
      // Solo enfocar el input del título la primera vez que se crea la nota explícitamente.
      // Al reingresar a una nota existente (incluso con título por defecto "Nueva nota"),
      // el cursor se posiciona en el contenido del editor (posición 1).
      if (focusTitleNoteId && focusTitleNoteId === note.id) {
        onClearFocusTitle?.();
        setTimeout(() => {
          const ae = document.activeElement as HTMLElement | null;
          if (ae && ae !== titleInputRef.current && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT')) return;
          if (titleInputRef.current) {
            titleInputRef.current.focus();
            const len = titleInputRef.current.value.length;
            titleInputRef.current.setSelectionRange(len, len);
          }
        }, 50);
      } else if (!typingElsewhere && !isNoteListFocused()) {
        // Sin robo de scroll: el contenido es nuevo y el scroller se resetea
        // síncrono pre-paint; view.focus() enfoca sin scrollIntoView.
        scrollContainerRef.current?.scrollTo(0, 0);
        focusEditorAtSelection();
      }
      setIsRaw(false);

      tabHydrationEnd();
    });

    return () => {
      cancelled = true;
      if (spellcheckTimer.current) {
        clearTimeout(spellcheckTimer.current);
        spellcheckTimer.current = null;
      }
      if (draftSyncTimer.current) {
        clearTimeout(draftSyncTimer.current);
        draftSyncTimer.current = null;
      }
      if (hydratedNoteIdRef.current === note.id) {
        hydratedNoteIdRef.current = null;
      }
      // Flush before the next note hydrates: the debounce may not have fired
      // and a title-only edit does not set isDirtyRef. In manual mode this
      // hands the latest draft to the parent instead of dropping it.
      void flushPendingSave(note);
    };
    // Hydration is keyed by note id on purpose: re-running it when the note
    // content or the draft cache changes would reset the editor mid-edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note?.id, editor, draftRecoveryNonce]);

  // Mantener la referencia sincronizada después de hidratar el contenido.
  useEffect(() => {
    currentNoteRef.current = note;
  }, [note]);

  const scheduleAutoSave = useCallback(() => {
    const current = currentNoteRef.current;
    if (!current || hydratedNoteIdRef.current !== current.id) return;
    const noteId = current.id;
    markSavePending();
    if (!autosaveEnabled) {
      setHasUnsavedChanges(true);
      hasUnsavedChangesRef.current = true;
      // Throttle: no bombardear al padre en cada tecla (solo marcar dirty + sync periódico)
      if (draftSyncTimer.current) clearTimeout(draftSyncTimer.current);
      draftSyncTimer.current = setTimeout(() => {
        if (currentNoteRef.current?.id !== noteId || hydratedNoteIdRef.current !== noteId) return;
        onEditDraft?.(noteId, localTitleRef.current, editorRef.current?.getHTML() || '');
      }, 300);
      return;
    }
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      const current = currentNoteRef.current;
      if (!current || current.id !== noteId || hydratedNoteIdRef.current !== noteId) return;
      // getHTML se calcula aquí, una vez al vencimiento del debounce, y no en
      // cada tecla: serializar el documento entero por pulsación era uno de
      // los mayores costes del hot path.
      const html = editorRef.current?.getHTML() || '';
      const preview = extractPreview(html);
      const thumb = extractThumb(html);
      void persistNote({ ...current, title: localTitleRef.current, content: html, preview, thumb });
      isDirtyRef.current = false;
    }, 500);
  }, [persistNote, autosaveEnabled, onEditDraft, markSavePending]);

  const handlePin = useCallback(() => {
    if (!note) return;
    const newPinned = pinned ? 0 : 1;
    setPinned(!pinned);
    void persistNote({ ...note, pinned: newPinned });
    currentNoteRef.current = { ...note, pinned: newPinned };
  }, [note, pinned, persistNote]);

  const toggleStickyNote = useCallback(() => {
    if (!note?.id) return;
    if (isFloatingNote) {
      window.cyberNotesAPI.revealStickyNote(note.id);
    } else {
      window.cyberNotesAPI.openStickyNote(note.id);
    }
  }, [note?.id, isFloatingNote]);

  // Acciones de la barra de nota expuestas a hotkeys y al menú Nota actual.
  const noteActions = useMemo<NoteActionHandlers>(() => ({
    manualSave: () => { void handleManualSave(); },
    requestDelete: () => { if (note?.id) onRequestDeleteNote?.(note.id); },
    toggleFavorite: () => handlePin(),
    toggleSticky: () => toggleStickyNote(),
    toggleRaw: () => setIsRaw(v => !v),
    cycleLayout: () => onToggleLayout(),
    showHistory: () => { if (note) setShowHistory(true); },
    focusEditor: () => {
      const ed = editorRef.current;
      const dom = ed?.view?.dom as HTMLElement | undefined;
      if (!dom || !dom.isConnected) return false;
      restoreFocusWithoutTooltip(dom);
      setIsFocused(true);
      return true;
    },
  }), [handleManualSave, note, onRequestDeleteNote, handlePin, toggleStickyNote, onToggleLayout]);

  useEffect(() => {
    if (!onRegisterNoteActions) return;
    onRegisterNoteActions(noteActions);
    return () => onRegisterNoteActions(null);
  }, [onRegisterNoteActions, noteActions]);

  // Atajos de la barra de acciones (ver tooltips de cada botón):
  // Alt+C caps auto, Alt+S favorita, Alt+A flotante, Alt+H HTML,
  // Alt+R historial. Alt+L (vista) vive en la titlebar. Se omiten en campos,
  // diálogos y menús.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (!note) return;
      const k = e.key.toLowerCase();
      if (k !== 'c' && k !== 's' && k !== 'a' && k !== 'h' && k !== 'r') return;
      // The editor claims some Alt chords (Alt+C code block) and marks them
      // handled; the rest of these note actions work while typing too.
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('input, textarea, select, [role="dialog"], [role="menu"], [data-word-menu]')) return;
      e.preventDefault();
      if (k === 'c') onAutoUnlockCapsLockChange?.(!autoUnlockCapsLock);
      else if (k === 's') handlePin();
      else if (k === 'a') toggleStickyNote();
      else if (k === 'h') setIsRaw(v => !v);
      else if (k === 'r') setShowHistory(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [note, autoUnlockCapsLock, onAutoUnlockCapsLockChange, handlePin, toggleStickyNote]);

  const convertHtmlToMarkdown = useCallback((html: string): string => {
    if (!html) return '';
    const temp = document.createElement('div');
    temp.innerHTML = html;

    const traverse = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) {
        return node.textContent || '';
      }
      if (node.nodeType !== Node.ELEMENT_NODE) {
        return '';
      }
      const el = node as HTMLElement;
      const childrenStr = Array.from(el.childNodes).map(traverse).join('');

      switch (el.tagName.toLowerCase()) {
        case 'p': return `\n${childrenStr}\n`;
        case 'h1': return `\n# ${childrenStr}\n`;
        case 'h2': return `\n## ${childrenStr}\n`;
        case 'h3': return `\n### ${childrenStr}\n`;
        case 'strong':
        case 'b': return `**${childrenStr}**`;
        case 'em':
        case 'i': return `*${childrenStr}*`;
        case 'u': return `_${childrenStr}_`;
        case 's':
        case 'strike':
        case 'del': return `~~${childrenStr}~~`;
        case 'ul': return `\n${childrenStr}\n`;
        case 'ol': return `\n${childrenStr}\n`;
        case 'li': return `* ${childrenStr}\n`;
        case 'blockquote': return `\n> ${childrenStr.trim().split('\n').join('\n> ')}\n`;
        case 'code': return `\`${childrenStr}\``;
        case 'pre': return `\n\`\`\`\n${childrenStr.trim()}\n\`\`\`\n`;
        case 'br': return '\n';
        case 'hr': return '\n---\n';
        case 'a': return `[${childrenStr}](${el.getAttribute('href') || ''})`;
        case 'img': return `![Imagen](${el.getAttribute('src') || ''})`;
        default: return childrenStr;
      }
    };

    return traverse(temp).trim().replace(/\n{3,}/g, '\n\n');
  }, []);

  const handleExportMarkdown = useCallback(() => {
    if (!note) return;
    const editorHtml = editor?.getHTML() || '';
    const title = note.title || 'Nota';
    const md = convertHtmlToMarkdown(editorHtml);
    const mdContent = `# ${title}\n\n${md}`;

    const blob = new Blob([mdContent], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${title.toLowerCase().replace(/\s+/g, '-')}.md`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [note, editor, convertHtmlToMarkdown]);

  const buildExportHtml = useCallback(() => {
    if (!note) return;
    const editorHtml = editor?.getHTML() || '';
    const title = note.title || 'Nota';
    const htmlContent = `<!DOCTYPE html>
<html lang="${language}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body {
      font-family: system-ui, -apple-system, sans-serif;
      background: #0f0f13;
      color: #e2e8f0;
      line-height: 1.6;
      max-width: 700px;
      margin: 40px auto;
      padding: 0 20px;
    }
    h1 {
      font-size: 2.2em;
      border-bottom: 1px solid #2d3748;
      padding-bottom: 10px;
      color: #38bdf8;
      letter-spacing: -0.02em;
    }
    h2 { color: #f472b6; }
    h3 { color: #c084fc; }
    a { color: #38bdf8; text-decoration: none; }
    a:hover { text-underline-offset: 4px; text-decoration: underline; }
    pre {
      background: #1a1a24;
      padding: 15px;
      border-radius: 8px;
      overflow-x: auto;
      border: 1px solid #2d3748;
    }
    code { font-family: monospace; }
    blockquote {
      border-left: 4px solid #a855f7;
      padding-left: 20px;
      margin-left: 0;
      color: #94a3b8;
      font-style: italic;
    }
    img { max-width: 100%; border-radius: 8px; }
  </style>
</head>
<body>
  <h1>${title}</h1>
  <div>${editorHtml}</div>
</body>
</html>`;

    return { title, htmlContent };
  }, [note, editor, language]);

  const handleExportHtml = useCallback(() => {
    const documentData = buildExportHtml();
    if (!documentData) return;
    const { title, htmlContent } = documentData;
    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${title.toLowerCase().replace(/\s+/g, '-')}.html`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [buildExportHtml]);

  const handleExportPdf = useCallback(async () => {
    const documentData = buildExportHtml();
    if (!documentData) return;
    await window.cyberNotesAPI.exportNotePdf(documentData.title, documentData.htmlContent);
  }, [buildExportHtml]);

  const handleExportText = useCallback(() => {
    if (!note) return;
    const title = note.title || 'Nota';
    const textContent = `${title}\n\n${editor?.getText() || ''}`;
    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${title.toLowerCase().replace(/\s+/g, '-')}.txt`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [note, editor]);

  const handlePrint = useCallback(async () => {
    const documentData = buildExportHtml();
    if (!documentData) return;
    await window.cyberNotesAPI.printDocument(documentData.title, documentData.htmlContent);
  }, [buildExportHtml]);

  const exportMenu = (
    <div data-export-menu="true" style={{ position: 'relative', display: 'flex', zIndex: 40 }}>
      <Tooltip placement="bottom" label={TRANSLATIONS[language].editor.exportNote}>
        <button
          ref={exportMenuAnchorRef}
          type="button"
          aria-label={TRANSLATIONS[language].editor.exportNote}
          onMouseDown={e => e.preventDefault()}
          onClick={e => {
            e.stopPropagation();
            setShowExportMenu(prev => !prev);
          }}
          style={noteActionBtnStyle(showExportMenu)}
          aria-haspopup="menu"
          aria-expanded={showExportMenu}
        >
          <Upload size={15} />
        </button>
      </Tooltip>
      {createPortal(<AnimatePresence>
        {showExportMenu && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="glass-effect"
            role="menu"
            data-export-menu="true"
            data-word-menu="true"
            style={{
              ...exportMenuStyle,
              overflowY: 'auto',
              padding: 4,
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
              background: 'var(--bg-modal)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              boxShadow: '0 10px 25px rgba(0,0,0,0.3)',
            }}
          >
            {[
              { icon: <FileDown size={13} />, label: TRANSLATIONS[language].editor.exportPDF, hint: 'Alt+P', onClick: handleExportPdf },
              { icon: <FileText size={13} />, label: TRANSLATIONS[language].editor.exportMarkdownMd, hint: 'Alt+K', onClick: handleExportMarkdown },
              { icon: <FileText size={13} />, label: TRANSLATIONS[language].editor.exportPlainTextTxt, hint: 'Alt+X', onClick: handleExportText },
              { icon: <Globe size={13} />, label: TRANSLATIONS[language].editor.exportHTMLHtml, hint: 'Alt+W', onClick: handleExportHtml },
              { icon: <Printer size={13} />, label: TRANSLATIONS[language].editor.print, hint: 'Ctrl+P', onClick: handlePrint },
            ].map(item => (
              <button
                key={item.hint}
                type="button"
                role="menuitem"
                onClick={() => { setShowExportMenu(false); void item.onClick(); }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '7px 9px',
                  fontSize: 11,
                  textAlign: 'left',
                  background: 'transparent',
                  color: 'var(--text-primary)',
                  border: 'none',
                  borderRadius: 4,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-hover)'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              >
                <span style={{ display: 'inline-flex', color: 'var(--accent-light)' }}>{item.icon}</span>
                <span style={{ flex: 1 }}>{item.label}</span>
                <span style={{ color: 'var(--text-muted)', fontSize: 9, whiteSpace: 'nowrap' }}>{item.hint}</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>, document.body)}
    </div>
  );

  useEffect(() => {
    if (!onRegisterExportActions) return;
    onRegisterExportActions({
      markdown: handleExportMarkdown,
      html: handleExportHtml,
      pdf: handleExportPdf,
      text: handleExportText,
      print: handlePrint,
    });
    return () => onRegisterExportActions(null);
  }, [handleExportHtml, handleExportMarkdown, handleExportPdf, handleExportText, handlePrint, onRegisterExportActions]);

  useEffect(() => {
    if (!showExportMenu) return;
    // Ignora clics dentro del propio conjunto botón+menú: sin esto, el
    // mousedown cerraba y el onClick del botón reabría en el mismo gesto.
    const close = (e: MouseEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('[data-export-menu]')) return;
      setShowExportMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowExportMenu(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [showExportMenu]);

  const handleSetLink = () => {
    if (!editor) return;
    const prev = editor.getAttributes('link').href;
    setEditLinkData({ href: prev || 'https://' });
  };

  const handleInsertImage = async () => {
    if (!editor) return;
    const url = await window.cyberNotesAPI.selectAndSaveImage();
    if (!url) return;
    editor.chain().focus().setImage({ src: url }).run();
  };

  const updateSelectedImageAttributes = useCallback((attrs: { width?: string; align?: 'left' | 'center' | 'right' }) => {
    if (!editor) return;
    const { selection } = editor.state;
    if (selection instanceof NodeSelection && selection.node.type.name === 'image') {
      const pos = selection.from;
      const tr = editor.state.tr.setNodeMarkup(pos, undefined, {
        ...selection.node.attrs,
        ...attrs,
      });
      tr.setSelection(NodeSelection.create(tr.doc, pos));
      editor.view.dispatch(tr);
    } else {
      editor.chain().focus().updateAttributes('image', attrs).run();
    }
    if (attrs.align) {
      editor.chain().focus().setTextAlign(attrs.align).run();
    }
  }, [editor]);

  /**
   * Imágenes pegadas o arrastradas al editor: se guardan como archivo en
   * images/ (vía images:saveBinary) y se inserta la URL file:. Sin esto,
   * Chromium pegaría la imagen embebida en base64 dentro del HTML de la nota
   * y la base volvería a inflarse con cada copia/revisión.
   */
  const insertImageFiles = useCallback(async (files: File[]) => {
    for (const file of files) {
      try {
        const buf = await file.arrayBuffer();
        const url = await window.cyberNotesAPI.saveImageBinary(new Uint8Array(buf), file.type);
        if (!url) continue;
        editorRef.current?.chain().focus().setImage({ src: url }).run();
      } catch {
        /* imagen no insertable: continuar con la siguiente */
      }
    }
  }, []);

  const handleCopySelection = useCallback(() => {
    if (!editor || editor.state.selection.empty) return;
    const { from, to } = editor.state.selection;
    const text = editor.state.doc.textBetween(from, to, '\n', '\n');
    editor.commands.focus();
    if (!document.execCommand('copy')) {
      void navigator.clipboard?.writeText(text);
    }
  }, [editor]);

  const handlePasteFromClipboard = useCallback(async () => {
    if (!editor || readOnly) return;
    editor.commands.focus();
    // Electron's native paste retains rich text and routes image files through
    // handlePaste. The async API also supports environments without execCommand.
    if (document.execCommand('paste')) return;
    try {
      if (navigator.clipboard.read) {
        const items = await navigator.clipboard.read();
        const files: File[] = [];
        for (const item of items) {
          const type = item.types.find(type => type.startsWith('image/'));
          if (!type) continue;
          files.push(new File([await item.getType(type)], 'clipboard-image', { type }));
        }
        if (files.length > 0) {
          await insertImageFiles(files);
          return;
        }
      }
      const text = await navigator.clipboard.readText();
      if (text) editor.chain().focus().insertContent(text).run();
    } catch {
      document.execCommand('paste');
    }
  }, [editor, readOnly, insertImageFiles]);

  const t = TRANSLATIONS[language];

  const kbBadgeStyle = (active: boolean, pending = false): CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    padding: '4px 8px',
    borderRadius: 999,
    border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
    background: active ? 'var(--accent-dim)' : 'rgba(255,255,255,0.03)',
    color: active ? 'var(--accent-light)' : 'var(--text-muted)',
    fontSize: 10,
    fontWeight: 700,
    fontFamily: 'inherit',
    letterSpacing: 0.2,
    opacity: pending ? 0.45 : active ? 1 : 0.72,
    userSelect: 'none',
    cursor: pending ? 'wait' : 'pointer',
  });

  const saveStatusLabel = saveStatus === 'error'
    ? t.editor.saveError
    : saveStatus === 'saving'
      ? t.editor.saving
      : saveStatus === 'pending'
        ? (autosaveEnabled ? t.editor.pendingSave : t.editor.unsavedChanges)
        : t.editor.saved;
  const saveDate = lastSavedAt ? new Date(lastSavedAt) : null;
  const hasValidSaveDate = !!saveDate && Number.isFinite(saveDate.getTime());
  const saveTime = hasValidSaveDate
    ? saveDate!.toLocaleTimeString(intlLocale(language), { hour: 'numeric', minute: '2-digit', hour12: true })
    : '';
  const fullSaveTimestamp = hasValidSaveDate
    ? saveDate!.toLocaleString(intlLocale(language), { dateStyle: 'medium', timeStyle: 'short' })
    : '';
  const saveStatusTooltip = hasValidSaveDate
    ? `${saveStatusLabel} · ${t.editor.lastSavedAt}: ${fullSaveTimestamp}`
    : `${saveStatusLabel} · ${t.editor.notSavedYet}`;
  // Footer calmado: con autoguardado bastan el LED y la hora del último
  // guardado (patrón de las notas adhesivas); en guardado manual se mantiene
  // el aviso explícito "Sin guardar", que ahí sí es crítico.
  const saveStatusDisplay = autosaveEnabled
    ? saveTime
    : saveStatus === 'error'
      ? t.editor.saveError
      : saveStatus === 'saved'
        ? (saveTime ? `${t.editor.saved} ${saveTime}` : t.editor.saved)
        : t.editor.unsavedChanges;
  // El bloque reserva el ancho de su estado más ancho para que las métricas
  // y el LED no salten al cambiar de estado ni al rodar la hora.
  const widestSaveLabel = (autosaveEnabled
    ? ['10:00 PM']
    : [`${t.editor.saved} 10:00 PM`, t.editor.unsavedChanges, t.editor.saveError]
  ).reduce((widest, label) => (label.length > widest.length ? label : widest));

  const visibleToolbarIds = useMemo(
    () => TOOLBAR_GROUPS.flat().filter((gid) => !hiddenToolbarSet.has(gid)),
    [hiddenToolbarSet],
  );
  const keptToolbarCount = Math.max(0, visibleToolbarIds.length - Math.min(toolbarOverflowCount, visibleToolbarIds.length));
  const overflowToolbarSet = useMemo(
    () => new Set(visibleToolbarIds.slice(keptToolbarCount)),
    [visibleToolbarIds, keptToolbarCount],
  );
  const renderedToolbarGroups = TOOLBAR_GROUPS
    .map((group) => group.filter((gid) => !hiddenToolbarSet.has(gid) && !overflowToolbarSet.has(gid)))
    .filter((group) => group.length > 0);
  const moreToolbarItems = TOOLBAR_ITEMS.filter((d) => hiddenToolbarSet.has(d.id) || overflowToolbarSet.has(d.id));
  const toolbarItemLabel = (id: ToolbarItemId): string => {
    const def = TOOLBAR_ITEMS.find((d) => d.id === id);
    return def ? toolbarLabel(def.id, language) : id;
  };

  /** Renderiza un control de la barra por id (barra y menú "Más" comparten nodos). */
  const renderToolbarControl = (id: ToolbarItemId, inMore = false): React.ReactNode => {
    if (!editor) return null;
    // El botón origen mantiene su highlight mientras su contextual está abierto.
    const menuHl = toolbarMenu?.id === id;
    // Sin tooltips encimados mientras haya menús de la barra abiertos.
    const tipOff = !!toolbarMenu || showMoreMenu;
    const onCtx = (e: React.MouseEvent) => openToolbarMenu(e, id, inMore);
    const ctxProps = {
      toolbarId: id as ToolbarItemId,
      onToolbarContextMenu: (_e: React.MouseEvent, tid: ToolbarItemId) => openToolbarMenu(_e, tid, inMore),
      suppressTooltip: tipOff,
    };
    switch (id) {
      case 'undo':
        return <ToolbarBtn {...ctxProps} active={menuHl} onClick={() => editor.chain().focus().undo().run()} disabled={!ui.canUndo} title={TRANSLATIONS[language].editor.undoCtrlZ}><Undo size={15} /></ToolbarBtn>;
      case 'redo':
        return <ToolbarBtn {...ctxProps} active={menuHl} onClick={() => editor.chain().focus().redo().run()} disabled={!ui.canRedo} title={TRANSLATIONS[language].editor.redoCtrlY}><Redo size={15} /></ToolbarBtn>;
      case 'copy':
        return <ToolbarBtn {...ctxProps} active={menuHl} onClick={handleCopySelection} disabled={ui.selectionEmpty} title={TRANSLATIONS[language].editor.copyCtrlC}><Copy size={15} /></ToolbarBtn>;
      case 'paste':
        return <ToolbarBtn {...ctxProps} active={menuHl} onClick={() => { void handlePasteFromClipboard(); }} disabled={readOnly} title={TRANSLATIONS[language].editor.pasteCtrlV}><Clipboard size={15} /></ToolbarBtn>;
      case 'fontFamily':
        return (
          <span onContextMenu={onCtx} style={{ display: 'inline-flex', filter: menuHl ? 'brightness(1.3)' : undefined }}>
            <WordFontFamilySelect editor={editor} language={language} hideTooltip={tipOff} baseFontId={editorFontId} />
          </span>
        );
      case 'fontSize':
        return (
          <span onContextMenu={onCtx} style={{ display: 'inline-flex', filter: menuHl ? 'brightness(1.3)' : undefined }}>
            <WordFontSizeSelect editor={editor} language={language} defaultSize={Math.round(15 * uiScale)} hideTooltip={tipOff} />
          </span>
        );
      case 'changeCase':
        return (
          <span onContextMenu={onCtx} style={{ display: 'inline-flex' }}>
            <ChangeCaseSelect editor={editor} language={language} hideTooltip={tipOff} disabled={ui.selectionEmpty} />
          </span>
        );
      case 'bold':
        return <ToolbarBtn {...ctxProps} onClick={() => editor.chain().focus().toggleBold().run()} active={ui.bold || menuHl} title={TRANSLATIONS[language].editor.bold}><Bold size={15} /></ToolbarBtn>;
      case 'italic':
        return <ToolbarBtn {...ctxProps} onClick={() => editor.chain().focus().toggleItalic().run()} active={ui.italic || menuHl} title={TRANSLATIONS[language].editor.italic}><Italic size={15} /></ToolbarBtn>;
      case 'underline':
        return <ToolbarBtn {...ctxProps} onClick={() => editor.chain().focus().toggleUnderline().run()} active={ui.underline || menuHl} title={TRANSLATIONS[language].editor.underline}><UnderlineIcon size={15} /></ToolbarBtn>;
      case 'strike':
        return <ToolbarBtn {...ctxProps} onClick={() => editor.chain().focus().toggleStrike().run()} active={ui.strike || menuHl} title={TRANSLATIONS[language].editor.strike}><Strikethrough size={15} /></ToolbarBtn>;
      case 'highlight':
        return <ToolbarBtn {...ctxProps} onClick={() => editor.chain().focus().toggleHighlight().run()} active={ui.highlight || menuHl} title={TRANSLATIONS[language].editor.highlight}><Highlighter size={15} /></ToolbarBtn>;
      case 'clearFormat':
        return <ToolbarBtn {...ctxProps} onClick={() => editor.chain().focus().clearNodes().unsetAllMarks().run()} active={menuHl} title={TRANSLATIONS[language].editor.clearFormattingCtrlSpace}><RemoveFormatting size={15} /></ToolbarBtn>;
      case 'h1':
        return <ToolbarBtn {...ctxProps} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} active={ui.h1 || menuHl} title={TRANSLATIONS[language].editor.heading1Ctrl1}><Heading1 size={15} /></ToolbarBtn>;
      case 'h2':
        return <ToolbarBtn {...ctxProps} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} active={ui.h2 || menuHl} title={TRANSLATIONS[language].editor.heading2Ctrl2}><Heading2 size={15} /></ToolbarBtn>;
      case 'bullet':
        return <ToolbarBtn {...ctxProps} onClick={() => editor.chain().focus().toggleBulletList().run()} active={ui.bulletList || menuHl} title={TRANSLATIONS[language].editor.bulletListCtrl8}><List size={15} /></ToolbarBtn>;
      case 'ordered':
        return <ToolbarBtn {...ctxProps} onClick={() => editor.chain().focus().toggleOrderedList().run()} active={ui.orderedList || menuHl} title={TRANSLATIONS[language].editor.orderedList}><ListOrdered size={15} /></ToolbarBtn>;
      case 'alignLeft':
        return <ToolbarBtn {...ctxProps} onClick={() => editor.chain().focus().setTextAlign('left').run()} active={ui.alignLeft || menuHl} title={TRANSLATIONS[language].editor.alignLeftCtrlL}><AlignLeft size={15} /></ToolbarBtn>;
      case 'alignCenter':
        return <ToolbarBtn {...ctxProps} onClick={() => editor.chain().focus().setTextAlign('center').run()} active={ui.alignCenter || menuHl} title={TRANSLATIONS[language].editor.centerCtrlE}><AlignCenter size={15} /></ToolbarBtn>;
      case 'alignRight':
        return <ToolbarBtn {...ctxProps} onClick={() => editor.chain().focus().setTextAlign('right').run()} active={ui.alignRight || menuHl} title={TRANSLATIONS[language].editor.alignRightCtrlR}><AlignRight size={15} /></ToolbarBtn>;
      case 'alignJustify':
        return <ToolbarBtn {...ctxProps} onClick={() => editor.chain().focus().setTextAlign('justify').run()} active={ui.alignJustify || menuHl} title={TRANSLATIONS[language].editor.justifyCtrlJ}><AlignJustify size={15} /></ToolbarBtn>;
      case 'quote':
        return <ToolbarBtn {...ctxProps} onClick={() => editor.chain().focus().toggleBlockquote().run()} active={ui.blockquote || menuHl} title={TRANSLATIONS[language].editor.blockquoteCtrlQ}><Quote size={15} /></ToolbarBtn>;
      case 'code':
        return <ToolbarBtn {...ctxProps} onClick={() => editor.chain().focus().toggleCodeBlock().run()} active={ui.codeBlock || menuHl} title={TRANSLATIONS[language].editor.codeBlockAltC}><Code size={15} /></ToolbarBtn>;
      case 'link':
        return <ToolbarBtn {...ctxProps} onClick={handleSetLink} active={ui.link || menuHl} title={TRANSLATIONS[language].editor.insertLinkCtrlK}><LinkIcon size={15} /></ToolbarBtn>;
      case 'image':
        return <ToolbarBtn {...ctxProps} active={menuHl} onClick={handleInsertImage} title={TRANSLATIONS[language].editor.insertImageCtrlG}><ImageIcon size={15} /></ToolbarBtn>;
      case 'table':
        return (
          <span onContextMenu={onCtx} style={{ display: 'inline-flex', filter: menuHl ? 'brightness(1.3)' : undefined }}>
            <TableSelect editor={editor} language={language} hideTooltip={tipOff} active={ui.table} />
          </span>
        );
      case 'find':
        return <ToolbarBtn {...ctxProps} active={findOpen || menuHl} onClick={() => { if (findOpen) closeFindBar(); else openFindBar(); }} title={TRANSLATIONS[language].editor.findInNoteF3}><Search size={15} /></ToolbarBtn>;
      case 'characters':
        return <ToolbarBtn {...ctxProps} active={characterMapOpen || menuHl} disabled={readOnly} onClick={() => { setShowMoreMenu(false); setCharacterMapOpen(true); }} title={TRANSLATIONS[language].editor.characterMapAltM}><Sigma size={15} /></ToolbarBtn>;
      case 'emojis':
        return <ToolbarBtn {...ctxProps} active={emojiPickerOpen || menuHl} disabled={readOnly} onClick={() => { setShowMoreMenu(false); setEmojiPickerOpen(true); }} title={TRANSLATIONS[language].editor.emojiPickerAltE}><Smile size={15} /></ToolbarBtn>;
      case 'video':
        return (
          <span onContextMenu={onCtx} style={{ display: 'inline-flex', filter: menuHl ? 'brightness(1.3)' : undefined }}>
            <VideoSelect
              editor={editor}
              language={language}
              hideTooltip={tipOff}
              active={editor.state.selection instanceof NodeSelection && editor.state.selection.node.type.name === 'videoEmbed'}
            />
          </span>
        );
      default:
        return null;
    }
  };

  // Loader con gracia: las cargas locales resuelven en ms y no deben
  // parpadear el overlay con blur; solo se muestra si tarda de verdad.
  const [showSlowLoader, setShowSlowLoader] = useState(false);
  useEffect(() => {
    if (!isNoteLoading) {
      setShowSlowLoader(false);
      return;
    }
    const t = setTimeout(() => setShowSlowLoader(true), 160);
    return () => clearTimeout(t);
  }, [isNoteLoading]);

  const noteLoader = (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 50,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 14,
        background: 'var(--overlay-bg, rgba(8, 8, 14, 0.55))',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        pointerEvents: 'all',
      }}
    >
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ repeat: Infinity, duration: 0.9, ease: 'linear' }}
        style={{
          width: 28,
          height: 28,
          borderRadius: '50%',
          border: '2px solid rgba(255,255,255,0.12)',
          borderTopColor: 'var(--accent)',
          boxShadow: '0 0 12px var(--accent-glow)',
        }}
      />
      <span style={{
        fontSize: 'calc(12.5px * var(--ui-scale))',
        color: 'var(--text-secondary)',
        letterSpacing: '0.02em',
      }}>
        {TRANSLATIONS[language].editor.loadingNote}
      </span>
    </div>
  );

  const formattingToolbarRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const toolbar = formattingToolbarRef.current;
    if (!toolbar || !editor) return;
    if (toolbarWidthScaleRef.current !== uiScale) {
      toolbarWidthScaleRef.current = uiScale;
      toolbarUnitWidthsRef.current.clear();
    }
    const widths = toolbarUnitWidthsRef.current;
    const update = () => {
      const style = getComputedStyle(toolbar);
      const available = toolbar.clientWidth - parseFloat(style.paddingLeft || '0') - parseFloat(style.paddingRight || '0');
      const gap = parseFloat(style.columnGap || '0') || 0;
      if (available <= 0) return;
      toolbar.querySelectorAll<HTMLElement>(':scope > [data-formatting-unit][data-toolbar-id]').forEach((unit) => {
        const id = unit.dataset.toolbarId as ToolbarItemId;
        if (id) widths.set(id, unit.getBoundingClientRect().width);
      });
      const allWidths = visibleToolbarIds.map((id) => widths.get(id) ?? 0);
      const moreWidth = moreMenuAnchorRef.current?.getBoundingClientRect().width || 27;
      const layout = layoutToolbar(allWidths, available, gap, moreWidth, hiddenToolbarSet.size > 0);
      const nextOverflow = visibleToolbarIds.length - layout.visibleCount;
      setToolbarOverflowCount((prev) => (prev === nextOverflow ? prev : nextOverflow));
      setToolbarBreakIndex((prev) => (prev === layout.breakIndex ? prev : layout.breakIndex));
    };
    update();
    let frame = 0;
    const observer = new ResizeObserver(() => {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; update(); });
    });
    observer.observe(toolbar);
    toolbar.querySelectorAll(':scope > [data-formatting-unit]').forEach(unit => observer.observe(unit));
    return () => { observer.disconnect(); if (frame) cancelAnimationFrame(frame); };
  }, [editor, note?.id, hiddenToolbarIds, hiddenToolbarSet, visibleToolbarIds, uiScale, toolbarOverflowCount]);

  useLayoutEffect(() => {
    const toolbar = formattingToolbarRef.current;
    if (!toolbar) return;
    const units = Array.from(toolbar.querySelectorAll<HTMLElement>(':scope > [data-formatting-unit]'));
    const breaks = Array.from(toolbar.querySelectorAll<HTMLElement>(':scope > [data-formatting-break]'));
    breaks.forEach((element, index) => {
      const display = index === toolbarBreakIndex ? 'block' : 'none';
      if (element.style.display !== display) element.style.display = display;
      units[index]?.classList.toggle('is-row-start', index === toolbarBreakIndex);
    });
  }, [toolbarBreakIndex, toolbarOverflowCount, hiddenToolbarIds, editor, note?.id, uiScale]);

  const noteTabs = (
    <>
      {/* Pestañas (Tabs) Premium */}
      {openNoteIds.length > 0 && (
        <div className="note-tabs-bar">
          {(tabEdges.left || tabEdges.right) && (
            <Tooltip label={TRANSLATIONS[language].editor.holdToScrollTabsLeft} placement="bottom">
              <button type="button" className="tab-scroll-btn is-left" disabled={!tabEdges.left}
                aria-label={TRANSLATIONS[language].editor.scrollTabsLeft}
                onPointerDown={event => startTabScroll(event, -1)}
                onPointerUp={stopTabScroll}
                onPointerCancel={stopTabScroll}
                onLostPointerCapture={stopTabScroll}
                onClick={event => { if (event.detail === 0) scrollTabs(-1); }}><ChevronLeft size={15} /></button>
            </Tooltip>
          )}
          <div className="tab-strip-viewport">
          {tabEdges.left && (
            <div
              aria-hidden="true"
              style={{
                position: 'absolute', left: 0, top: 0, bottom: 0, width: 30,
                pointerEvents: 'none', zIndex: 5,
                background: 'linear-gradient(to right, var(--bg-sidebar), transparent)',
              }}
            />
          )}
          {tabEdges.right && (
            <div
              aria-hidden="true"
              style={{
                position: 'absolute', right: 0, top: 0, bottom: 0, width: 30,
                pointerEvents: 'none', zIndex: 5,
                background: 'linear-gradient(to left, var(--bg-sidebar), transparent)',
              }}
            />
          )}
          <div
            ref={attachTabStrip}
            role="tablist"
            aria-label={TRANSLATIONS[language].editor.openTabs}
            className={`tab-strip ${tabsWidthMode === 'wide' ? 'tabs-wide' : ''} ${draggingTabId ? 'is-reordering' : ''}`}
            style={{ borderBottom: 'none', overscrollBehaviorX: 'none' }}
            onKeyDown={(e) => {
              if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
                const tabEl = (e.target as HTMLElement).closest<HTMLElement>('.editor-tab');
                const currentId = tabEl?.dataset.noteId;
                const currentIndex = currentId ? openNoteIds.indexOf(currentId) : -1;
                const targetIndex = currentIndex + (e.key === 'ArrowLeft' ? -1 : 1);
                if (currentId && onReorderTabs && currentIndex >= 0 && targetIndex >= 0 && targetIndex < openNoteIds.length) {
                  e.preventDefault();
                  e.stopPropagation();
                  const targetId = openNoteIds[targetIndex];
                  onReorderTabs(currentId, targetId, e.key === 'ArrowLeft' ? 'before' : 'after');
                  const strip = e.currentTarget;
                  requestAnimationFrame(() => {
                    strip.querySelector<HTMLButtonElement>(`[data-note-id="${CSS.escape(currentId)}"] .editor-tab-main`)?.focus();
                  });
                }
                return;
              }
              if (e.altKey || e.ctrlKey || e.metaKey) return;
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
              const mains = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('.editor-tab-main'));
              const current = mains.findIndex(b => b === document.activeElement);
              if (current < 0 || !mains.length) return;
              e.preventDefault();
              const nextIndex = e.key === 'Home'
                ? 0
                : e.key === 'End'
                  ? mains.length - 1
                  : (current + (e.key === 'ArrowRight' ? 1 : -1) + mains.length) % mains.length;
              const target = mains[nextIndex];
              const id = target.closest<HTMLElement>('.editor-tab')?.dataset.noteId;
              if (id) onSelectNote?.(id);
              target.focus();
            }}
            onScroll={handleTabStripScroll}
            onPointerMove={handleTabStripPointerMove}
            onPointerLeave={handleTabStripPointerLeave}
            onDragOver={(e) => {
              if (!draggingTabIdRef.current) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
            }}
            onDrop={clearTabDrag}
            onDragEnd={clearTabDrag}
          >
            {openNoteIds.map((tabId) => {
              const tabNote = notes.find(n => n.id === tabId);
              if (!tabNote) return null;

              const isActive = note?.id === tabId;
              const draft = draftCache[tabId];
              const displayTitle = draft ? draft.title : tabNote.title;
              const isDirty = draft !== undefined && !autosaveEnabled;

              const folder = folders.find(f => f.id === tabNote.folder_id);
              const folderColor = folder ? folder.color : 'transparent';
              const dropClass = tabDropHint?.id === tabId
                ? (tabDropHint.edge === 'before' ? 'drop-before' : 'drop-after')
                : '';
              const tabTitle = displayTitle || (TRANSLATIONS[language].main.untitled);
              const tabLabel = isDirty
                ? `${tabTitle}, ${TRANSLATIONS[language].editor.unsavedChanges}`
                : tabTitle;

              return (
                <Tooltip
                  key={tabId}
                  placement="bottom"
                  label={
                    draggingTabId ? '' : (
                    <>
                      <span style={{ fontWeight: 600 }}>{displayTitle || (TRANSLATIONS[language].main.untitled)}</span>
                      {folder?.name && (
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 9,
                          color: folder.color || 'var(--text-muted)',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                        }}>
                          <FolderIcon name={folder.icon} color={folder.color || 'currentColor'} size={10} />
                          {folder.name}
                        </span>
                      )}
                    </>
                    )
                  }
                >
                <div
                  data-note-id={tabId}
                  draggable
                  className={`editor-tab ${isActive ? 'active' : ''} ${draggingTabId === tabId ? 'is-dragging' : ''} ${dropClass}`}
                  onMouseDown={(event) => {
                    if (event.button === 1) {
                      event.preventDefault();
                      return;
                    }
                    if (event.button !== 0) return;
                    pressedTabRef.current = tabId;
                    if (tabPressTimerRef.current !== null) clearTimeout(tabPressTimerRef.current);
                    // Dejar terminar el mousedown nativo antes de enfocar el
                    // editor. No cancelar el evento: debe permitir arrastrar.
                    tabPressTimerRef.current = setTimeout(() => {
                      tabPressTimerRef.current = null;
                      onSelectNote?.(tabId);
                    }, 0);
                  }}
                  onClick={(event) => {
                    if (event.button !== 0) return;
                    const selectedOnPress = event.detail > 0 && pressedTabRef.current === tabId;
                    pressedTabRef.current = null;
                    // Mantener click para activaciones por teclado o código.
                    if (!selectedOnPress) {
                      if (tabPressTimerRef.current !== null) clearTimeout(tabPressTimerRef.current);
                      tabPressTimerRef.current = null;
                      onSelectNote?.(tabId);
                    }
                  }}
                  onAuxClick={(event) => {
                    if (event.button !== 1) return;
                    event.preventDefault();
                    event.stopPropagation();
                    if (tabPressTimerRef.current !== null) clearTimeout(tabPressTimerRef.current);
                    tabPressTimerRef.current = null;
                    pressedTabRef.current = null;
                    onCloseTab?.(tabId);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const menuWidth = 190;
                    const menuHeight = 460;
                    setTabContextMenu({
                      tabId,
                      x: Math.min(e.clientX, Math.max(8, window.innerWidth - menuWidth - 8)),
                      y: Math.min(e.clientY, Math.max(8, window.innerHeight - menuHeight - 8)),
                    });
                  }}
                  onDragStart={(e) => {
                    handleTabMouseLeave(e);
                    if ((e.target as HTMLElement).closest('.tab-close-btn')) {
                      e.preventDefault();
                      return;
                    }
                    e.dataTransfer.setData(TAB_DRAG_MIME, tabId);
                    e.dataTransfer.setData('text/plain', tabId);
                    e.dataTransfer.effectAllowed = 'move';
                    draggingTabIdRef.current = tabId;
                    document.documentElement.classList.add('tab-dragging');
                    setDraggingTabId(tabId);
                    setTabDropHint(null);
                  }}
                  onDragOver={(e) => {
                    const fromId = draggingTabIdRef.current;
                    if (!fromId || fromId === tabId) return;
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect = 'move';
                    const edge = tabDropEdge(e);
                    setTabDropHint(prev => (prev?.id === tabId && prev.edge === edge) ? prev : { id: tabId, edge });
                  }}
                  onDragLeave={(e) => {
                    const next = e.relatedTarget as Node | null;
                    if (next && e.currentTarget.contains(next)) return;
                    setTabDropHint(prev => (prev?.id === tabId ? null : prev));
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const fromId = e.dataTransfer.getData(TAB_DRAG_MIME) || e.dataTransfer.getData('text/plain');
                    const edge = tabDropEdge(e);
                    clearTabDrag();
                    if (fromId && openNoteIds.includes(fromId)) {
                      onReorderTabs?.(fromId, tabId, edge);
                    }
                  }}
                  onDragEnd={clearTabDrag}
                  onMouseEnter={handleTabMouseEnter}
                  onMouseLeave={handleTabMouseLeave}
                >
                  {isActive && (
                    <div
                      className="active-tab-glow"
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        height: 2,
                        borderRadius: '8px 8px 0 0',
                        background: 'var(--accent)',
                        boxShadow: '0 0 8px var(--accent-glow)',
                        pointerEvents: 'none',
                      }}
                    />
                  )}

                  <button
                    type="button"
                    role="tab"
                    id={`note-tab-${tabId}`}
                    aria-controls="note-editor-tabpanel"
                    aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
                    className="editor-tab-main"
                    aria-selected={isActive}
                    tabIndex={isActive ? 0 : -1}
                    aria-label={tabLabel}
                    onClick={(event) => { if (event.detail === 0) onSelectNote?.(tabId); }}
                  >
                    {folder && (
                      <span
                        aria-hidden="true"
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: folderColor,
                          boxShadow: `0 0 6px ${folderColor}`,
                          display: 'inline-block',
                          flexShrink: 0,
                        }}
                      />
                    )}
                    {tabNote.pinned === 1 && (
                      <Star size={10} color={pinColor} fill={pinColor} stroke="none" style={{ flexShrink: 0 }} aria-hidden="true" />
                    )}
                    {openStickyIds.includes(tabId) && (
                      <AppWindow size={10} color={floatingColor} style={{ flexShrink: 0 }} aria-hidden="true" />
                    )}
                    {isDirty && (
                      <span className="editor-tab-dirty" aria-hidden="true" />
                    )}

                    <span className="editor-tab-title">
                      <span className="editor-tab-title-text">
                        {displayTitle || (TRANSLATIONS[language].main.untitled)}
                      </span>
                    </span>
                  </button>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, position: 'relative' }}>
                    <button
                      type="button"
                      className="tab-close-btn"
                      draggable={false}
                      aria-label={`${TRANSLATIONS[language].editor.closeTab}: ${tabTitle}`}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        if (e.button === 1) e.preventDefault();
                        if (tabPressTimerRef.current !== null) clearTimeout(tabPressTimerRef.current);
                        tabPressTimerRef.current = null;
                        pressedTabRef.current = null;
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCloseTab?.(tabId);
                      }}
                    >
                      <X size={10} />
                    </button>
                  </div>
                </div>
                </Tooltip>
              );
            })}

          </div>
          </div>
          <div className="tab-bar-actions">
            {(tabEdges.left || tabEdges.right) && (
              <Tooltip label={TRANSLATIONS[language].editor.holdToScrollTabsRight} placement="bottom">
                <button type="button" className="tab-scroll-btn" disabled={!tabEdges.right}
                  aria-label={TRANSLATIONS[language].editor.scrollTabsRight}
                  onPointerDown={event => startTabScroll(event, 1)}
                  onPointerUp={stopTabScroll}
                  onPointerCancel={stopTabScroll}
                  onLostPointerCapture={stopTabScroll}
                  onClick={event => { if (event.detail === 0) scrollTabs(1); }}><ChevronRight size={15} /></button>
              </Tooltip>
            )}
            <Tooltip label={TRANSLATIONS[language].emptyState.newNote} placement="bottom">
              <button type="button" className="tab-new-btn" onClick={onCreateNote}
                aria-label={TRANSLATIONS[language].emptyState.newNote}><Plus size={14} /></button>
            </Tooltip>
          </div>
        </div>
      )}

      {tabContextMenu && createPortal(
        (() => {
          const tabIndex = openNoteIds.indexOf(tabContextMenu.tabId);
          const hasOtherTabs = openNoteIds.length > 1;
          const hasTabsToRight = tabIndex >= 0 && tabIndex < openNoteIds.length - 1;
          const tabMenuNote = notes.find(n => n.id === tabContextMenu.tabId);
          const tabCurrentFolderId = tabMenuNote?.folder_id ?? null;
          const itemStyle = (disabled = false): CSSProperties => ({
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            width: '100%',
            padding: '8px 10px',
            border: 'none',
            borderRadius: 5,
            background: 'transparent',
            color: disabled ? 'var(--text-muted)' : 'var(--text-primary)',
            opacity: disabled ? 0.45 : 1,
            cursor: disabled ? 'default' : 'pointer',
            textAlign: 'left',
            fontSize: 12,
          });
          const runAction = (action?: () => void) => {
            if (!action) return;
            setTabContextMenu(null);
            action();
          };

          return (
            <>
              <div
                style={{ position: 'fixed', inset: 0, zIndex: 100000 }}
                onMouseDown={() => setTabContextMenu(null)}
              />
              <div
                role="menu"
                aria-label={tabMenuNote?.title || TRANSLATIONS[language].main.untitled}
                className="glass-effect"
                style={{
                  position: 'fixed',
                  left: tabContextMenu.x,
                  top: tabContextMenu.y,
                  zIndex: 100001,
                  minWidth: 190,
                  maxWidth: 260,
                  maxHeight: 'calc(100vh - 16px)',
                  overflowY: 'auto',
                  padding: 5,
                  background: 'var(--bg-modal)',
                  border: '1px solid var(--border)',
                  borderRadius: 7,
                  boxShadow: 'var(--shadow-elevated, 0 12px 32px rgba(0,0,0,0.45))',
                }}
                onMouseDown={event => event.stopPropagation()}
              >
                <button
                  type="button"
                  disabled={!canReopenClosedTab}
                  style={itemStyle(!canReopenClosedTab)}
                  role="menuitem" onClick={() => runAction(onReopenClosedTab)}
                  onMouseEnter={event => { if (canReopenClosedTab) event.currentTarget.style.background = 'var(--bg-hover)'; }}
                  onMouseLeave={event => { event.currentTarget.style.background = 'transparent'; }}
                >
                  <RotateCcw size={14} />
                  {TRANSLATIONS[language].editor.reopenClosedTab}
                </button>
                <button
                  type="button"
                  style={itemStyle()}
                  role="menuitem" onClick={() => runAction(() => onCloseTab?.(tabContextMenu.tabId))}
                  onMouseEnter={event => { event.currentTarget.style.background = 'var(--bg-hover)'; }}
                  onMouseLeave={event => { event.currentTarget.style.background = 'transparent'; }}
                >
                  <X size={14} />
                  {TRANSLATIONS[language].editor.closeTab}
                </button>
                <button
                  type="button"
                  style={itemStyle()}
                  role="menuitem" onClick={() => runAction(() => onDuplicateNote?.(tabContextMenu.tabId))}
                  onMouseEnter={event => { event.currentTarget.style.background = 'var(--bg-hover)'; }}
                  onMouseLeave={event => { event.currentTarget.style.background = 'transparent'; }}
                >
                  <Copy size={14} />
                  {TRANSLATIONS[language].editor.duplicateNote}
                </button>
                <button
                  type="button"
                  style={{ ...itemStyle(), color: 'var(--danger)' }}
                  role="menuitem" onClick={() => runAction(() => onRequestDeleteNote?.(tabContextMenu.tabId))}
                  onMouseEnter={event => { event.currentTarget.style.background = 'rgba(var(--danger-rgb, 239, 68, 68), 0.12)'; }}
                  onMouseLeave={event => { event.currentTarget.style.background = 'transparent'; }}
                >
                  <Trash2 size={14} />
                  {TRANSLATIONS[language].editor.deleteNote}
                </button>
                <button
                  type="button"
                  disabled={!hasOtherTabs}
                  style={itemStyle(!hasOtherTabs)}
                  role="menuitem" onClick={() => runAction(() => onCloseOtherTabs?.(tabContextMenu.tabId))}
                  onMouseEnter={event => { if (hasOtherTabs) event.currentTarget.style.background = 'var(--bg-hover)'; }}
                  onMouseLeave={event => { event.currentTarget.style.background = 'transparent'; }}
                >
                  <PanelLeft size={14} />
                  {TRANSLATIONS[language].editor.closeOtherTabs}
                </button>
                <button
                  type="button"
                  disabled={!hasTabsToRight}
                  style={itemStyle(!hasTabsToRight)}
                  role="menuitem" onClick={() => runAction(() => onCloseTabsToRight?.(tabContextMenu.tabId))}
                  onMouseEnter={event => { if (hasTabsToRight) event.currentTarget.style.background = 'var(--bg-hover)'; }}
                  onMouseLeave={event => { event.currentTarget.style.background = 'transparent'; }}
                >
                  <PanelLeft size={14} style={{ transform: 'rotate(180deg)' }} />
                  {TRANSLATIONS[language].editor.closeTabsToTheRight}
                </button>
                {onMoveNote && (
                  <>
                    <div style={{ height: 1, margin: '4px 6px', background: 'var(--border)' }} />
                    <div style={{ padding: '4px 10px', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <FolderInput size={11} />
                      <span>{TRANSLATIONS[language].noteList.moveTo2}</span>
                    </div>
                    <div style={{ maxHeight: 150, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <button
                        type="button"
                        role="menuitem"
                        style={{ ...itemStyle(), gap: 6, padding: '6px 10px' }}
                        onClick={() => runAction(() => { void onMoveNote(tabContextMenu.tabId, null); })}
                        onMouseEnter={event => { event.currentTarget.style.background = 'var(--bg-hover)'; }}
                        onMouseLeave={event => { event.currentTarget.style.background = 'transparent'; }}
                      >
                        <span style={{ flexShrink: 0 }}>📄</span>
                        <span>{t.sidebar.allNotes}</span>
                        {tabCurrentFolderId === null && <Check size={13} style={{ marginLeft: 'auto', flexShrink: 0 }} aria-hidden="true" />}
                      </button>
                      {folders.map(f => (
                        <button
                          key={f.id}
                          type="button"
                          role="menuitem"
                          style={{ ...itemStyle(), gap: 6, padding: '6px 10px' }}
                          onClick={() => runAction(() => { void onMoveNote(tabContextMenu.tabId, f.id); })}
                          onMouseEnter={event => { event.currentTarget.style.background = 'var(--bg-hover)'; }}
                          onMouseLeave={event => { event.currentTarget.style.background = 'transparent'; }}
                        >
                          <FolderIcon name={f.icon} color={f.color} size={13} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                          {tabCurrentFolderId === f.id && <Check size={13} style={{ marginLeft: 'auto', flexShrink: 0 }} aria-hidden="true" />}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                <div style={{ height: 1, margin: '4px 6px', background: 'var(--border)' }} />
                <button
                  type="button"
                  style={itemStyle()}
                  role="menuitem" onClick={() => runAction(onCloseAllTabs)}
                  onMouseEnter={event => { event.currentTarget.style.background = 'var(--bg-hover)'; }}
                  onMouseLeave={event => { event.currentTarget.style.background = 'transparent'; }}
                >
                  <X size={14} />
                  {TRANSLATIONS[language].editor.closeAllTabs}
                </button>
              </div>
            </>
          );
        })(),
        document.body
      )}

    </>
  );

  if (!note) {
    return (
      <div ref={editorRootRef} role="tabpanel" id="note-editor-tabpanel" className="glass-effect editor-glass" style={{
        flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0,
        background: 'var(--bg-editor)', position: 'relative', overflow: 'hidden',
      }}>
        {noteTabs}
        {isNoteLoading ? noteLoader : <EditorEmptyState language={language} onCreateNote={onCreateNote} onShowNotes={layoutMode === 1 ? onToggleLayout : undefined} />}
      </div>
    );
  }

  return (
    <div
      ref={editorRootRef}
      role="tabpanel"
      id="note-editor-tabpanel"
      aria-labelledby={`note-tab-${note.id}`}
      className={`glass-effect editor-glass ${isFocused ? 'focused-immersive' : ''}`}
      style={{ flex: 1, display: 'flex', flexDirection: 'column', background: 'var(--bg-editor)', overflow: 'hidden', position: 'relative' }}
    >
      {showSlowLoader && noteLoader}
      {showHistory && note && (
        <Suspense fallback={null}>
          <VersionHistoryModal
            note={note}
            language={language}
            onClose={() => setShowHistory(false)}
            onRestore={handleRestoreRevision}
          />
        </Suspense>
      )}
      {characterMapOpen && editor && (
        <Suspense fallback={null}>
          <CharacterMapModal
            editor={editor}
            language={language}
            uiScale={uiScale}
            onClose={() => setCharacterMapOpen(false)}
          />
        </Suspense>
      )}
      {emojiPickerOpen && editor && (
        <Suspense fallback={(
          <div className="modal-overlay character-map-overlay emoji-picker-overlay" style={{ ...modalOverlayStyle, zIndex: 10020, '--ui-scale': uiScale.toString() } as CSSProperties} role="status">
            <div className="modal emoji-picker-loading">
              <span className="character-map-title-icon"><Smile size={19} aria-hidden="true" /></span>
              <span>{TRANSLATIONS[language].editor.loadingEmojis}</span>
            </div>
          </div>
        )}>
          <EmojiPickerModal editor={editor} language={language} uiScale={uiScale} onClose={() => setEmojiPickerOpen(false)} />
        </Suspense>
      )}
      {noteTabs}

      {/* Title Container (Moved from below) */}
      <div style={{
        padding: '20px 48px 16px',
        flexShrink: 0,
        borderBottom: '1px solid var(--border)',
        background: 'linear-gradient(to bottom, var(--bg-sidebar) 0%, var(--bg-editor) 100%)',
        position: 'relative',
        boxShadow: '0 4px 15px rgba(0, 0, 0, 0.18)',
      }}>
        {/* Top glowing cyber border line */}
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 1, background: 'linear-gradient(90deg, transparent 0%, var(--accent) 50%, transparent 100%)', opacity: 0.6 }} />

        {/* Aviso de Papelera: la nota es de solo lectura (readOnly solo es
            true en la vista de Papelera). Atenúa también el título de abajo. */}
        {readOnly && note && (
          <div
            role="status"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '7px 12px',
              marginBottom: 10,
              borderRadius: 8,
              background: 'rgba(var(--danger-rgb, 239, 68, 68), 0.08)',
              border: '1px solid rgba(var(--danger-rgb, 239, 68, 68), 0.3)',
              fontSize: 'calc(12px * var(--ui-scale))',
              color: 'var(--danger-text)',
            }}
          >
            <Trash2 size={13} style={{ flexShrink: 0 }} />
            <span>{t.noteList.trashReadOnly}</span>
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 24 }}>
          {showBackButton && (
            <Tooltip placement="bottom" label={TRANSLATIONS[language].editor.back}>
              <button
                type="button"
                onClick={onBack}
                className="btn-icon"
                aria-label={TRANSLATIONS[language].editor.back}
                style={{
                  width: 34, height: 34, borderRadius: 9, flexShrink: 0, marginTop: 2,
                  color: 'var(--text-muted)',
                }}
              >
                <ArrowLeft size={16} />
              </button>
            </Tooltip>
          )}
          <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
            <input
              ref={titleInputRef}
              value={localTitle}
              readOnly={readOnly}
              aria-readonly={readOnly}
              onChange={e => updateTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  (e.target as HTMLInputElement).blur();
                  editor?.commands.focus('start');
                } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                  e.preventDefault();
                  handleManualSave();
                } else if (e.key === 'Escape') {
                  (e.target as HTMLInputElement).blur();
                  const listEl = document.querySelector('[data-notelist-container="true"]') as HTMLElement | null;
                  listEl?.focus();
                }
              }}
              onContextMenu={(e) => {
                lastContextMenuTargetRef.current = 'title';
                lastContextMenuElementRef.current = null;
                lastContextMenuTimeRef.current = Date.now();
                e.stopPropagation();
              }}
              placeholder={t.editor.placeholderTitle}
              aria-label={t.editor.placeholderTitle}
              className="title-input"
              maxLength={NOTE_TITLE_MAX_LENGTH}
              style={{
                // La identidad (favorito/flotante) tiñe borde y glow solo
                // cuando aplica; el resto del aspecto vive en .title-input.
                ['--title-border' as string]: pinned || isFloatingNote ? identityBorder : 'transparent',
                ['--title-glow' as string]: pinned || isFloatingNote ? identityGlow : 'none',
                opacity: readOnly ? 0.6 : 1,
              } as CSSProperties}
            />
          </div>
          
          {/* Note-Level Actions Toolbar Panel */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            flexShrink: 0,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            padding: '4px 6px',
            borderRadius: 'var(--radius-md)',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
          }}>
            {/* Guardar manual (alineado a la izquierda / primero).
                Sin espacio reservado: solo existe con cambios pendientes. */}
            {!autosaveEnabled && hasUnsavedChanges && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  overflow: 'visible',
                  whiteSpace: 'nowrap',
                  padding: '2px 3px',
                  marginRight: 4,
                }}
              >
                <Tooltip placement="bottom" label={TRANSLATIONS[language].editor.saveNoteCtrlS}>
                  <button
                    type="button"
                    onClick={handleManualSave}
                    className={saveShineOn ? 'cyber-save-shine' : undefined}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '6px 11px',
                      minHeight: 32,
                      borderRadius: 6,
                      border: '1px solid rgba(255, 255, 255, 0.14)',
                      background: 'var(--accent-dim)',
                      color: 'var(--accent-light)',
                      cursor: 'pointer',
                      fontSize: 11,
                      fontWeight: 600,
                      transition: 'background 0.15s ease, color 0.15s ease',
                    }}
                    onMouseEnter={e => {
                      e.currentTarget.style.background = 'var(--accent)';
                      e.currentTarget.style.color = '#ffffff';
                    }}
                    onMouseLeave={e => {
                      e.currentTarget.style.background = 'var(--accent-dim)';
                      e.currentTarget.style.color = 'var(--accent-light)';
                    }}
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    <Save size={15} />
                    <span>{TRANSLATIONS[language].editor.saveManual}</span>
                  </button>
                </Tooltip>
                <div style={{ width: 1, alignSelf: 'stretch', minHeight: 18, background: 'var(--border)', margin: '4px 6px', flexShrink: 0 }} />
              </div>
            )}

            {/* Grupo 1: Marcadores y Estado de Nota (Favorito, Flotante, Eliminar) */}
            {/* Favorite */}
            <Tooltip placement="bottom" label={pinned ? (TRANSLATIONS[language].editor.removeFromFavoritesAltS) : (TRANSLATIONS[language].editor.addToFavoritesAltS)}>
            <button
              type="button"
              onClick={handlePin}
              aria-label={pinned ? (TRANSLATIONS[language].editor.removeFromFavoritesAltS) : (TRANSLATIONS[language].editor.addToFavoritesAltS)}
              aria-pressed={pinned}
              style={{
                ...noteActionBtnStyle(pinned),
                ...(pinned ? {
                  color: pinColor,
                  background: 'rgba(var(--pin-rgb, 245, 158, 11), 0.14)',
                  border: '1px solid rgba(var(--pin-rgb, 245, 158, 11), 0.45)',
                } : {}),
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = 'var(--bg-hover)';
                e.currentTarget.style.color = 'var(--text-primary)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = pinned ? 'rgba(var(--pin-rgb, 245, 158, 11), 0.14)' : 'transparent';
                e.currentTarget.style.color = pinned ? pinColor : 'var(--text-muted)';
                e.currentTarget.style.border = pinned ? '1px solid rgba(var(--pin-rgb, 245, 158, 11), 0.45)' : '1px solid transparent';
              }}
            >
              <Star size={15} fill={pinned ? pinColor : 'none'} color={pinned ? pinColor : 'currentColor'} stroke={pinned ? 'none' : 'currentColor'} strokeWidth={pinned ? 0 : 2} />
            </button>
            </Tooltip>

            {/* Abrir / mostrar nota flotante */}
            <Tooltip placement="bottom" label={`${isFloatingNote ? t.noteList.showFloatingNote : t.noteList.openSticky} (Alt+A)`}>
              <button
                type="button"
                onClick={toggleStickyNote}
                aria-label={`${isFloatingNote ? t.noteList.showFloatingNote : t.noteList.openSticky} (Alt+A)`}
                aria-pressed={isFloatingNote}
                style={{
                  ...noteActionBtnStyle(isFloatingNote),
                  ...(isFloatingNote ? {
                    color: floatingColor,
                    background: 'rgba(var(--floating-rgb, 34, 211, 238), 0.14)',
                    border: '1px solid rgba(var(--floating-rgb, 34, 211, 238), 0.45)',
                  } : {}),
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.background = 'var(--bg-hover)';
                  e.currentTarget.style.color = 'var(--text-primary)';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.background = isFloatingNote ? 'rgba(var(--floating-rgb, 34, 211, 238), 0.14)' : 'transparent';
                  e.currentTarget.style.color = isFloatingNote ? floatingColor : 'var(--text-muted)';
                  e.currentTarget.style.border = isFloatingNote ? '1px solid rgba(var(--floating-rgb, 34, 211, 238), 0.45)' : '1px solid transparent';
                }}
              >
                <AppWindow size={15} color={isFloatingNote ? floatingColor : 'currentColor'} />
              </button>
            </Tooltip>

            {/* Eliminar nota (misma confirmación que la lista) */}
            {!readOnly && note?.id && (
              <Tooltip placement="bottom" label={TRANSLATIONS[language].editor.deleteNoteAltDel}>
              <button
                type="button"
                onClick={() => onRequestDeleteNote?.(note.id)}
                aria-label={TRANSLATIONS[language].editor.deleteNoteAltDel}
                style={noteActionBtnStyle(false)}
                onMouseEnter={e => {
                  e.currentTarget.style.background = 'rgba(var(--danger-rgb, 239, 68, 68), 0.12)';
                  e.currentTarget.style.color = 'var(--danger)';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.background = 'transparent';
                  e.currentTarget.style.color = 'var(--text-muted)';
                }}
              >
                <Trash2 size={15} />
              </button>
              </Tooltip>
            )}

            <div style={{ width: 1, height: 18, background: 'var(--border)', margin: '0 3px' }} />

            {/* Grupo 2: Vistas y Edición (HTML, Columnas) */}
            <Tooltip placement="bottom" label={TRANSLATIONS[language].editor.hTMLViewAltH}>
            <button
              type="button"
              onClick={() => setIsRaw(!isRaw)}
              aria-label={TRANSLATIONS[language].editor.hTMLViewAltH}
              aria-pressed={isRaw}
              style={noteActionBtnStyle(isRaw)}
              onMouseEnter={e => {
                e.currentTarget.style.background = 'var(--bg-hover)';
                e.currentTarget.style.color = 'var(--text-primary)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = isRaw ? 'var(--accent-dim)' : 'transparent';
                e.currentTarget.style.color = isRaw ? 'var(--accent-light)' : 'var(--text-muted)';
              }}
            >
              <Braces size={15} />
            </button>
            </Tooltip>

            {exportMenu}

            {/* Historial de versiones */}
            <Tooltip placement="bottom" label={TRANSLATIONS[language].editor.versionHistoryAltR}>
            <button
              type="button"
              onClick={() => setShowHistory(true)}
              aria-label={TRANSLATIONS[language].editor.versionHistoryAltR}
              style={noteActionBtnStyle(false)}
              onMouseEnter={e => {
                e.currentTarget.style.background = 'var(--bg-hover)';
                e.currentTarget.style.color = 'var(--text-primary)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = 'transparent';
                e.currentTarget.style.color = 'var(--text-muted)';
              }}
            >
              <History size={15} />
            </button>
            </Tooltip>

          </div>
        </div>
      </div>
                {/* Toolbar Container */}
      <div style={{
        display: 'flex', flexDirection: 'column', borderBottom: '1px solid var(--border)',
        flexShrink: 0, background: 'var(--bg-notelist)',
        position: 'relative', // Necesario para que la barra de imagen se posicione absolutamente
      }}>
        <div ref={formattingToolbarRef} className="formatting-toolbar">
          {editor && (
            <>
              {renderedToolbarGroups.map((group, gi) => group.map((gid, index) => (
                <Fragment key={gid}>
                  <div data-formatting-break style={{ display: 'none' }} aria-hidden="true" />
                  <div data-formatting-unit data-toolbar-id={gid} className="formatting-toolbar-unit">
                    {gi > 0 && index === 0 && <div className="formatting-toolbar-divider" aria-hidden="true" />}
                    {renderToolbarControl(gid)}
                  </div>
                </Fragment>
              )))}

              {moreToolbarItems.length > 0 && (
                <>
                <div data-formatting-break style={{ display: 'none' }} aria-hidden="true" />
                <div data-formatting-unit className="formatting-toolbar-unit" style={{ position: 'relative' }}>
                  {(() => {
                    const moreTipOff = !!toolbarMenu || showMoreMenu;
                    const moreTrigger = (
                      <button
                        ref={moreMenuAnchorRef}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => { setToolbarMenu(null); setShowMoreMenu((v) => !v); }}
                        className={`btn-icon toolbar-btn${showMoreMenu ? ' is-active' : ''}`}
                        aria-haspopup="menu"
                        aria-expanded={showMoreMenu}
                        aria-label={TRANSLATIONS[language].editor.moreEditorControls}
                        style={{ position: 'relative' }}
                      >                      <MoreHorizontal size={15} />
                        <span style={{
                          position: 'absolute', top: 1, right: 1, minWidth: 13, height: 13,
                          borderRadius: 7, background: 'var(--accent)', color: 'var(--text-on-accent)',
                          fontSize: 8.5, fontWeight: 800, lineHeight: '13px', textAlign: 'center',
                          padding: '0 2px',
                        }}>
                          {moreToolbarItems.length}
                        </span>
                      </button>
                    );
                    return moreTipOff ? moreTrigger : (
                      <Tooltip label={fill(TRANSLATIONS[language].editor.moreLength, { length: moreToolbarItems.length })} placement="bottom">
                        {moreTrigger}
                      </Tooltip>
                    );
                  })()}
                  {showMoreMenu && createPortal(
                      <div
                        data-more-menu="true"
                        data-word-menu="true"
                        style={{
                        ...moreMenuStyle,
                        // Igual que el overlay de los desplegables: si uno se
                        // abre desde aquí, el overlay queda por encima y un
                        // clic fuera cierra ambos.
                        zIndex: WORD_MENU_OVERLAY_Z,
                        overflowY: 'auto', padding: 6,
                        borderRadius: 10, background: 'rgba(var(--editor-menu-rgb, 10,10,18), 0.97)',
                        border: '1px solid var(--border)', boxShadow: 'var(--shadow-elevated, 0 10px 28px rgba(0, 0, 0, 0.5))',
                        display: 'flex', flexDirection: 'column', gap: 2,
                        userSelect: 'none', WebkitUserSelect: 'none',
                      }}>
                        {moreToolbarItems.map((def) => (
                          <div
                            key={def.id}
                            role="button"
                            tabIndex={-1}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => {
                              // Los portales (menús desplegables y su overlay)
                              // burbujean por el árbol React: un clic fuera de
                              // esta fila no debe reenviarse al control.
                              if (!e.currentTarget.contains(e.target as Node)) return;
                              // Clic en la etiqueta o el relleno: reenvía al control.
                              // Clics directos sobre el control se dejan pasar.
                              if ((e.target as HTMLElement).closest('button, input, select, textarea, a')) return;
                              const control = e.currentTarget.querySelector('button, input') as HTMLElement | null;
                              control?.click();
                              if (control instanceof HTMLInputElement) control.focus();
                            }}
                            className="word-menu-item"
                            style={{
                              display: 'flex', alignItems: 'center', gap: 8, padding: '3px 6px',
                              borderRadius: 6, cursor: 'pointer',
                            }}
                          >
                            <span style={{ display: 'inline-flex', flexShrink: 0 }}>
                              {renderToolbarControl(def.id, true)}
                            </span>
                            <span
                              className="more-label"
                              style={{
                                flex: 1, fontSize: 12,
                                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                              }}
                            >
                              {toolbarLabel(def.id, language)}
                            </span>
                          </div>
                        ))}
                        <div role="separator" style={{ height: 1, flexShrink: 0, background: 'var(--border)', margin: '6px 4px' }} />
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={resetToolbarItems}
                          className="word-menu-item is-muted"
                          style={{
                            display: 'flex', alignItems: 'center', width: '100%', padding: '6px 10px',
                            fontSize: 12, borderRadius: 6, cursor: 'pointer',
                            border: 'none', textAlign: 'left',
                          }}
                        >
                          {TRANSLATIONS[language].editor.showAllButtons}
                        </button>
                      </div>,
                      document.body
                  )}
                </div>
                </>
              )}
            </>
          )}
        </div>

        {/* Menú contextual de la barra: ocultar selectivo hacia "Más". */}
        {toolbarMenu && createPortal(
          <div
            data-toolbar-menu="true"
            style={{
              position: 'fixed', left: toolbarMenu.x, top: toolbarMenu.y, zIndex: WORD_MENU_Z,
              minWidth: 200, padding: 5, borderRadius: 9, background: 'rgba(var(--editor-menu-rgb, 10,10,18), 0.97)',
              border: '1px solid var(--border)', boxShadow: 'var(--shadow-elevated, 0 10px 28px rgba(0, 0, 0, 0.5))',
              display: 'flex', flexDirection: 'column', gap: 1,
              userSelect: 'none', WebkitUserSelect: 'none',
            }}>
              <div style={{
                padding: '6px 10px 7px', fontSize: 10, fontWeight: 800,
                letterSpacing: '0.08em', textTransform: 'uppercase',
                color: 'var(--text-muted)', borderBottom: '1px solid var(--border)',
                marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>
                {toolbarItemLabel(toolbarMenu.id)}
              </div>
              {toolbarMenu.inMore ? (
                hiddenToolbarSet.has(toolbarMenu.id) ? (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => showToolbarItem(toolbarMenu.id)}
                  className="word-menu-item"
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '6px 10px',
                    fontSize: 12, borderRadius: 6, cursor: 'pointer',
                    border: 'none', textAlign: 'left',
                  }}
                >
                  <Eye size={13} style={{ opacity: 0.75, flexShrink: 0 }} />
                  <span>{TRANSLATIONS[language].editor.showInToolbar}</span>
                </button>
                ) : null
              ) : (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => hideToolbarItem(toolbarMenu.id)}
                  className="word-menu-item"
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '6px 10px',
                    fontSize: 12, borderRadius: 6, cursor: 'pointer',
                    border: 'none', textAlign: 'left',
                  }}
                >
                  <EyeOff size={13} style={{ opacity: 0.75, flexShrink: 0 }} />
                  <span>{TRANSLATIONS[language].editor.hide}</span>
                </button>
              )}
              <div role="separator" style={{ height: 1, flexShrink: 0, background: 'var(--border)', margin: '6px 4px' }} />
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={resetToolbarItems}
                className="word-menu-item is-muted"
                style={{
                  display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '6px 10px',
                  fontSize: 12, borderRadius: 6, cursor: 'pointer',
                  border: 'none', textAlign: 'left',
                }}
              >
                <RotateCcw size={13} style={{ opacity: 0.75, flexShrink: 0 }} />
                <span>{TRANSLATIONS[language].editor.showAllButtons}</span>
              </button>
            </div>,
          document.body,
        )}

        {/* Barra flotante de formato (estilo Word): solo ante selección de
            texto. Convive con la barra fija y el menú de click derecho.
            Los desplegables de fuente/tamaño usan portal con z-index
            superior, así que la tapan sin necesidad de desmontarla.
            OJO: siempre montada mientras haya editor (también en readOnly /
            Papelera): tippy mueve su nodo fuera del árbol React y desmontarla
            lanza NotFoundError en removeChild. Se oculta vía shouldShow. */}
        {editor && (
          <BubbleMenu
            editor={editor}
            tippyOptions={{
              placement: 'top', offset: [0, 8], arrow: false,
              onCreate: instance => { textBubbleMenuRef.current = instance; },
              onDestroy: instance => {
                if (textBubbleMenuRef.current === instance) textBubbleMenuRef.current = null;
              },
            }}
            shouldShow={({ editor: e, state }) => {
              if (readOnlyRef.current || contextMenuOpenRef.current) return false;
              if (!showFloatingToolbarRef.current) return false;
              if (!e.isEditable) return false;
              // Durante un arrastre de selección (click sostenido) la barra
              // estorba: solo se muestra al soltar el botón.
              if (isDragSelectingRef.current) return false;
              // Durante una selección con modificadores pulsados/mantenidos
              // (Shift, Ctrl, Alt, Meta), no mostrar hasta soltar el modificador.
              if (isModifierSelectingRef.current) return false;
              const { selection } = state;
              if (dismissedTextSelectionRef.current?.eq(selection)) return false;
              if (selection.empty) return false;
              if ('node' in selection && selection.node) return false;
              // No mostrar si solo hay espacios o saltos de línea (sin nada de texto).
              const selectedText = state.doc.textBetween(selection.from, selection.to);
              if (!selectedText.trim()) return false;
              return true;
            }}
          >
            <div
              data-editor-toolbar="text"
              onMouseDown={(e) => e.preventDefault()}
              style={{
                display: 'flex', alignItems: 'center', gap: 2, padding: 5,
                borderRadius: 10, background: 'rgba(var(--editor-menu-rgb, 10, 10, 18), 0.96)',
                border: '1px solid var(--border)',
                boxShadow: 'var(--shadow-elevated, 0 10px 28px rgba(0, 0, 0, 0.5))',
              }}
            >
              <ToolbarBtn tooltipSide="top" onClick={() => editor.chain().focus().toggleBold().run()} active={ui.bold} title={TRANSLATIONS[language].editor.bold}><Bold size={14} /></ToolbarBtn>
              <ToolbarBtn tooltipSide="top" onClick={() => editor.chain().focus().toggleItalic().run()} active={ui.italic} title={TRANSLATIONS[language].editor.italic}><Italic size={14} /></ToolbarBtn>
              <ToolbarBtn tooltipSide="top" onClick={() => editor.chain().focus().toggleUnderline().run()} active={ui.underline} title={TRANSLATIONS[language].editor.underline}><UnderlineIcon size={14} /></ToolbarBtn>
              <div style={{ width: 1, height: 16, background: 'var(--border)', margin: '0 3px' }} />
              <FloatingFontSizeSelect editor={editor} language={language} defaultSize={Math.round(15 * uiScale)} />
              <Tooltip label={TRANSLATIONS[language].editor.closeForNow} placement="top">
                <button
                  type="button"
                  className="editor-context-bar-close"
                  aria-label={TRANSLATIONS[language].editor.hideTextToolbar}
                  onClick={event => {
                    const restoreFocus = document.activeElement === event.currentTarget;
                    dismissedTextSelectionRef.current = editor.state.selection;
                    textBubbleMenuRef.current?.hide();
                    if (restoreFocus) editor.view.focus();
                  }}
                ><X size={13} /></button>
              </Tooltip>
            </div>
          </BubbleMenu>
        )}

        {/* Barra de imagen flotante: posicionada absolutamente para no desplazar el contenido */}
        <AnimatePresence>
          {editor && ui.image && showImageToolbar && !imageToolbarDismissed && !readOnly && (
            <motion.div
              data-editor-toolbar="image"
              onMouseDown={event => event.preventDefault()}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
              style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                zIndex: 20,
                background: 'rgba(var(--editor-menu-rgb, 10, 10, 18), 0.92)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
                borderTop: '1px solid var(--border)',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '8px 16px',
                boxShadow: 'var(--shadow-elevated, 0 4px 20px rgba(0,0,0,0.5))',
              }}
            >
              <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--accent)', textTransform: 'uppercase' }}>{TRANSLATIONS[language].editor.image}</span>
              <div style={{ display: 'flex', gap: 4 }}>
                <ToolbarBtn onClick={() => updateSelectedImageAttributes({ align: 'left' })} active={ui.imageAlign === 'left'} title={TRANSLATIONS[language].editor.left}><AlignLeft size={14} /></ToolbarBtn>
                <ToolbarBtn onClick={() => updateSelectedImageAttributes({ align: 'center' })} active={ui.imageAlign === 'center'} title={TRANSLATIONS[language].editor.center}><AlignCenter size={14} /></ToolbarBtn>
                <ToolbarBtn onClick={() => updateSelectedImageAttributes({ align: 'right' })} active={ui.imageAlign === 'right'} title={TRANSLATIONS[language].editor.right}><AlignRight size={14} /></ToolbarBtn>
              </div>
              <div style={{ width: 1, height: 14, background: 'var(--border)', margin: '0 4px' }} />
              <div style={{ display: 'flex', gap: 4 }}>
                {['20%', '40%', '60%', '80%', '100%'].map(size => (
                  <motion.button
                    key={size}
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => updateSelectedImageAttributes({ width: size })}
                    style={{
                      padding: '4px 8px', fontSize: 10, fontWeight: 700, borderRadius: 4,
                      border: '1px solid var(--border)', cursor: 'pointer',
                      background: ui.imageWidth === size ? 'var(--accent)' : 'transparent',
                      color: ui.imageWidth === size ? 'var(--text-on-accent)' : 'var(--text-muted)',
                    }}
                  >
                    {size}
                  </motion.button>
                ))}
              </div>
              <Tooltip label={TRANSLATIONS[language].editor.closeForNow} placement="bottom">
                <button
                  type="button"
                  className="editor-context-bar-close"
                  aria-label={TRANSLATIONS[language].editor.hideImageToolbar}
                  onClick={event => {
                    setImageToolbarDismissed(true);
                    if (document.activeElement === event.currentTarget) editor.view.focus();
                  }}
                ><X size={13} /></button>
              </Tooltip>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Barra de tabla: filas/columnas mientras el cursor está en una tabla */}
        <AnimatePresence>
          {editor && ui.table && !ui.image && showTableToolbar && !tableToolbarDismissed && !readOnly && (
            <motion.div
              data-editor-toolbar="table"
              onMouseDown={event => event.preventDefault()}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
              style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                zIndex: 20,
                background: 'rgba(var(--editor-menu-rgb, 10, 10, 18), 0.92)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
                borderTop: '1px solid var(--border)',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '8px 16px',
                boxShadow: 'var(--shadow-elevated, 0 4px 20px rgba(0,0,0,0.5))',
              }}
            >
              <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--accent)', textTransform: 'uppercase' }}>{TRANSLATIONS[language].editor.table}</span>
              <div style={{ display: 'flex', gap: 4 }}>
                <ToolbarBtn onClick={() => editor.chain().focus().addRowBefore().run()} title={TRANSLATIONS[language].editor.insertRowAbove}><ArrowUp size={14} /></ToolbarBtn>
                <ToolbarBtn onClick={() => editor.chain().focus().addRowAfter().run()} title={TRANSLATIONS[language].editor.insertRowBelow}><ArrowDown size={14} /></ToolbarBtn>
                <ToolbarBtn onClick={() => editor.chain().focus().deleteRow().run()} title={TRANSLATIONS[language].editor.deleteRow}><Minus size={14} /></ToolbarBtn>
              </div>
              <div style={{ width: 1, height: 14, background: 'var(--border)', margin: '0 4px' }} />
              <div style={{ display: 'flex', gap: 4 }}>
                <ToolbarBtn onClick={() => editor.chain().focus().addColumnBefore().run()} title={TRANSLATIONS[language].editor.insertColumnLeft}><ArrowLeft size={14} /></ToolbarBtn>
                <ToolbarBtn onClick={() => editor.chain().focus().addColumnAfter().run()} title={TRANSLATIONS[language].editor.insertColumnRight}><ArrowRight size={14} /></ToolbarBtn>
                <ToolbarBtn onClick={() => editor.chain().focus().deleteColumn().run()} title={TRANSLATIONS[language].editor.deleteColumn}><Minus size={14} /></ToolbarBtn>
              </div>
              <div style={{ width: 1, height: 14, background: 'var(--border)', margin: '0 4px' }} />
              <ToolbarBtn
                onClick={() => editor.chain().focus().toggleHeaderRow().run()}
                active={isTableHeaderRow(editor)}
                title={TRANSLATIONS[language].editor.toggleHeaderRow}
              >
                <PanelTop size={14} />
              </ToolbarBtn>
              <ToolbarBtn
                onClick={() => editor.chain().focus().toggleHeaderColumn().run()}
                active={isTableHeaderColumn(editor)}
                title={TRANSLATIONS[language].editor.toggleHeaderColumn}
              >
                <PanelLeft size={14} />
              </ToolbarBtn>
              <div style={{ width: 1, height: 14, background: 'var(--border)', margin: '0 4px' }} />
              <ToolbarBtn onClick={() => editor.chain().focus().deleteTable().run()} title={TRANSLATIONS[language].editor.deleteTable}><Trash2 size={14} /></ToolbarBtn>
              <Tooltip label={TRANSLATIONS[language].editor.closeForNow} placement="bottom">
                <button
                  type="button"
                  className="editor-context-bar-close"
                  aria-label={TRANSLATIONS[language].editor.hideTableToolbar}
                  onClick={event => {
                    dismissedTablePositionRef.current = selectedTablePosition(editor);
                    setTableToolbarDismissed(true);
                    if (document.activeElement === event.currentTarget) editor.view.focus();
                  }}
                ><X size={13} /></button>
              </Tooltip>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Editor Area: relative wrapper para que el minimapa flote a la derecha */}
      <div style={{ flex: 1, display: 'flex', position: 'relative', overflow: 'hidden', minHeight: 0 }}>
        {/* Buscador en nota (F3): flotante arriba a la derecha, estilo suite. */}
        {findOpen && (
          <div
            role="search"
            style={{
              position: 'absolute',
              top: 8,
              right: showMinimap ? MINIMAP_WIDTH + 16 : 12,
              zIndex: 30,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
              padding: 6,
              borderRadius: 10,
              background: 'rgba(var(--editor-menu-rgb, 10, 10, 18), 0.96)',
              border: '1px solid var(--border)',
              boxShadow: 'var(--shadow-elevated, 0 10px 28px rgba(0, 0, 0, 0.5))',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <div className="search-field note-find-field">
                <Search size={13} className="search-icon" aria-hidden="true" />
                <input
                  ref={findInputRef}
                  value={findQuery}
                  onChange={(e) => { setFindQuery(e.target.value); setFindIndex(0); }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') { e.preventDefault(); stepFindMatch(e.shiftKey ? -1 : 1); }
                    else if (e.key === 'Escape') { e.preventDefault(); closeFindBar(); }
                  }}
                  placeholder={TRANSLATIONS[language].editor.findInNote}
                  aria-label={TRANSLATIONS[language].editor.findInNote2}
                  onContextMenu={findInputMenu.onContextMenu}
                />
                <span className="search-underline" aria-hidden="true" />
              </div>
              <span style={{
                fontSize: 10, fontWeight: 700, color: findCount > 0 ? 'var(--text-muted)' : 'var(--danger)',
                fontVariantNumeric: 'tabular-nums', minWidth: 44, textAlign: 'center', whiteSpace: 'nowrap',
              }}>
                {findQuery.trim()
                  ? (findCount > 0
                    ? (fill(TRANSLATIONS[language].editor.value1OfFindCount, { value1: findCurrent + 1, findCount: findCount }))
                    : (TRANSLATIONS[language].editor.noResults))
                  : ''}
              </span>
              <ToolbarBtn
                onClick={() => stepFindMatch(-1)}
                title={TRANSLATIONS[language].editor.previousShiftEnter}
              >
                <ArrowUp size={13} />
              </ToolbarBtn>
              <ToolbarBtn
                onClick={() => stepFindMatch(1)}
                title={TRANSLATIONS[language].editor.nextEnter}
              >
                <ArrowDown size={13} />
              </ToolbarBtn>
              <ToolbarBtn onClick={closeFindBar} title={TRANSLATIONS[language].editor.closeEsc}>
                <X size={13} />
              </ToolbarBtn>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <input
                value={findReplace}
                onChange={(e) => setFindReplace(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); replaceFindCurrent(); }
                  else if (e.key === 'Escape') { e.preventDefault(); closeFindBar(); }
                }}
                placeholder={TRANSLATIONS[language].editor.replaceWith}
                aria-label={TRANSLATIONS[language].editor.replaceWith2}
                onContextMenu={findInputMenu.onContextMenu}
                style={{
                  width: 150, background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border)',
                  borderRadius: 6, outline: 'none', color: 'var(--text-primary)', fontSize: 12,
                  padding: '3px 6px', marginLeft: 0,
                }}
              />
              <span style={{ minWidth: 44 }} />
              <ToolbarBtn
                onClick={replaceFindCurrent}
                title={TRANSLATIONS[language].editor.replaceCurrent}
              >
                <Replace size={13} />
              </ToolbarBtn>
              <ToolbarBtn
                onClick={replaceFindAll}
                title={TRANSLATIONS[language].editor.replaceAll}
              >
                <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: '0.02em' }}>
                  {TRANSLATIONS[language].editor.all}
                </span>
              </ToolbarBtn>
              <span style={{ width: 26 }} />
            </div>
            {findInputMenu.menu}
          </div>
        )}
        {/* Editor Content Container (Scrolling) */}
        <div
          ref={scrollContainerRef}
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            overflowY: 'auto',
            paddingRight: showMinimap ? MINIMAP_WIDTH + 10 : 10,
            transition: 'padding-right 0.22s ease',
            position: 'relative',
          }}
        >
        {/* Overlay invisible del gutter: solo captura el clic derecho para
            abrir su menú. Sin tooltip a propósito: se cruza a cada rato al
            trabajar y el nombre de la barra ya es visible por sí mismo. */}
        {showLineGutter && (
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              bottom: 0,
              width: 50,
              zIndex: 2,
              cursor: 'default',
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openGutterMenu(e.clientX, e.clientY);
            }}
          />
        )}

        {/* Capa de guías de continuación (↳) del gutter: la pinta
            paintWrapGuides por DOM directo y se desplaza con el contenido. */}
        {showLineGutter && (
          <div ref={wrapGuidesRef} aria-hidden="true" className="wrap-guides-layer" />
        )}

        <div 
          className={showLineGutter ? 'show-line-numbers' : ''}
          style={{ position: 'relative', cursor: 'text', flex: '1 0 auto', display: 'flex', flexDirection: 'column' }}
          onMouseDown={(e) => {
            if (showLineGutter && e.button === 2) {
              const rect = scrollContainerRef.current?.getBoundingClientRect();
              if (rect && e.clientX >= rect.left && e.clientX <= rect.left + 50) {
                e.stopPropagation();
                return;
              }
            }
            if (e.button === 2 && editor) {
              const { from, to } = editor.state.selection;
              if (from !== to) {
                lastContextMenuTargetRef.current = 'editor';
                lastContextMenuTimeRef.current = Date.now();
                e.preventDefault();
              }
            }
          }}
          onContextMenu={(e) => {
            if (showLineGutter) {
              const rect = scrollContainerRef.current?.getBoundingClientRect();
              if (rect && e.clientX >= rect.left && e.clientX <= rect.left + 50) {
                e.preventDefault();
                e.stopPropagation();
                openGutterMenu(e.clientX, e.clientY);
                return;
              }
            }
            lastContextMenuTargetRef.current = 'editor';
            lastContextMenuElementRef.current = e.target as HTMLElement;
            lastContextMenuTimeRef.current = Date.now();
          }}
          onClick={(e) => {
            if (editor && e.target === e.currentTarget) {
              editor.commands.focus('end');
            }
          }}
        >
          {isRaw ? (
            <textarea
              value={(editor?.getHTML() || '').replace(/(<img\b[^>]*\bsrc=["'])(data:image\/[^"']*)(["'])/gi, '$1[image]$3')}
              readOnly
              style={{
                width: '100%', height: '100%', padding: '0 48px 32px', background: 'transparent',
                color: 'var(--accent-light)', fontFamily: 'var(--font-mono)', fontSize: 'calc(15px * var(--ui-scale))', lineHeight: 1.3,
                border: 'none', outline: 'none', resize: 'none', flex: '1 0 auto',
              }}
            />
          ) : null}
          {editor && <EditorContent editor={editor} style={{ display: isRaw ? 'none' : undefined, minHeight: '100%', width: '100%', flex: '1 0 auto' }} />}
        </div>

      </div>

      {/* ─── Minimap (retraíble) ─────────────────────────────────── */}
      <div
        ref={minimapRef}
        onMouseDown={event => event.preventDefault()}
        onClick={showMinimap ? handleMinimapClick : undefined}
        onContextMenu={(e) => {
          if (!showMinimap) return;
          e.preventDefault();
          e.stopPropagation();
          const MENU_WIDTH = 180;
          const MENU_HEIGHT = 48;
          const margin = 10;
          let x = e.clientX;
          let y = e.clientY;
          if (x + MENU_WIDTH + margin > window.innerWidth) {
            x = window.innerWidth - MENU_WIDTH - margin;
          }
          if (y + MENU_HEIGHT + margin > window.innerHeight) {
            y = window.innerHeight - MENU_HEIGHT - margin;
          }
          setMinimapMenu({ x: Math.max(margin, x), y: Math.max(margin, y) });
        }}
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          bottom: 0,
          width: showMinimap ? MINIMAP_WIDTH : 0,
          background: 'rgba(var(--minimap-rgb, 8, 8, 16), 0.85)',
          borderLeft: showMinimap ? '1px solid var(--border)' : '1px solid transparent',
          overflow: 'hidden',
          cursor: showMinimap ? 'pointer' : 'default',
          zIndex: 5,
          userSelect: 'none',
          opacity: showMinimap ? 1 : 0,
          pointerEvents: showMinimap ? 'auto' : 'none',
          transition: 'width 0.22s ease, opacity 0.18s ease, border-color 0.22s ease',
        }}
      >
        {/* Contenido escalado: clona el DOM del ProseMirror con los mismos estilos */}
        <div
          ref={minimapPanRef}
          aria-hidden="true"
          inert
          className={showLineGutter ? 'show-line-numbers' : undefined}
          style={{ pointerEvents: 'none', willChange: 'transform' }}
        >
          <div
            ref={minimapContentRef}
            className="ProseMirror minimap-prose"
            style={{
              width: minimapScale > 0 ? MINIMAP_WIDTH / minimapScale : 1280,
              transform: `scale(${minimapScale})`,
              transformOrigin: 'top left',
              pointerEvents: 'none',
            }}
          />
        </div>
        {/* Indicador de viewport (arrastrable) — actualizado vía DOM directo */}
        <div
          ref={minimapIndicatorRef}
          onMouseDown={handleMinimapIndicatorMouseDown}
          onClick={event => event.stopPropagation()}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            display: 'none', // se muestra vía updateMinimapIndicator()
            background: 'var(--minimap-viewport-bg, var(--accent))',
            opacity: 'var(--minimap-viewport-opacity, 0.15)',
            borderTop: '1px solid var(--minimap-viewport-border, var(--accent))',
            borderBottom: '1px solid var(--minimap-viewport-border, var(--accent))',
            cursor: isDragging ? 'grabbing' : 'grab',
            pointerEvents: 'auto',
            transition: 'none',
          }}
        />
      </div>

      {minimapMenu && createPortal(
        <>
          <div
            style={{ position: 'fixed', inset: 0, zIndex: 100000 }}
            onMouseDown={(e) => { e.preventDefault(); setMinimapMenu(null); }}
          />
          <div
            className="glass-effect"
            style={{
              position: 'fixed',
              left: minimapMenu.x,
              top: minimapMenu.y,
              background: 'var(--bg-modal)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-sm)',
              padding: 6,
              zIndex: 100001,
              boxShadow: 'var(--shadow-elevated, 0 8px 32px rgba(0,0,0,0.5))',
              minWidth: 160,
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
            }}
            onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
          >
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onShowMinimapChange?.(!showMinimap);
                setMinimapMenu(null);
              }}
              style={{
                textAlign: 'left', padding: '6px 10px', fontSize: 13,
                background: 'transparent', border: 'none', borderRadius: 4,
                color: 'var(--text-primary)', cursor: 'pointer',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
            >
              {showMinimap
                ? (TRANSLATIONS[language].editor.hideMinimap)
                : (TRANSLATIONS[language].editor.showMinimap)}
            </button>
          </div>
        </>,
        document.body
      )}

      {gutterMenu && createPortal(
        <>
          <div
            style={{ position: 'fixed', inset: 0, zIndex: 100000 }}
            onMouseDown={(e) => { e.preventDefault(); setGutterMenu(null); }}
          />
          <div
            className="glass-effect"
            style={{
              position: 'fixed',
              left: gutterMenu.x,
              top: gutterMenu.y,
              background: 'var(--bg-modal)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-sm)',
              padding: 6,
              zIndex: 100001,
              boxShadow: 'var(--shadow-elevated, 0 8px 32px rgba(0,0,0,0.5))',
              minWidth: 170,
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
            }}
            onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
          >
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onShowLineGutterChange?.(false);
                setGutterMenu(null);
              }}
              style={{
                textAlign: 'left', padding: '6px 10px', fontSize: 13,
                background: 'transparent', border: 'none', borderRadius: 4,
                color: 'var(--text-primary)', cursor: 'pointer',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
            >
              {TRANSLATIONS[language].editor.hideLineNumbers}
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onShowWrapGuidesChange?.(!showWrapGuides);
                setGutterMenu(null);
              }}
              style={{
                textAlign: 'left', padding: '6px 10px', fontSize: 13,
                background: 'transparent', border: 'none', borderRadius: 4,
                color: 'var(--text-primary)', cursor: 'pointer',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
            >
              {showWrapGuides
                ? (TRANSLATIONS[language].editor.hideWrapGuides)
                : (TRANSLATIONS[language].editor.showWrapGuides)}
            </button>
          </div>
        </>,
        document.body
      )}

      </div>{/* Cierre del wrapper relativo del editor area */}

      <div className="toolbar-strip" style={{
        padding: '4px 12px',
        background: 'var(--bg-notelist)',
        borderTop: '1px solid var(--border)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '4px 12px',
        fontSize: 10,
        color: 'var(--text-muted)',
        fontFamily: 'var(--font-mono)',
        letterSpacing: 0.3,
        flexShrink: 0,
        minHeight: 28,
      }}>
        <div className="editor-status-group">
        {/* Escala UI — sin etiqueta textual; tooltips descriptivos */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          <Tooltip placement="top" label={TRANSLATIONS[language].editor.decreaseUIScale}>
            <button
              type="button"
              onClick={() => onScaleChange?.(Math.max(0.8, parseFloat((uiScale - 0.05).toFixed(2))))}
              style={{
                background: 'transparent', border: 'none', color: 'var(--text-muted)',
                cursor: 'pointer', padding: '2px 3px', display: 'flex', outline: 'none',
              }}
              onMouseEnter={e => { e.currentTarget.style.color = 'var(--accent-light)'; }}
              onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-muted)'; }}
              onMouseDown={e => e.preventDefault()}
            >
              <Minus size={11} />
            </button>
          </Tooltip>

          <Tooltip placement="top" label={TRANSLATIONS[language].editor.interfaceScale}>
            <input
              type="range"
              min="0.8"
              max="1.5"
              step="0.05"
              value={uiScale}
              onChange={(e) => onScaleChange?.(parseFloat(e.target.value))}
              onWheel={(e) => {
                e.preventDefault();
                // Rueda hacia abajo = subir escala (convención de la suite)
                const delta = e.deltaY > 0 ? 0.05 : -0.05;
                const next = Math.min(1.5, Math.max(0.8, parseFloat((uiScale + delta).toFixed(2))));
                if (next !== uiScale) onScaleChange?.(next);
              }}
              aria-label={TRANSLATIONS[language].editor.uIScale}
              style={{
                width: 64, height: 4, background: 'var(--border)', borderRadius: 2,
                appearance: 'none', outline: 'none', cursor: 'pointer', accentColor: 'var(--accent)',
              }}
            />
          </Tooltip>

          <Tooltip placement="top" label={TRANSLATIONS[language].editor.increaseUIScale}>
            <button
              type="button"
              onClick={() => onScaleChange?.(Math.min(1.5, parseFloat((uiScale + 0.05).toFixed(2))))}
              style={{
                background: 'transparent', border: 'none', color: 'var(--text-muted)',
                cursor: 'pointer', padding: '2px 3px', display: 'flex', outline: 'none',
              }}
              onMouseEnter={e => { e.currentTarget.style.color = 'var(--accent-light)'; }}
              onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-muted)'; }}
              onMouseDown={e => e.preventDefault()}
            >
              <Plus size={11} />
            </button>
          </Tooltip>

          <Tooltip placement="top" label={fill(TRANSLATIONS[language].editor.currentScaleValue1, { value1: Math.round(uiScale * 100) })}>
            <span style={{ fontSize: 10, fontWeight: 700, minWidth: 30, color: 'var(--accent-light)', textAlign: 'right', cursor: 'default' }}>
              {Math.round(uiScale * 100)}%
            </span>
          </Tooltip>
        </div>

        {/* Indicadores de teclado (clic para cambiar) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          {showKeyboardIndicators && <>
          <Tooltip
            placement="top"
            label={isCapsLockActive
              ? TRANSLATIONS[language].editor.capsLockOnHint
              : TRANSLATIONS[language].editor.capsLockOffHint}
          >
            <button
              type="button"
              className="kb-badge"
              aria-label={isCapsLockActive
                ? TRANSLATIONS[language].editor.capsLockOnHint
                : TRANSLATIONS[language].editor.capsLockOffHint}
              aria-pressed={isCapsLockActive}
              aria-busy={pendingBadgeToggle === 'caps' || undefined}
              disabled={pendingBadgeToggle === 'caps'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleCapsBadgeClick}
              style={kbBadgeStyle(isCapsLockActive, pendingBadgeToggle === 'caps')}
            >
              CAPS
            </button>
          </Tooltip>
          <Tooltip
            placement="top"
            label={isNumLockActive
              ? TRANSLATIONS[language].editor.numLockOnHint
              : TRANSLATIONS[language].editor.numLockOffHint}
          >
            <button
              type="button"
              className="kb-badge"
              aria-label={isNumLockActive
                ? TRANSLATIONS[language].editor.numLockOnHint
                : TRANSLATIONS[language].editor.numLockOffHint}
              aria-pressed={isNumLockActive}
              aria-busy={pendingBadgeToggle === 'num' || undefined}
              disabled={pendingBadgeToggle === 'num'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleNumBadgeClick}
              style={kbBadgeStyle(isNumLockActive, pendingBadgeToggle === 'num')}
            >
              NUM
            </button>
          </Tooltip>
          <Tooltip
            placement="top"
            label={isOvertype
              ? TRANSLATIONS[language].editor.overtypeOnHint
              : TRANSLATIONS[language].editor.insertOnHint}
          >
            <button
              type="button"
              className="kb-badge"
              aria-label={isOvertype
                ? TRANSLATIONS[language].editor.overtypeOnHint
                : TRANSLATIONS[language].editor.insertOnHint}
              aria-pressed={isOvertype}
              aria-busy={pendingBadgeToggle === 'insert' || undefined}
              disabled={pendingBadgeToggle === 'insert'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleInsBadgeClick}
              style={kbBadgeStyle(isOvertype, pendingBadgeToggle === 'insert')}
            >
              INS
            </button>
          </Tooltip>
          {/* Separador: el selector de diccionario es otra familia, no un indicador de tecla. */}
          <span
            aria-hidden="true"
            style={{ width: 1, height: 14, background: 'var(--border)', opacity: 0.7, margin: '0 5px 0 3px', flexShrink: 0 }}
          />
          </>}
          <SpellCheckSelect language={language} />
        </div>
        </div>

        {(note || showLineCounter || showWordCounter) && (
        <div className="editor-status-group">
        {/* Métricas compactas: números + tooltips */}
        {(showLineCounter || showWordCounter) && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 0,
            flexShrink: 0,
            minWidth: 0,
            overflow: 'hidden',
          }}>
            {showLineCounter && (
              <>
                <Tooltip
                  placement="top"
                  label={fill(TRANSLATIONS[language].editor.lineLineColumnCol, { line: lineInfo.line, col: lineInfo.col })}
                >
                  <span style={{ cursor: 'default', padding: '0 6px', opacity: 0.9 }}>
                    <span className="sr-only">{fill(TRANSLATIONS[language].editor.lineLineColumnCol, { line: lineInfo.line, col: lineInfo.col })}</span>
                    <span aria-hidden="true">{lineInfo.line}:{lineInfo.col}</span>
                  </span>
                </Tooltip>
                <span style={{ opacity: 0.25, userSelect: 'none' }}>·</span>
                <Tooltip
                  placement="top"
                  label={fill(TRANSLATIONS[language].editor.totalLinesTotal, { total: lineInfo.total })}
                >
                  <span style={{ cursor: 'default', padding: '0 6px', opacity: 0.9 }}>
                    <span className="sr-only">{fill(TRANSLATIONS[language].editor.totalLinesTotal, { total: lineInfo.total })}</span>
                    <span aria-hidden="true">{lineInfo.total}L</span>
                  </span>
                </Tooltip>
              </>
            )}
            {showLineCounter && showWordCounter && (
              <span style={{ opacity: 0.25, userSelect: 'none', margin: '0 2px' }}>|</span>
            )}
            {showWordCounter && (
              <>
                <Tooltip
                  placement="top"
                  label={fill(TRANSLATIONS[language].editor.wordCount, { words: textMetrics.words.toLocaleString(intlLocale(language)) })}
                >
                  <span style={{ cursor: 'default', padding: '0 6px', opacity: 0.9 }}>
                    <span className="sr-only">{fill(TRANSLATIONS[language].editor.wordCount, { words: textMetrics.words.toLocaleString(intlLocale(language)) })}</span>
                    <span aria-hidden="true">{textMetrics.words}{TRANSLATIONS[language].editor.w}</span>
                  </span>
                </Tooltip>
                <span style={{ opacity: 0.25, userSelect: 'none' }}>·</span>
                <Tooltip
                  placement="top"
                  label={fill(TRANSLATIONS[language].editor.charactersCount, { chars: textMetrics.chars.toLocaleString(intlLocale(language)) })}
                >
                  <span style={{ cursor: 'default', padding: '0 6px', opacity: 0.9 }}>
                    <span className="sr-only">{fill(TRANSLATIONS[language].editor.charactersCount, { chars: textMetrics.chars.toLocaleString(intlLocale(language)) })}</span>
                    <span aria-hidden="true">{textMetrics.chars}c</span>
                  </span>
                </Tooltip>
                <span style={{ opacity: 0.25, userSelect: 'none' }}>·</span>
                <Tooltip
                  placement="top"
                  label={fill(TRANSLATIONS[language].editor.estimatedReadingTimeReadingTimeMin, { readingTime: textMetrics.readingTime })}
                >
                  <span style={{ cursor: 'default', padding: '0 6px', color: 'var(--accent-light)', fontWeight: 600 }}>
                    ~{textMetrics.readingTime}m
                  </span>
                </Tooltip>
              </>
            )}
          </div>
        )}

        {note && (
          <Tooltip placement="top" label={saveStatusTooltip}>
            <span
              role="status"
              aria-live="polite"
              aria-label={saveStatusTooltip}
              className="note-save-status"
              data-save-status={saveStatus}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                minWidth: 'max-content',
                flexShrink: 0,
                userSelect: 'none',
                color: saveStatus === 'error'
                  ? 'var(--danger-text)'
                  : saveStatus === 'saving' || saveStatus === 'pending'
                    ? 'var(--text-secondary)'
                    : 'var(--text-muted)',
                opacity: saveStatus === 'saved' ? 0.85 : 1,
              }}
            >
              <span
                className={`note-save-led${saveStatus === 'saving' ? ' is-saving' : ''}`}
                style={{
                  background: saveStatus === 'error'
                    ? 'radial-gradient(circle at 35% 35%, #ffffff 0%, #ef4444 46%, rgba(0, 0, 0, 0.55) 100%)'
                    : saveStatus === 'saving' || saveStatus === 'pending'
                      ? 'radial-gradient(circle at 35% 35%, #ffffff 0%, #f59e0b 46%, rgba(0, 0, 0, 0.55) 100%)'
                      : 'radial-gradient(circle at 35% 35%, #ffffff 0%, #34d399 46%, rgba(0, 0, 0, 0.55) 100%)',
                  boxShadow: saveStatus === 'error'
                    ? '0 0 7px rgba(var(--danger-rgb, 239, 68, 68), 0.65)'
                    : saveStatus === 'saving' || saveStatus === 'pending'
                      ? '0 0 7px rgba(var(--pin-rgb, 245, 158, 11), 0.55)'
                      : '0 0 7px rgba(52, 211, 153, 0.45)',
                }}
              />
              <span style={{ position: 'relative', display: 'inline-block', userSelect: 'none' }}>
                <span
                  aria-hidden="true"
                  style={{ visibility: 'hidden', display: 'block', whiteSpace: 'nowrap' }}
                >
                  {widestSaveLabel}
                </span>
                <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', whiteSpace: 'nowrap', overflow: 'hidden' }}>
                  {saveStatusDisplay}
                </span>
              </span>
            </span>
          </Tooltip>
        )}
        </div>
        )}
      </div>

      {/* Menú dedicado del video: editar, copiar/abrir enlace y eliminar. */}
      {videoMenu && editor && createPortal(
        <>
          <div
            data-word-menu="true"
            data-word-menu-overlay="true"
            style={{ position: 'fixed', inset: 0, zIndex: WORD_MENU_OVERLAY_Z }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setVideoMenu(null)}
          />
          <div
            data-word-menu="true"
            role="menu"
            style={{
              position: 'fixed', left: videoMenu.x, top: videoMenu.y, zIndex: WORD_MENU_Z,
              minWidth: 200, padding: 5, borderRadius: 9, background: 'rgba(var(--editor-menu-rgb, 10,10,18), 0.97)',
              border: '1px solid var(--border)', boxShadow: 'var(--shadow-elevated, 0 10px 28px rgba(0, 0, 0, 0.5))',
              display: 'flex', flexDirection: 'column', gap: 1,
              userSelect: 'none', WebkitUserSelect: 'none',
            }}
          >
            <div style={{
              padding: '6px 10px 7px', fontSize: 10, fontWeight: 800,
              letterSpacing: '0.08em', textTransform: 'uppercase',
              color: 'var(--text-muted)', borderBottom: '1px solid var(--border)',
              marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              {TRANSLATIONS[language].editor.video}
            </div>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const node = editor.state.doc.nodeAt(videoMenu.pos);
                const href = (node?.attrs?.href as string) || (node?.attrs?.src as string) || '';
                setVideoMenu(null);
                setVideoEdit({ pos: videoMenu.pos, href });
              }}
              className="word-menu-item"
              style={{
                display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '6px 10px',
                fontSize: 12, borderRadius: 6, cursor: 'pointer', border: 'none', textAlign: 'left',
              }}
            >
              <Pencil size={13} style={{ opacity: 0.75, flexShrink: 0 }} />
              <span>{TRANSLATIONS[language].editor.editVideo}</span>
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const node = editor.state.doc.nodeAt(videoMenu.pos);
                const href = (node?.attrs?.href as string) || (node?.attrs?.src as string) || '';
                setVideoMenu(null);
                if (href) navigator.clipboard.writeText(href).catch(() => {});
              }}
              className="word-menu-item"
              style={{
                display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '6px 10px',
                fontSize: 12, borderRadius: 6, cursor: 'pointer', border: 'none', textAlign: 'left',
              }}
            >
              <Copy size={13} style={{ opacity: 0.75, flexShrink: 0 }} />
              <span>{TRANSLATIONS[language].editor.copyLink}</span>
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const node = editor.state.doc.nodeAt(videoMenu.pos);
                const href = (node?.attrs?.href as string) || (node?.attrs?.src as string) || '';
                setVideoMenu(null);
                if (href) window.cyberNotesAPI.openExternal(href);
              }}
              className="word-menu-item"
              style={{
                display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '6px 10px',
                fontSize: 12, borderRadius: 6, cursor: 'pointer', border: 'none', textAlign: 'left',
              }}
            >
              <ExternalLink size={13} style={{ opacity: 0.75, flexShrink: 0 }} />
              <span>{TRANSLATIONS[language].editor.openInBrowser}</span>
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => deleteVideoNode(videoMenu.pos)}
              className="word-menu-item is-muted"
              style={{
                display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '6px 10px',
                fontSize: 12, borderRadius: 6, cursor: 'pointer', border: 'none', textAlign: 'left',
                color: 'var(--danger)',
              }}
            >
              <Trash2 size={13} style={{ flexShrink: 0 }} />
              <span>{TRANSLATIONS[language].editor.deleteVideo}</span>
            </button>
          </div>
        </>,
        document.body,
      )}
      {videoEdit && editor && (
        <VideoInsertModal
          language={language}
          initialLink={videoEdit.href}
          submitLabel="save"
          onClose={() => setVideoEdit(null)}
          onInsert={(parsed, href) => applyVideoEdit(videoEdit.pos, parsed, href)}
        />
      )}
      {contextMenu && editor && createPortal(        <>
          {/* Backdrop: cierra al mousedown fuera (evita carrera con click del ítem). */}
          <div
            style={{ position: 'fixed', inset: 0, zIndex: 99999 }}
            onMouseDown={(e) => {
              e.preventDefault();
              setContextMenu(null);
            }}
          />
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
              padding: 6,
              zIndex: 100000,
              boxShadow: 'var(--shadow-elevated, 0 8px 32px rgba(0,0,0,0.5))',
              minWidth: 160,
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
            }}
            onMouseDown={(e) => {
              // Evita que el editor pierda la selección / trague el primer click
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={(e) => e.stopPropagation()}
          >
          {(() => {
            const itemStyle = (enabled: boolean): React.CSSProperties => ({
              textAlign: 'left',
              padding: '6px 10px',
              fontSize: 13,
              background: 'transparent',
              border: 'none',
              borderRadius: 4,
              cursor: enabled ? 'pointer' : 'default',
              opacity: enabled ? 1 : 0.45,
              color: !enabled ? 'var(--text-muted)' : 'var(--text-primary)',
            });
            const runAction = (fn: () => void) => {
              try { fn(); } finally { setContextMenu(null); }
            };
            const MenuBtn = ({
              icon,
              label,
              enabled,
              onAction,
              danger,
              extraStyle,
            }: {
              icon?: React.ReactNode;
              label: string;
              enabled: boolean;
              onAction: () => void;
              danger?: boolean;
              extraStyle?: React.CSSProperties;
            }) => (
              <button
                type="button"
                disabled={!enabled}
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!enabled) return;
                  runAction(onAction);
                }}
                style={{
                  ...itemStyle(enabled),
                  ...extraStyle,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
                onMouseEnter={e => {
                  if (enabled) (e.currentTarget as HTMLElement).style.background = danger ? 'var(--danger-dim)' : 'var(--bg-hover)';
                }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
              >
                {icon && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 16, height: 16, color: danger ? 'var(--danger)' : 'inherit', flexShrink: 0 }}>
                    {icon}
                  </span>
                )}
                <span style={{ flex: 1 }}>{label}</span>
              </button>
            );

            const copySelectionOrImage = async () => {
              if (contextMenu.imageSrc) {
                const ok = await window.cyberNotesAPI.writeImageToClipboard(contextMenu.imageSrc);
                if (ok) return;
              }
              document.execCommand('copy');
            };

            const copyLabel = contextMenu.imageSrc
              ? (TRANSLATIONS[language].editor.copyImage)
              : (TRANSLATIONS[language].editor.stickyCopy);

            return (
              <>
          {contextMenu.suggestions && contextMenu.suggestions.length > 0 && (
            <>
              {contextMenu.suggestions.map((suggestion: string) => (
                <button
                  key={suggestion}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    runAction(() => {
                      window.cyberNotesAPI?.replaceMisspelling?.(suggestion);
                    });
                  }}
                  style={{ textAlign: 'left', padding: '6px 10px', fontSize: 13, background: 'transparent', color: 'var(--text-primary)', border: 'none', borderRadius: 4, cursor: 'pointer', fontWeight: 600 }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
                >{suggestion}</button>
              ))}
              <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
            </>
          )}

          {contextMenu.misspelledWord && (
            <>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  runAction(() => {
                    window.cyberNotesAPI?.addToDictionary?.(contextMenu.misspelledWord!);
                  });
                }}
                style={{ textAlign: 'left', padding: '6px 10px', fontSize: 13, background: 'transparent', color: 'var(--success)', border: 'none', borderRadius: 4, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
              >
                <BookPlus size={13} style={{ flexShrink: 0 }} />
                <span>{fill(TRANSLATIONS[language].editor.addMisspelledWordToDictionary, { misspelledWord: contextMenu.misspelledWord })}</span>
              </button>
              <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
            </>
          )}

          {contextMenu.linkHref && (
            <>
              <MenuBtn
                icon={<ExternalLink size={13} />}
                label={TRANSLATIONS[language].editor.openInBrowser2}
                enabled
                extraStyle={{ color: 'var(--accent-light)', fontWeight: 600 }}
                onAction={() => { window.open(contextMenu.linkHref, '_blank'); }}
              />
              <MenuBtn
                icon={<Pencil size={13} />}
                label={TRANSLATIONS[language].editor.editLink}
                enabled
                onAction={() => { setEditLinkData({ href: contextMenu.linkHref! }); }}
              />
              <MenuBtn
                icon={<Unlink size={13} />}
                label={TRANSLATIONS[language].editor.removeLink}
                enabled
                danger
                onAction={() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); }}
              />
              <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
            </>
          )}

          <MenuBtn
            icon={<Undo size={13} />}
            label={TRANSLATIONS[language].editor.undo}
            enabled={contextMenu.canUndo}
            onAction={() => {
              if (contextMenu.target === 'title') {
                titleInputRef.current?.focus();
                document.execCommand('undo');
              } else {
                editor.chain().focus().undo().run();
              }
            }}
          />
          <MenuBtn
            icon={<Redo size={13} />}
            label={TRANSLATIONS[language].editor.redo}
            enabled={contextMenu.canRedo}
            onAction={() => {
              if (contextMenu.target === 'title') {
                titleInputRef.current?.focus();
                document.execCommand('redo');
              } else {
                editor.chain().focus().redo().run();
              }
            }}
          />
          
          <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />

          <MenuBtn
            icon={<Scissors size={13} />}
            label={TRANSLATIONS[language].editor.stickyCut}
            enabled={contextMenu.hasSelection && !readOnly}
            onAction={() => {
              if (contextMenu.target === 'editor' && contextMenu.imageSrc) {
                void cutSelectedImage(editor);
              } else {
                document.execCommand('cut');
              }
            }}
          />
          <MenuBtn
            icon={<Copy size={13} />}
            label={copyLabel}
            enabled={contextMenu.hasSelection || !!contextMenu.imageSrc}
            onAction={() => { void copySelectionOrImage(); }}
          />
          <MenuBtn
            icon={<Clipboard size={13} />}
            label={TRANSLATIONS[language].editor.paste}
            enabled={contextMenu.canPaste}
            onAction={() => {
              if (contextMenu.target === 'editor') {
                void handlePasteFromClipboard();
                return;
              }
              navigator.clipboard.readText().then(text => {
                if (contextMenu.target === 'title') {
                  const input = titleInputRef.current;
                  if (input) {
                    const start = input.selectionStart || 0;
                    const end = input.selectionEnd || 0;
                    const val = input.value;
                    const newVal = val.slice(0, start) + text + val.slice(end);
                    updateTitle(newVal);
                    setTimeout(() => {
                      input.setSelectionRange(start + text.length, start + text.length);
                    }, 0);
                  }
                } else {
                  editor.chain().focus().insertContent(text).run();
                }
              }).catch(() => {
                document.execCommand('paste');
              });
            }}
          />
          
          <MenuBtn
            icon={<CheckSquare size={13} />}
            label={TRANSLATIONS[language].editor.stickySelectAll}
            enabled={contextMenu.hasContent}
            onAction={() => {
              if (contextMenu.target === 'title') {
                titleInputRef.current?.select();
              } else {
                editor.chain().focus().selectAll().run();
              }
            }}
          />
          
          <MenuBtn
            icon={<Trash2 size={13} />}
            label={t.general.delete}
            enabled={contextMenu.hasSelection && !readOnly}
            danger
            onAction={() => {
              if (contextMenu.target === 'title') {
                const input = titleInputRef.current;
                if (input) {
                  const start = input.selectionStart || 0;
                  const end = input.selectionEnd || 0;
                  const val = input.value;
                  const newVal = val.slice(0, start) + val.slice(end);
                  updateTitle(newVal);
                  setTimeout(() => {
                    input.setSelectionRange(start, start);
                  }, 0);
                }
              } else {
                if (removeSelectedImage(editor)) editor.view.focus();
                else editor.chain().focus().deleteSelection().run();
              }
            }}
          />

            {/* Formato de texto enriquecido: no aplica al título (input de texto plano). */}
          {contextMenu.target !== 'title' && (() => {
            const canClearFormatting = (() => {
              if (!editor) return false;
              const { from, to, empty } = editor.state.selection;
              if (empty) return false;

              let hasFormatting = false;
              editor.state.doc.nodesBetween(from, to, (node) => {
                if (hasFormatting) return false;
                if (node.marks && node.marks.length > 0) {
                  hasFormatting = true;
                  return false;
                }
                if (node.isBlock && node.type.name !== 'paragraph' && node.type.name !== 'doc') {
                  hasFormatting = true;
                  return false;
                }
              });
              return hasFormatting;
            })();

            return (
              <>
                <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />

                <MenuBtn
                  icon={<Bold size={13} />}
                  label={TRANSLATIONS[language].editor.bold2}
                  enabled
                  extraStyle={{ fontWeight: 'bold' }}
                  onAction={() => { editor.chain().focus().toggleBold().run(); }}
                />
                <MenuBtn
                  icon={<Italic size={13} />}
                  label={TRANSLATIONS[language].editor.italic2}
                  enabled
                  extraStyle={{ fontStyle: 'italic' }}
                  onAction={() => { editor.chain().focus().toggleItalic().run(); }}
                />
                <MenuBtn
                  icon={<UnderlineIcon size={13} />}
                  label={TRANSLATIONS[language].editor.underline2}
                  enabled
                  extraStyle={{ textDecoration: 'underline' }}
                  onAction={() => { editor.chain().focus().toggleUnderline().run(); }}
                />

                <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />

                <MenuBtn
                  icon={<RemoveFormatting size={13} />}
                  label={TRANSLATIONS[language].editor.clearFormatting}
                  enabled={canClearFormatting}
                  onAction={() => { editor.chain().focus().clearNodes().unsetAllMarks().run(); }}
                />
              </>
            );
          })()}
              </>
            );
          })()}
          </div>
        </>,
        document.body
      )}

      {/* Modal Editar Enlace */}
      {editLinkData && editor && (
        <div style={{
          position: 'fixed', inset: 0, background: 'var(--bg-editor-glass)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000,
        }} data-leave-guard="modal" onClick={() => setEditLinkData(null)}>
          <div style={{
            background: 'var(--bg-modal)', padding: 24, borderRadius: 'var(--radius-lg)',
            width: 400, display: 'flex', flexDirection: 'column', gap: 16, border: '1px solid var(--border)',
            boxShadow: 'var(--shadow-elevated, 0 16px 40px rgba(0,0,0,0.4))',
          }} onClick={e => e.stopPropagation()}>
            <h3 style={{ margin: 0, fontSize: 16, color: 'var(--text-primary)', fontWeight: 600 }}>{TRANSLATIONS[language].editor.editLink}</h3>
            <input
              autoFocus
              type="url"
              value={editLinkData.href}
              onChange={e => setEditLinkData({ href: e.target.value })}
              className="input"
              placeholder="https://"
              onContextMenu={linkInputMenu.onContextMenu}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                   if (editLinkData.href === '') {
                     editor.chain().focus().extendMarkRange('link').unsetLink().run();
                   } else {
                     if (editor.state.selection.empty && !editor.isActive('link')) {
                       editor.chain().focus().insertContent(`<a target="_blank" rel="noopener noreferrer" href="${editLinkData.href}">${editLinkData.href}</a> `).run();
                     } else {
                       editor.chain().focus().extendMarkRange('link').setLink({ href: editLinkData.href }).run();
                     }
                   }
                   setEditLinkData(null);
                }
                if (e.key === 'Escape') setEditLinkData(null);
              }}
            />
            <div className="modal-actions">
              <button type="button" className="modal-action-btn is-cancel" onClick={() => setEditLinkData(null)}>
                {t.general.cancel}
                <KeyHint>Esc</KeyHint>
              </button>
              <button type="button" className="modal-action-btn is-save" onClick={() => {
                 if (editLinkData.href === '') {
                   editor.chain().focus().extendMarkRange('link').unsetLink().run();
                 } else {
                   if (editor.state.selection.empty && !editor.isActive('link')) {
                     editor.chain().focus().insertContent(`<a target="_blank" rel="noopener noreferrer" href="${editLinkData.href}">${editLinkData.href}</a> `).run();
                   } else {
                     editor.chain().focus().extendMarkRange('link').setLink({ href: editLinkData.href }).run();
                   }
                 }
                 setEditLinkData(null);
              }}>
                {t.general.save}
                <EnterGlyph />
              </button>
            </div>

            {linkInputMenu.menu}
          </div>
        </div>
      )}

      {createPortal(
        <div
          style={{
            position: 'fixed',
            top: 48,
            left: 0,
            right: 0,
            display: 'flex',
            justifyContent: 'center',
            pointerEvents: 'none',
            zIndex: 100000,
            padding: '0 16px',
          }}
        >
          <AnimatePresence>
            {capsToast && (
              <motion.div
                key="caps-toast"
                role="status"
                aria-live="polite"
                initial={{ opacity: 0, y: -8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.98 }}
                transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                style={{
                  background: 'linear-gradient(145deg, var(--bg-modal), var(--bg-surface))',
                  border: '1px solid color-mix(in srgb, var(--accent) 38%, var(--border))',
                  color: 'var(--text-primary)',
                  padding: '9px 10px 9px 12px',
                  borderRadius: 12,
                  fontSize: 13,
                  fontWeight: 600,
                  boxShadow: 'var(--shadow-elevated, 0 12px 32px rgba(0,0,0,0.42), 0 0 18px color-mix(in srgb, var(--accent-glow) 55%, transparent))',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  maxWidth: 'min(460px, calc(100vw - 32px))',
                  pointerEvents: 'auto',
                  backdropFilter: 'blur(14px)',
                }}
                className="glass-effect"
              >
                <span
                  aria-hidden
                  style={{
                    width: 26,
                    height: 26,
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                    borderRadius: 8,
                    color: 'var(--accent)',
                    background: 'color-mix(in srgb, var(--accent) 14%, transparent)',
                  }}
                >
                  <Info size={15} />
                </span>
                <span style={{ flex: 1, minWidth: 0, lineHeight: 1.35 }}>{capsToast}</span>
                <button
                  type="button"
                  className="btn-icon"
                  aria-label={TRANSLATIONS[language].editor.capsToastDismiss}
                  onClick={() => {
                    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
                    toastTimeoutRef.current = null;
                    setCapsToast(null);
                  }}
                  style={{ width: 26, height: 26, borderRadius: 8, flexShrink: 0, color: 'var(--text-muted)' }}
                >
                  <X size={14} />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>,
        document.body
      )}

      {/* Caso B — Aviso al salir del editor con cambios sin guardar (modo manual) */}
      {createPortal(
        <AnimatePresence>
          {showLeaveEditorWarning && (
            <motion.div
              key="leave-editor"
              {...modalOverlayMotion}
              style={{ ...modalOverlayStyle, zIndex: 20000 }}
              onClick={() => setShowLeaveEditorWarning(false)}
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
                onClick={e => e.stopPropagation()}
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
                      {TRANSLATIONS[language].editor.ifYouLeaveTheEditorYouWillLose}
                    </p>
                  </div>
                </div>

                <div className="modal-actions is-stack">
                  <button type="button" className="modal-action-btn is-save" onClick={() => { handleManualSave(); setShowLeaveEditorWarning(false); }}>
                    {TRANSLATIONS[language].editor.saveManual}
                    <EnterGlyph />
                  </button>
                  <button type="button" className="modal-action-btn is-danger" onClick={() => { handleRevertToSaved(); setShowLeaveEditorWarning(false); }}>
                    {TRANSLATIONS[language].main.leaveWithoutSaving2}
                  </button>
                  <button type="button" className="modal-action-btn is-cancel" onClick={() => { setShowLeaveEditorWarning(false); editor?.commands.focus(); }}>
                    {TRANSLATIONS[language].editor.keepEditing}
                    <KeyHint>Esc</KeyHint>
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      <style>{`
        .ProseMirror {
          caret-color: var(--text-primary) !important;
        }
        @keyframes cyber-border-pulse {
          0%, 100% {
            border-color: var(--accent);
            filter: brightness(1);
          }
          33% {
            border-color: #ff007f;
            filter: brightness(1.02);
          }
          66% {
            border-color: #00f0ff;
            filter: brightness(1.02);
          }
        }
      `}</style>
    </div>
  );
}
