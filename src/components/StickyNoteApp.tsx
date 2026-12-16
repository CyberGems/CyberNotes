import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useEditor, EditorContent, Editor } from '@tiptap/react';
import { EditorState, NodeSelection, TextSelection } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import TiptapImage from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { Note, ThemeId } from '../types';
import { DEFAULT_STICKY_COLOR, type StickyColorId } from '../../shared/sticky';
import { DEFAULT_STICKY_OPACITY, STICKY_BACKGROUNDS, STICKY_OPACITY_OPTIONS, normalizeStickyOpacity } from '../../shared/sticky';
import { DEFAULT_LANGUAGE, Language, TRANSLATIONS, fill, intlLocale, isLanguage } from '../languages';
import { applyThemeVars } from '../themes';
import { applyEditorFont, DEFAULT_EDITOR_FONT, type EditorFontId } from '../fonts';
import { extractPreview, extractThumb, clampNoteTitle, NOTE_TITLE_MAX_LENGTH } from '../utils/notes';
import { setWindowTitle } from '../utils/windowTitle';
import { getInitialSelection } from '../utils/editorContent';
import { ImageCaret } from '../utils/imageCaret';
import { CustomTextStyle, WordFontFamilySelect, WordFontSizeSelect, VideoEmbed, useWordMenuPosition, WORD_MENU_OVERLAY_Z } from './NoteEditor';
import { layoutSingleRowToolbar } from '../utils/balanceToolbar';
import { CopyableBlockquote, CopyableCodeBlock } from './CopyableBlocks';
import Tooltip from './Tooltip';
import GlobalErrorToast from './GlobalErrorToast';
import { EnterGlyph, KeyHint, useModalKeys, useDialogFocusTrap } from './ModalActions';
import { useExclusiveMenu } from '../hooks/useExclusiveMenu';
import {
  Pin,
  Palette,
  Eye,
  ExternalLink,
  SquareArrowDownLeft,
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Highlighter,
  List,
  ListOrdered,
  Code,
  Undo2,
  Redo2,
  Plus,
  Scissors,
  Copy,
  Clipboard,
  CheckSquare,
  Trash2,
  BookPlus,
  Blend,
  Lock,
  GripVertical,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  MoreHorizontal,
} from 'lucide-react';

interface Props {
  noteId: string;
}

interface StickyColorMeta {
  id: StickyColorId;
  nameKey: keyof typeof TRANSLATIONS.es.editor.stickyColors;
  accent: string;
  accentGlow: string;
  bgDark: string;
  border: string;
  headerBg: string;
}

const STICKY_COLORS: Record<StickyColorId, StickyColorMeta> = {
  'cyber-yellow': {
    id: 'cyber-yellow',
    nameKey: 'yellow',
    accent: '#f59e0b',
    accentGlow: 'rgba(var(--pin-rgb, 245, 158, 11), 0.4)',
    bgDark: STICKY_BACKGROUNDS['cyber-yellow'],
    border: 'rgba(var(--pin-rgb, 245, 158, 11), 0.35)',
    headerBg: '#261e0e',
  },
  'neon-cyan': {
    id: 'neon-cyan',
    nameKey: 'cyan',
    accent: '#06b6d4',
    accentGlow: 'rgba(6, 182, 212, 0.4)',
    bgDark: STICKY_BACKGROUNDS['neon-cyan'],
    border: 'rgba(6, 182, 212, 0.35)',
    headerBg: '#0c202a',
  },
  'matrix-green': {
    id: 'matrix-green',
    nameKey: 'green',
    accent: '#10b981',
    accentGlow: 'rgba(16, 185, 129, 0.4)',
    bgDark: STICKY_BACKGROUNDS['matrix-green'],
    border: 'rgba(16, 185, 129, 0.35)',
    headerBg: '#0c2416',
  },
  'midnight-purple': {
    id: 'midnight-purple',
    nameKey: 'purple',
    accent: '#a855f7',
    accentGlow: 'rgba(168, 85, 247, 0.4)',
    bgDark: STICKY_BACKGROUNDS['midnight-purple'],
    border: 'rgba(168, 85, 247, 0.35)',
    headerBg: '#20102e',
  },
  'cyber-pink': {
    id: 'cyber-pink',
    nameKey: 'pink',
    accent: '#f43f5e',
    accentGlow: 'rgba(244, 63, 94, 0.4)',
    bgDark: STICKY_BACKGROUNDS['cyber-pink'],
    border: 'rgba(244, 63, 94, 0.35)',
    headerBg: '#28101a',
  },
  graphite: {
    id: 'graphite',
    nameKey: 'dark',
    accent: '#38bdf8',
    accentGlow: 'rgba(56, 189, 248, 0.3)',
    bgDark: STICKY_BACKGROUNDS.graphite,
    border: 'rgba(255, 255, 255, 0.14)',
    headerBg: '#181820',
  },
  'electric-blue': {
    id: 'electric-blue',
    nameKey: 'blue',
    accent: '#3b82f6',
    accentGlow: 'rgba(59, 130, 246, 0.4)',
    bgDark: STICKY_BACKGROUNDS['electric-blue'],
    border: 'rgba(59, 130, 246, 0.35)',
    headerBg: '#0e1a36',
  },
  'cyber-orange': {
    id: 'cyber-orange',
    nameKey: 'orange',
    accent: '#f97316',
    accentGlow: 'rgba(249, 115, 22, 0.4)',
    bgDark: STICKY_BACKGROUNDS['cyber-orange'],
    border: 'rgba(249, 115, 22, 0.35)',
    headerBg: '#34180c',
  },
  'acid-lime': {
    id: 'acid-lime',
    nameKey: 'lime',
    accent: '#a3e635',
    accentGlow: 'rgba(163, 230, 53, 0.4)',
    bgDark: STICKY_BACKGROUNDS['acid-lime'],
    border: 'rgba(163, 230, 53, 0.35)',
    headerBg: '#1c2a0c',
  },
  'cyber-red': {
    id: 'cyber-red',
    nameKey: 'red',
    accent: '#ef4444',
    accentGlow: 'rgba(239, 68, 68, 0.4)',
    bgDark: STICKY_BACKGROUNDS['cyber-red'],
    border: 'rgba(239, 68, 68, 0.35)',
    headerBg: '#301010',
  },
};

const MAX_STICKY_IMAGE_DIMENSION = 1400;
const MAX_STICKY_IMAGE_INPUT_BYTES = 20_000_000;
const MAX_STICKY_IMAGE_BYTES = 1_500_000;

class StickyImageTooLargeError extends Error {}

function estimateDataUrlBytes(dataUrl: string): number {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return Math.ceil((base64.length * 3) / 4);
}

async function optimizeStickyImage(blob: Blob): Promise<string> {
  if (!blob.type.startsWith('image/')) {
    throw new Error('Unsupported image type');
  }
  if (blob.size > MAX_STICKY_IMAGE_INPUT_BYTES) {
    throw new StickyImageTooLargeError('Input image is too large to process');
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new window.Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Unable to decode image'));
      element.src = objectUrl;
    });

    const sourceWidth = image.naturalWidth || image.width;
    const sourceHeight = image.naturalHeight || image.height;
    if (!sourceWidth || !sourceHeight) throw new Error('Image has no dimensions');

    let width = Math.max(1, Math.round(sourceWidth * Math.min(1, MAX_STICKY_IMAGE_DIMENSION / sourceWidth, MAX_STICKY_IMAGE_DIMENSION / sourceHeight)));
    let height = Math.max(1, Math.round(sourceHeight * (width / sourceWidth)));
    const outputType = blob.type === 'image/png' ? 'image/png' : 'image/jpeg';
    let quality = 0.86;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is unavailable');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';

    for (let attempt = 0; attempt < 10; attempt++) {
      canvas.width = width;
      canvas.height = height;
      context.clearRect(0, 0, width, height);
      if (outputType === 'image/jpeg') {
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, width, height);
      }
      context.drawImage(image, 0, 0, width, height);

      const dataUrl = canvas.toDataURL(outputType, quality);
      if (estimateDataUrlBytes(dataUrl) <= MAX_STICKY_IMAGE_BYTES) return dataUrl;

      if (outputType !== 'image/png' && quality > 0.5) {
        quality = Math.max(0.5, quality - 0.12);
      } else {
        width = Math.max(1, Math.floor(width * 0.8));
        height = Math.max(1, Math.floor(height * 0.8));
      }
    }
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  throw new StickyImageTooLargeError('Image exceeds the sticky note size limit');
}

function insertStickyImage(view: EditorView, dataUrl: string): boolean {
  const imageType = view.state.schema.nodes.image;
  if (!imageType) return false;
  const imageNode = imageType.create({ src: dataUrl });
  view.focus();
  view.dispatch(view.state.tr.replaceSelectionWith(imageNode).scrollIntoView());
  return true;
}

type StickyContextAction = 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'selectAll';

/** Carga el documento inicial sin crear una falsa entrada en Undo/Redo. */
function loadStickyEditorContent(editor: Editor, raw: string) {
  editor.chain().setMeta('addToHistory', false).setContent(raw || '', false).run();
  const fresh = EditorState.create({
    doc: editor.state.doc,
    selection: getInitialSelection(editor.state.doc),
    plugins: editor.state.plugins,
  });
  editor.view.updateState(fresh);
}

const STICKY_FOOTER_TIP_DELAY = 500;

type StickyToolbarId =
  | 'undo' | 'redo'
  | 'bold' | 'italic' | 'underline' | 'strike' | 'highlight'
  | 'fontFamily' | 'fontSize'
  | 'bulletList' | 'orderedList'
  | 'alignLeft' | 'alignCenter' | 'alignRight' | 'alignJustify'
  | 'codeBlock';

const STICKY_TOOLBAR_GROUPS: readonly (readonly StickyToolbarId[])[] = [
  ['undo', 'redo'],
  ['bold', 'italic', 'underline', 'strike', 'highlight'],
  ['fontFamily', 'fontSize'],
  ['bulletList', 'orderedList'],
  ['alignLeft', 'alignCenter', 'alignRight', 'alignJustify'],
  ['codeBlock'],
];
const STICKY_TOOLBAR_IDS: readonly StickyToolbarId[] = STICKY_TOOLBAR_GROUPS.flat();

function StickyFooterBtn({
  label,
  onClick,
  active = false,
  disabled = false,
  accent,
  accentGlow,
  danger = false,
  hideTooltip = false,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  accent?: string;
  accentGlow?: string;
  danger?: boolean;
  hideTooltip?: boolean;
  children: React.ReactNode;
}) {
  const idle = danger ? 'rgba(244, 63, 94, 0.65)' : 'rgba(255, 255, 255, 0.5)';
  const button = (
      <button
        className="sticky-note-button"
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        aria-pressed={active || undefined}
        style={{
          background: active && accentGlow ? accentGlow : 'transparent',
          color: active && accent ? accent : idle,
          border: 'none',
          borderRadius: 4,
          padding: 4,
          cursor: disabled ? 'default' : 'pointer',
        }}
      >
        {children}
      </button>
  );
  return hideTooltip ? button : (
    <Tooltip label={label} placement="top" delay={STICKY_FOOTER_TIP_DELAY}>
      {button}
    </Tooltip>
  );
}

export default function StickyNoteApp({ noteId }: Props) {
  const [note, setNote] = useState<Note | null>(null);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [language, setLanguage] = useState<Language>(DEFAULT_LANGUAGE);
  const [editorFontId, setEditorFontId] = useState<EditorFontId>(DEFAULT_EDITOR_FONT);
  const [color, setColor] = useState<StickyColorId>(DEFAULT_STICKY_COLOR);
  const [opacity, setOpacity] = useState<number>(DEFAULT_STICKY_OPACITY);
  const [zoom, setZoom] = useState<number>(1);
  const [isAlwaysOnTop, setIsAlwaysOnTop] = useState(true);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showOpacityPicker, setShowOpacityPicker] = useState(false);
  const [hoveredColor, setHoveredColor] = useState<StickyColorId | null>(null);
  const [hoveredOpacity, setHoveredOpacity] = useState<number | null>(null);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'pending' | 'saving' | 'error'>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [isSessionLocked, setIsSessionLocked] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showStickyMore, setShowStickyMore] = useState(false);
  const [stickyOverflowCount, setStickyOverflowCount] = useState(0);
  useDialogFocusTrap({ enabled: showDeleteConfirm && !isSessionLocked, initialFocus: true });
  useDialogFocusTrap({ enabled: isSessionLocked, initialFocus: true });
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setWindowTitle(title || note?.title || null, saveStatus !== 'saved');
  }, [title, note?.title, saveStatus]);

  // Menú contextual del título: mismo que el de las notas (sugerencias de
  // ortografía + edición). El main reenvía `context-menu-data` también a las
  // flotantes; aquí solo se atiende si el clic nació en el input.
  const [titleMenu, setTitleMenu] = useState<{
    x: number; y: number;
    suggestions: string[];
    misspelledWord?: string;
    hasSelection: boolean;
    hasContent: boolean;
    canPaste: boolean;
  } | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const titleMenuRequestRef = useRef<{ x: number; y: number; at: number } | null>(null);
  const titleMenuRef = useRef<HTMLDivElement | null>(null);
  useExclusiveMenu(contextMenu !== null, () => setContextMenu(null));
  useExclusiveMenu(titleMenu !== null, () => {
    titleMenuRequestRef.current = null;
    setTitleMenu(null);
  });
  useExclusiveMenu(showStickyMore, () => setShowStickyMore(false));
  const [pasteNotice, setPasteNotice] = useState<'too-large' | 'failed' | null>(null);
  const [isAttention, setIsAttention] = useState(false);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRequestRef = useRef(0);
  const saveRevisionRef = useRef(0);
  const attentionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pasteNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const zoomPersistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editorScrollRef = useRef<HTMLDivElement | null>(null);
  const stickyToolbarRef = useRef<HTMLDivElement | null>(null);
  const stickyMoreAnchorRef = useRef<HTMLButtonElement | null>(null);
  const stickyUnitWidthsRef = useRef<Map<StickyToolbarId, number>>(new Map());
  const stickyMoreMenuStyle = useWordMenuPosition(showStickyMore, stickyMoreAnchorRef, {
    dropUp: true,
    minWidth: 200,
    maxHeight: 280,
  });
  const stickyEditorRef = useRef<Editor | null>(null);
  const zoomRef = useRef(1);
  const editorContentRef = useRef<string>('');
  const noteRef = useRef<Note | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  // Spellcheck progresivo: idéntico al editor principal. Con spellcheck="true"
  // desde la creación, el caret tarda en aparecer mientras Chromium inicializa
  // el corrector y escanea el documento.
  const spellcheckOnRef = useRef(false);
  const spellcheckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  noteRef.current = note;

  const t = TRANSLATIONS[language];
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  // The main process broadcasts settings changes to every sticky window, but
  // this window used to ignore them, so an open floating note kept the language
  // it had at mount time. Follow the same event the other windows already use.
  useEffect(() => {
    const off = window.cyberNotesAPI.onSettingChanged?.(({ key, value }) => {
      if (key === 'language' && isLanguage(value)) setLanguage(value);
    });
    return () => off?.();
  }, []);
  const colorMeta = STICKY_COLORS[hoveredColor || color] || STICKY_COLORS[DEFAULT_STICKY_COLOR];
  const saveStatusLabel = saveStatus === 'error'
    ? t.editor.saveError
    : saveStatus === 'saving'
      ? t.editor.saving
      : saveStatus === 'pending'
        ? t.editor.pendingSave
        : t.editor.saved;
  const saveDate = lastSavedAt ? new Date(lastSavedAt) : null;
  const hasValidSaveDate = !!saveDate && Number.isFinite(saveDate.getTime());
  const saveTime = hasValidSaveDate
    ? saveDate!.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
    : '';
  const fullSaveTimestamp = hasValidSaveDate
    ? saveDate!.toLocaleString(intlLocale(language), { dateStyle: 'medium', timeStyle: 'short' })
    : '';
  const saveStatusTooltip = hasValidSaveDate
    ? `${saveStatusLabel} · ${t.editor.lastSavedAt}: ${fullSaveTimestamp}`
    : `${saveStatusLabel} · ${t.editor.notSavedYet}`;
  // Electron applies opacity to the entire window, including context menus.
  // Temporarily show the window at full opacity while either menu is open.
  const previewOpacity = contextMenu || titleMenu || showStickyMore ? 1 : hoveredOpacity ?? opacity;

  /** Mismo rango que la escala del editor principal (0.8–1.5). */
  const clampZoom = (value: number): number => {
    if (!Number.isFinite(value)) return 1;
    return Math.min(1.5, Math.max(0.8, Math.round(value * 100) / 100));
  };

  const applyZoom = useCallback((next: number) => {
    const clamped = clampZoom(next);
    zoomRef.current = clamped;
    setZoom(clamped);
    if (zoomPersistTimerRef.current) clearTimeout(zoomPersistTimerRef.current);
    zoomPersistTimerRef.current = setTimeout(() => {
      zoomPersistTimerRef.current = null;
      void window.cyberNotesAPI.saveStickyConfig(noteId, { zoom: clamped });
    }, 400);
  }, [noteId]);

  // Ctrl+rueda sobre el contenido: zoom (rueda abajo = aumentar, convención de la suite).
  // Incluye `loading`: en el primer render el contenedor aun no existe (retorno temprano).
  useEffect(() => {
    if (loading) return;
    const el = editorScrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      applyZoom(zoomRef.current + (e.deltaY > 0 ? 0.05 : -0.05));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [applyZoom, loading]);

  /**
   * Activa spellcheck tras el primer pintado del contenido cargado. Se llama
   * después de cada carga de contenido (loadData y note:updated).
   */
  const deferSpellcheck = useCallback((delayMs = 400) => {
    if (spellcheckTimerRef.current) clearTimeout(spellcheckTimerRef.current);
    spellcheckTimerRef.current = setTimeout(() => {
      spellcheckTimerRef.current = null;
      const ed = stickyEditorRef.current;
      if (!ed || ed.isDestroyed || spellcheckOnRef.current) return;
      spellcheckOnRef.current = true;
      // Reaplica editorProps para que PM recalcule el atributo ya.
      try { ed.view.setProps(ed.options.editorProps); } catch { /* vista no lista */ }
    }, delayMs);
  }, []);

  const showPasteNotice = useCallback((notice: 'too-large' | 'failed') => {
    setPasteNotice(notice);
    if (pasteNoticeTimerRef.current) clearTimeout(pasteNoticeTimerRef.current);
    pasteNoticeTimerRef.current = setTimeout(() => {
      setPasteNotice(null);
      pasteNoticeTimerRef.current = null;
    }, 3200);
  }, []);

  // TipTap editor
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        codeBlock: false,
        blockquote: false,
      }),
      CopyableCodeBlock,
      CopyableBlockquote,
      TiptapImage.configure({ allowBase64: true, inline: true }),
      ImageCaret,
      Underline,
      Highlight.configure({ multicolor: false }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      // Tablas solo para leer/escribir sin borrarlas (el mini no edita tablas).
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      // Necesario para leer y escribir tamaños y fuentes por selección (misma
      // marca que el editor principal; sin esto, el sticky los borraría al guardar).
      CustomTextStyle,
      // Videos: solo lectura/escritura segura (el mini no inserta).
      VideoEmbed,
      Link.configure({ openOnClick: false }),
      Placeholder.configure({
        placeholder: t.editor.placeholderBody,
      }),
    ],
    editorProps: {
      // Función de estado: PM la reevalúa en cada update/setProps, así el
      // flag del ref se refleja sin recrear el editor.
      attributes: () => ({
        spellcheck: spellcheckOnRef.current ? 'true' : 'false',
      }),
      // Mismo set simple que el editor principal (h1/h2/cita/código quedan en
      // sus atajos dobles por defecto). Alt+F/T enfoca los combos del footer.
      handleKeyDown: (_view, event) => {
        if (event.key === 'Escape') {
          const selection = _view.state.selection;
          if (selection instanceof NodeSelection && selection.node.type.name === 'image') {
            event.preventDefault();
            _view.dispatch(_view.state.tr.setSelection(TextSelection.create(_view.state.doc, selection.from)));
            return true;
          }
        }
        if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey) {
          const k = event.key.toLowerCase();
          const ed = stickyEditorRef.current;
          if (ed) {
            switch (k) {
              case 'd': event.preventDefault(); ed.chain().focus().toggleStrike().run(); return true;
              case 'h': event.preventDefault(); ed.chain().focus().toggleHighlight().run(); return true;
              case '7': event.preventDefault(); ed.chain().focus().toggleOrderedList().run(); return true;
              case '8': event.preventDefault(); ed.chain().focus().toggleBulletList().run(); return true;
              case 'l': event.preventDefault(); ed.chain().focus().setTextAlign('left').run(); return true;
              case 'e': event.preventDefault(); ed.chain().focus().setTextAlign('center').run(); return true;
              case 'r': event.preventDefault(); ed.chain().focus().setTextAlign('right').run(); return true;
              case 'j': event.preventDefault(); ed.chain().focus().setTextAlign('justify').run(); return true;
            }
          }
        }
        if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
          const k = event.key.toLowerCase();
          const ed = stickyEditorRef.current;
          if (k === 'f' || k === 't') {
            event.preventDefault();
            const target = document.querySelector(
              k === 'f' ? '[data-word-combo="family"]' : '[data-word-combo="size"] input',
            ) as HTMLElement | null;
            if (k === 'f') target?.click();
            else (target as HTMLInputElement | null)?.focus();
            return true;
          }
          if (k === 'c' && ed) {
            event.preventDefault();
            ed.chain().focus().toggleCodeBlock().run();
            return true;
          }
        }
        return false;
      },
      handlePaste: (view, event) => {
        const imageItem = Array.from(event.clipboardData?.items || [])
          .find(item => item.kind === 'file' && item.type.startsWith('image/'));
        const imageFile = imageItem?.getAsFile();
        if (!imageFile) return false;

        event.preventDefault();
        void optimizeStickyImage(imageFile)
          .then(dataUrl => {
            if (!view.isDestroyed) insertStickyImage(view, dataUrl);
          })
          .catch(error => {
            if (error instanceof StickyImageTooLargeError) showPasteNotice('too-large');
            else showPasteNotice('failed');
          });
        return true;
      },
    },
    content: '',
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      editorContentRef.current = html;
      scheduleSave();
    },
  });

  // Los controles que no caben en el ancho disponible se mueven al menú Más,
  // igual que la barra del editor principal.
  useLayoutEffect(() => {
    if (loading || !editor) return;
    const toolbar = stickyToolbarRef.current;
    if (!toolbar) return;
    const widths = stickyUnitWidthsRef.current;
    const update = () => {
      const style = getComputedStyle(toolbar);
      const available = toolbar.clientWidth - parseFloat(style.paddingLeft || '0') - parseFloat(style.paddingRight || '0');
      const gap = parseFloat(style.columnGap || '0') || 0;
      if (available <= 0) return;
      toolbar.querySelectorAll<HTMLElement>(':scope > [data-sticky-toolbar-unit][data-sticky-toolbar-id]').forEach((unit) => {
        const id = unit.dataset.stickyToolbarId as StickyToolbarId;
        if (id) widths.set(id, unit.getBoundingClientRect().width);
      });
      const allWidths = STICKY_TOOLBAR_IDS.map(id => widths.get(id) ?? 0);
      const moreWidth = stickyMoreAnchorRef.current?.getBoundingClientRect().width || 24;
      const layout = layoutSingleRowToolbar(allWidths, available, gap, moreWidth);
      const nextOverflow = STICKY_TOOLBAR_IDS.length - layout.visibleCount;
      setStickyOverflowCount(prev => (prev === nextOverflow ? prev : nextOverflow));
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; update(); });
    });
    observer.observe(toolbar);
    toolbar.querySelectorAll(':scope > [data-sticky-toolbar-unit]').forEach(unit => observer.observe(unit));
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [editor, loading, language, zoom, stickyOverflowCount]);

  useEffect(() => {
    if (!showStickyMore) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && stickyMoreAnchorRef.current?.contains(target)) return;
      if (target?.closest?.('[data-sticky-more-menu]')) return;
      if (target?.closest?.('[data-word-menu]') && !target.closest?.('[data-word-menu-overlay]')) return;
      setShowStickyMore(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowStickyMore(false);
    };
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [showStickyMore]);

  // Ref sincronizado para los atajos de teclado (el handler se define antes).
  stickyEditorRef.current = editor;

  // Los combos Word del footer leen el estado directo del editor en cada
  // render (igual que los botones bold/italic), sin estado local aquí.

  // Load note and initial settings
  useEffect(() => {
    let mounted = true;

    async function loadData() {
      try {
        const s = await window.cyberNotesAPI.getSettings([
          'theme',
          'colorIntensity',
          'accent',
          'language',
          'editor_font',
        ]);
        if (mounted) {
          if (isLanguage(s.language)) setLanguage(s.language);
          applyThemeVars((s.theme as ThemeId) || 'cyber-dark', s.colorIntensity ? parseInt(s.colorIntensity) : 50, s.accent);
          applyEditorFont(s.editor_font || DEFAULT_EDITOR_FONT);
          if (typeof s.editor_font === 'string' && s.editor_font) {
            setEditorFontId(s.editor_font as EditorFontId);
          }
        }

        const initiallyLocked = await window.cyberNotesAPI.isSessionLocked();
        if (mounted) setIsSessionLocked(initiallyLocked);

        const stickyConfig = await window.cyberNotesAPI.getStickyConfig(noteId);
        if (mounted && stickyConfig) {
          if (stickyConfig.color && stickyConfig.color in STICKY_COLORS) {
            setColor(stickyConfig.color as StickyColorId);
          }
          if (typeof stickyConfig.opacity === 'number') {
            setOpacity(normalizeStickyOpacity(stickyConfig.opacity));
          }
          if (typeof stickyConfig.pinned_top === 'boolean') {
            setIsAlwaysOnTop(stickyConfig.pinned_top);
          }
          if (typeof stickyConfig.zoom === 'number' && Number.isFinite(stickyConfig.zoom)) {
            const initial = clampZoom(stickyConfig.zoom);
            zoomRef.current = initial;
            setZoom(initial);
          }
        }

        const fetched = await window.cyberNotesAPI.getNoteById(noteId);
        if (mounted) {
          if (fetched) {
            setNote(fetched);
            setTitle(fetched.title);
            setLastSavedAt(fetched.updated_at || null);
            setSaveStatus('saved');
            editorContentRef.current = fetched.content;
            if (editor) {
              spellcheckOnRef.current = false;
              loadStickyEditorContent(editor, fetched.content || '');
              deferSpellcheck();
            }
          }
          setLoading(false);
        }
      } catch (err) {
        console.error('Error loading sticky note:', err);
        if (mounted) setLoading(false);
      }
    }

    loadData();

    return () => {
      mounted = false;
    };
  }, [noteId, editor, deferSpellcheck]);

  useEffect(() => {
    if (loading) return;
    window.cyberNotesAPI.setStickyWindowChrome(noteId, hoveredColor || color, previewOpacity);
  }, [loading, noteId, hoveredColor, color, previewOpacity]);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
      document.body.classList.remove('sticky-is-dragging');
      if (pasteNoticeTimerRef.current) clearTimeout(pasteNoticeTimerRef.current);
      if (attentionTimerRef.current) clearTimeout(attentionTimerRef.current);
      if (zoomPersistTimerRef.current) clearTimeout(zoomPersistTimerRef.current);
      if (spellcheckTimerRef.current) clearTimeout(spellcheckTimerRef.current);
    };
  }, []);

  // Sync real-time updates from other windows
  useEffect(() => {
    const unregisterNoteUpdated = window.cyberNotesAPI.onNoteUpdated((updated) => {
      if (updated.id === noteId) {
        setTitle((prev) => (prev !== updated.title ? updated.title : prev));
        if (editor && editor.getHTML() !== updated.content) {
          spellcheckOnRef.current = false;
          loadStickyEditorContent(editor, updated.content || '');
          editorContentRef.current = updated.content;
          deferSpellcheck();
        }
        setLastSavedAt(updated.updated_at || null);
        setNote(updated);
      }
    });

    const unregisterNoteDeleted = window.cyberNotesAPI.onNoteDeleted((deletedId) => {
      if (deletedId === noteId) {
        window.cyberNotesAPI.closeStickyNote(noteId);
      }
    });

    const unregisterLock = window.cyberNotesAPI.onForceLock(() => {
      setIsSessionLocked(true);
    });

    const unregisterShieldDisable = window.cyberNotesAPI.onShieldDisable?.(() => {
      setIsSessionLocked(false);
    });

    const unregisterAttention = window.cyberNotesAPI.onStickyAttention?.(() => {
      setIsAttention(true);
      if (attentionTimerRef.current) clearTimeout(attentionTimerRef.current);
      attentionTimerRef.current = setTimeout(() => {
        setIsAttention(false);
        attentionTimerRef.current = null;
      }, 1150);
    });

    return () => {
      unregisterNoteUpdated();
      unregisterNoteDeleted();
      unregisterLock();
      if (unregisterShieldDisable) unregisterShieldDisable();
      if (unregisterAttention) unregisterAttention();
    };
  }, [noteId, editor, deferSpellcheck]);

  const saveNoteImmediately = useCallback(
    async (newTitle?: string, newContent?: string) => {
      const current = noteRef.current;
      if (!current) return;

      const finalTitle = (newTitle !== undefined ? newTitle : title) || t.noteList.unnamedNote;
      const finalContent = newContent !== undefined ? newContent : editorContentRef.current;
      const preview = extractPreview(finalContent);
      const thumb = extractThumb(finalContent);
      const now = new Date().toISOString();

      const updatedNote: Note = {
        ...current,
        title: finalTitle,
        content: finalContent,
        preview,
        thumb,
        updated_at: now,
      };

      const requestId = ++saveRequestRef.current;
      const revision = saveRevisionRef.current;
      setSaveStatus('saving');
      try {
        await window.cyberNotesAPI.saveNote(updatedNote);
        if (requestId === saveRequestRef.current) {
          setNote(updatedNote);
          setLastSavedAt(updatedNote.updated_at);
          setSaveStatus(revision === saveRevisionRef.current ? 'saved' : 'pending');
        }
      } catch (err) {
        console.error('Failed to save sticky note:', err);
        if (requestId === saveRequestRef.current) {
          setSaveStatus(revision === saveRevisionRef.current ? 'error' : 'pending');
        }
      }
    },
    [title, t.noteList.unnamedNote]
  );

  const scheduleSave = useCallback(() => {
    saveRevisionRef.current += 1;
    setSaveStatus('pending');
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      saveNoteImmediately();
    }, 500);
  }, [saveNoteImmediately]);

  const handleTitleChange = (val: string) => {
    val = clampNoteTitle(val);
    setTitle(val);
    scheduleSave();
  };

  const handleTogglePin = async () => {
    const nextVal = await window.cyberNotesAPI.toggleStickyAlwaysOnTop(noteId);
    setIsAlwaysOnTop(nextVal);
    await window.cyberNotesAPI.saveStickyConfig(noteId, { pinned_top: nextVal });
  };

  const handleSelectColor = async (colorId: StickyColorId) => {
    setColor(colorId);
    setHoveredColor(null);
    setHoveredOpacity(null);
    setShowColorPicker(false);
    await window.cyberNotesAPI.saveStickyConfig(noteId, { color: colorId });
  };

  const handleSelectOpacity = async (val: number) => {
    setOpacity(val);
    setHoveredOpacity(null);
    setShowOpacityPicker(false);
    await window.cyberNotesAPI.saveStickyConfig(noteId, { opacity: val });
  };

  const handleCreateStickyNote = async () => {
    const newId = await window.cyberNotesAPI.createAndOpenStickyNote();
    if (!newId) return;
    try {
      const notesCreated = await window.cyberNotesAPI.getSetting('notes_created_total');
      await window.cyberNotesAPI.setSetting('notes_created_total', String(((notesCreated ? parseInt(notesCreated, 10) : 0) || 0) + 1));
      const stickiesCreated = await window.cyberNotesAPI.getSetting('stickies_created_total');
      await window.cyberNotesAPI.setSetting('stickies_created_total', String(((stickiesCreated ? parseInt(stickiesCreated, 10) : 0) || 0) + 1));
    } catch {
      /* nunca romper la creación por estadísticas */
    }
  };

  const handleStickyContextAction = async (action: StickyContextAction) => {
    if (!editor) return;

    try {
      switch (action) {
        case 'undo':
          editor.chain().focus().undo().run();
          break;
        case 'redo':
          editor.chain().focus().redo().run();
          break;
        case 'copy': {
          const { from, to } = editor.state.selection;
          if (from === to) break;
          const selectedText = editor.state.doc.textBetween(from, to, '\n');
          try {
            await navigator.clipboard.writeText(selectedText);
          } catch {
            editor.chain().focus().run();
            document.execCommand('copy');
          }
          break;
        }
        case 'cut': {
          const { from, to } = editor.state.selection;
          if (from === to) break;
          const selectedText = editor.state.doc.textBetween(from, to, '\n');
          try {
            await navigator.clipboard.writeText(selectedText);
            editor.chain().focus().deleteSelection().run();
          } catch {
            editor.chain().focus().run();
            document.execCommand('cut');
          }
          break;
        }
        case 'paste': {
          try {
            let imageFound = false;
            if (navigator.clipboard.read) {
              const clipboardItems = await navigator.clipboard.read();
              for (const item of clipboardItems) {
                const imageType = item.types.find(type => type.startsWith('image/'));
                if (!imageType) continue;
                imageFound = true;
                const imageBlob = await item.getType(imageType);
                const dataUrl = await optimizeStickyImage(imageBlob);
                editor.chain().focus().setImage({ src: dataUrl }).run();
                break;
              }
            }
            if (!imageFound) {
              const text = await navigator.clipboard.readText();
              if (text) editor.chain().focus().insertContent(text).run();
            }
          } catch (error) {
            if (error instanceof StickyImageTooLargeError) {
              showPasteNotice('too-large');
            } else {
              editor.chain().focus().run();
              if (!document.execCommand('paste')) showPasteNotice('failed');
            }
          }
          break;
        }
        case 'selectAll':
          editor.chain().focus().selectAll().run();
          break;
      }
    } finally {
      setContextMenu(null);
    }
  };

  const handleOpenInCyberNotes = async () => {
    await window.cyberNotesAPI.focusMainWindowWithNote(noteId);
  };

  const handleClose = async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      await saveNoteImmediately();
    }
    await window.cyberNotesAPI.closeStickyNote(noteId);
  };

  const handleDeleteNote = async () => {
    await window.cyberNotesAPI.deleteNote(noteId);
  };

  useModalKeys({
    enabled: showDeleteConfirm && !isSessionLocked,
    onEsc: () => setShowDeleteConfirm(false),
    onEnter: () => { void handleDeleteNote(); },
  });

  const endStickyWindowDrag = useCallback(() => {
    dragCleanupRef.current?.();
    dragCleanupRef.current = null;
  }, []);

  const beginStickyWindowDrag = useCallback((header: HTMLElement) => {
    endStickyWindowDrag();
    header.classList.add('is-dragging');
    document.body.classList.add('sticky-is-dragging');
    window.cyberNotesAPI.beginStickyDrag(noteId);

    const onMove = () => {
      window.cyberNotesAPI.dragStickyWindow(noteId);
    };
    window.addEventListener('pointermove', onMove);

    dragCleanupRef.current = () => {
      window.removeEventListener('pointermove', onMove);
      header.classList.remove('is-dragging');
      document.body.classList.remove('sticky-is-dragging');
      window.cyberNotesAPI.endStickyDrag(noteId);
    };
  }, [noteId, endStickyWindowDrag]);

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, input, textarea, a, select, [data-no-drag]')) return;

    e.preventDefault();
    const header = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      header.setPointerCapture(pointerId);
    } catch {
      // Capture can fail if the pointer is already gone.
    }
    beginStickyWindowDrag(header);

    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      header.removeEventListener('pointerup', onUp);
      header.removeEventListener('pointercancel', onUp);
      endStickyWindowDrag();
    };
    header.addEventListener('pointerup', onUp);
    header.addEventListener('pointercancel', onUp);
  };

  const handleTitlePointerDown = (e: React.PointerEvent<HTMLInputElement>) => {
    if (e.button !== 0) return;
    const input = e.currentTarget;
    if (document.activeElement === input) return;

    e.preventDefault();
    e.stopPropagation();

    const header = input.closest('.sticky-note-header') as HTMLElement | null;
    const pointerId = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;
    let dragging = false;
    let finished = false;
    const TITLE_HOLD_MS = 200;
    const TITLE_MOVE_PX = 8;

    const begin = () => {
      if (dragging || finished || !header) return;
      dragging = true;
      try {
        header.setPointerCapture(pointerId);
      } catch {
        // Capture can fail if the pointer is already gone.
      }
      beginStickyWindowDrag(header);
    };

    const holdTimer = window.setTimeout(begin, TITLE_HOLD_MS);

    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerId || dragging || finished) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if ((dx * dx) + (dy * dy) >= TITLE_MOVE_PX * TITLE_MOVE_PX) begin();
    };

    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== pointerId || finished) return;
      finished = true;
      window.clearTimeout(holdTimer);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (dragging) {
        endStickyWindowDrag();
        return;
      }
      input.focus();
      const len = input.value.length;
      try {
        input.setSelectionRange(len, len);
      } catch {
        // Some inputs reject selection changes while unmounted.
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleEditorBodyMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!editor) return;
    if (e.button === 2) return;
    const target = e.target as HTMLElement;
    if (target.closest('.ProseMirror')) return;

    // El espacio vacío enfoca el documento sin intentar crear un caret fuera
    // de una posición válida del contenido.
    e.preventDefault();
    editor.chain().focus('end').run();
  };

  const handleEditorContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!editor) return;
    e.preventDefault();
    e.stopPropagation();
    titleMenuRequestRef.current = null;
    setTitleMenu(null);

    const margin = 8;
    const menuWidth = 184;
    const menuHeight = 252;
    setContextMenu({
      x: Math.min(e.clientX, Math.max(margin, window.innerWidth - menuWidth - margin)),
      y: Math.min(e.clientY, Math.max(margin, window.innerHeight - menuHeight - margin)),
    });
  };

  const handleTitleContextMenu = (e: React.MouseEvent<HTMLInputElement>) => {
    // Electron cancela el menú nativo y envía las sugerencias. El menú de la
    // app se abre aquí mismo, sin depender de que llegue ese mensaje.
    e.stopPropagation();
    const input = e.currentTarget;
    titleMenuRequestRef.current = { x: e.clientX, y: e.clientY, at: Date.now() };
    setContextMenu(null);
    setTitleMenu({
      x: e.clientX,
      y: e.clientY,
      suggestions: [],
      misspelledWord: '',
      hasSelection: input.selectionStart !== input.selectionEnd,
      hasContent: input.value.length > 0,
      canPaste: false,
    });
    navigator.clipboard?.readText?.()
      .then(text => setTitleMenu(menu => (menu ? { ...menu, canPaste: text.length > 0 } : menu)))
      .catch(() => setTitleMenu(menu => (menu ? { ...menu, canPaste: true } : menu)));
  };

  const handleEditorMouseDownCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!editor || e.button !== 2) return;
    const { from, to } = editor.state.selection;
    if (from !== to) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  // Close menus on outside click
  useEffect(() => {
    const handleClick = () => {
      titleMenuRequestRef.current = null;
      setShowColorPicker(false);
      setShowOpacityPicker(false);
      setHoveredColor(null);
      setHoveredOpacity(null);
      setContextMenu(null);
      setTitleMenu(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        titleMenuRequestRef.current = null;
        setContextMenu(null);
        setTitleMenu(null);
      }
    };
    window.addEventListener('click', handleClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('click', handleClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Completar el menú abierto por el input con sugerencias de Electron.
  useEffect(() => {
    return window.cyberNotesAPI.onContextMenuData((data: any) => {
      const request = titleMenuRequestRef.current;
      if (!request || Date.now() - request.at > 1000) return;
      if (Math.abs(data.x - request.x) > 4 || Math.abs(data.y - request.y) > 4) return;
      setTitleMenu(menu => menu ? {
        ...menu,
        suggestions: data.suggestions || [],
        misspelledWord: data.misspelledWord || '',
      } : menu);
    });
  }, []);

  // Reposiciona el menú del título tras medirlo (las sugerencias varían el alto).
  useLayoutEffect(() => {
    if (!titleMenu) return;
    const el = titleMenuRef.current;
    if (!el) return;
    const margin = 8;
    const rect = el.getBoundingClientRect();
    let nextX = titleMenu.x;
    let nextY = titleMenu.y;
    if (nextX + rect.width + margin > window.innerWidth) {
      nextX = Math.max(margin, window.innerWidth - rect.width - margin);
    }
    if (nextY + rect.height + margin > window.innerHeight) {
      nextY = Math.max(margin, window.innerHeight - rect.height - margin);
    }
    if (nextX !== titleMenu.x || nextY !== titleMenu.y) {
      setTitleMenu(m => (m ? { ...m, x: nextX, y: nextY } : m));
    }
  }, [titleMenu]);

  const hasEditorSelection = editor ? !editor.state.selection.empty : false;
  const hasEditorContent = editor ? editor.state.doc.content.size > 0 : false;

  if (loading) {
    return (
      <div
        className={`sticky-note-window${isAttention ? ' is-attention' : ''}`}
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: colorMeta.bgDark,
          color: colorMeta.accent,
          borderRadius: 0,
          border: 'none',
          '--sticky-border': colorMeta.border,
          '--sticky-attention': colorMeta.accent,
          '--sticky-attention-glow': colorMeta.accentGlow,
          overflow: 'hidden',
          isolation: 'isolate',
          position: 'relative',
        } as any}
      >
        <span style={{ fontSize: 13, letterSpacing: '0.05em' }}>{t.general.loading}</span>
      </div>
    );
  }

  const stickyToolbarLabel = (id: StickyToolbarId): string => {
    const toolbar = t.editor.toolbar as Record<string, string>;
    switch (id) {
      case 'bulletList': return toolbar.bullet ?? id;
      case 'orderedList': return toolbar.ordered ?? id;
      case 'codeBlock': return toolbar.code ?? id;
      case 'alignLeft': return t.sticky.alignLeft;
      case 'alignCenter': return t.sticky.center;
      case 'alignRight': return t.sticky.alignRight;
      case 'alignJustify': return t.sticky.justify;
      default: return toolbar[id] ?? id;
    }
  };

  const renderStickyToolbarControl = (id: StickyToolbarId, inMore = false): React.ReactNode => {
    if (!editor) return null;
    const accent = colorMeta.accent;
    const accentGlow = colorMeta.accentGlow;
    switch (id) {
      case 'undo':
        return (
          <StickyFooterBtn label={t.editor.undo} hideTooltip={inMore} onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()}>
            <Undo2 size={12} />
          </StickyFooterBtn>
        );
      case 'redo':
        return (
          <StickyFooterBtn label={t.editor.redo} hideTooltip={inMore} onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()}>
            <Redo2 size={12} />
          </StickyFooterBtn>
        );
      case 'bold':
        return (
          <StickyFooterBtn label={t.editor.bold} hideTooltip={inMore} onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive('bold')} accent={accent} accentGlow={accentGlow}>
            <Bold size={12} />
          </StickyFooterBtn>
        );
      case 'italic':
        return (
          <StickyFooterBtn label={t.editor.italic} hideTooltip={inMore} onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive('italic')} accent={accent} accentGlow={accentGlow}>
            <Italic size={12} />
          </StickyFooterBtn>
        );
      case 'underline':
        return (
          <StickyFooterBtn label={t.editor.underline} hideTooltip={inMore} onClick={() => editor.chain().focus().toggleUnderline().run()} active={editor.isActive('underline')} accent={accent} accentGlow={accentGlow}>
            <UnderlineIcon size={12} />
          </StickyFooterBtn>
        );
      case 'strike':
        return (
          <StickyFooterBtn label={t.editor.strike} hideTooltip={inMore} onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive('strike')} accent={accent} accentGlow={accentGlow}>
            <Strikethrough size={12} />
          </StickyFooterBtn>
        );
      case 'highlight':
        return (
          <StickyFooterBtn label={t.editor.highlight} hideTooltip={inMore} onClick={() => editor.chain().focus().toggleHighlight().run()} active={editor.isActive('highlight')} accent={accent} accentGlow={accentGlow}>
            <Highlighter size={12} />
          </StickyFooterBtn>
        );
      case 'fontFamily':
        return <WordFontFamilySelect editor={editor} language={language} compact tooltipSide="top" dropUp hideTooltip={inMore} baseFontId={editorFontId} />;
      case 'fontSize':
        return <WordFontSizeSelect editor={editor} language={language} compact tooltipSide="top" dropUp hideTooltip={inMore} defaultSize={Math.round(13.5 * zoom)} />;
      case 'bulletList':
        return (
          <StickyFooterBtn label={t.editor.bulletList} hideTooltip={inMore} onClick={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive('bulletList')} accent={accent} accentGlow={accentGlow}>
            <List size={12} />
          </StickyFooterBtn>
        );
      case 'orderedList':
        return (
          <StickyFooterBtn label={t.editor.orderedList} hideTooltip={inMore} onClick={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive('orderedList')} accent={accent} accentGlow={accentGlow}>
            <ListOrdered size={12} />
          </StickyFooterBtn>
        );
      case 'alignLeft':
        return (
          <StickyFooterBtn label={t.sticky.alignLeft} hideTooltip={inMore} onClick={() => editor.chain().focus().setTextAlign('left').run()} active={editor.isActive({ textAlign: 'left' })} accent={accent} accentGlow={accentGlow}>
            <AlignLeft size={12} />
          </StickyFooterBtn>
        );
      case 'alignCenter':
        return (
          <StickyFooterBtn label={t.sticky.center} hideTooltip={inMore} onClick={() => editor.chain().focus().setTextAlign('center').run()} active={editor.isActive({ textAlign: 'center' })} accent={accent} accentGlow={accentGlow}>
            <AlignCenter size={12} />
          </StickyFooterBtn>
        );
      case 'alignRight':
        return (
          <StickyFooterBtn label={t.sticky.alignRight} hideTooltip={inMore} onClick={() => editor.chain().focus().setTextAlign('right').run()} active={editor.isActive({ textAlign: 'right' })} accent={accent} accentGlow={accentGlow}>
            <AlignRight size={12} />
          </StickyFooterBtn>
        );
      case 'alignJustify':
        return (
          <StickyFooterBtn label={t.sticky.justify} hideTooltip={inMore} onClick={() => editor.chain().focus().setTextAlign('justify').run()} active={editor.isActive({ textAlign: 'justify' })} accent={accent} accentGlow={accentGlow}>
            <AlignJustify size={12} />
          </StickyFooterBtn>
        );
      case 'codeBlock':
        return (
          <StickyFooterBtn label={t.editor.codeBlock} hideTooltip={inMore} onClick={() => editor.chain().focus().toggleCodeBlock().run()} active={editor.isActive('codeBlock')} accent={accent} accentGlow={accentGlow}>
            <Code size={12} />
          </StickyFooterBtn>
        );
      default:
        return null;
    }
  };

  const keptStickyCount = Math.max(0, STICKY_TOOLBAR_IDS.length - Math.min(stickyOverflowCount, STICKY_TOOLBAR_IDS.length));
  const visibleStickyIds = STICKY_TOOLBAR_IDS.slice(0, keptStickyCount);
  const hiddenStickyIds = STICKY_TOOLBAR_IDS.slice(keptStickyCount);

  return (
    <div
      className={`sticky-note-window${isAttention ? ' is-attention' : ''}`}
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: colorMeta.bgDark,
        color: '#f8fafc',
        borderRadius: 0,
        border: 'none',
        '--sticky-border': colorMeta.border,
        '--sticky-attention': colorMeta.accent,
        '--sticky-attention-glow': colorMeta.accentGlow,
        overflow: 'hidden',
        isolation: 'isolate',
        position: 'relative',
        transition: 'background 0.2s ease, border-color 0.25s ease',
        userSelect: 'none',
      } as any}
    >
      {/* ── Barra de Título / Arrastre (Sticky Header) ── */}
      <div
        className="sticky-note-header"
        onPointerDown={handleHeaderPointerDown}
        style={{
          height: 38,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 8px',
          background: colorMeta.headerBg,
          borderBottom: `1px solid ${colorMeta.border}`,
          transition: 'background 0.2s ease, border-color 0.25s ease',
          gap: 6,
        }}
      >
        {/* Grip y título */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
          <span
            aria-hidden="true"
            className="sticky-drag-grip"
            style={{
              width: 14,
              height: 24,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              color: 'rgba(255, 255, 255, 0.32)',
              transition: 'color 0.15s ease, opacity 0.15s ease',
            }}
          >
            <GripVertical size={12} strokeWidth={2} />
          </span>
          <input
            type="text"
            ref={titleInputRef}
            value={title}
            maxLength={NOTE_TITLE_MAX_LENGTH}
            onChange={(e) => handleTitleChange(e.target.value)}
            onPointerDown={handleTitlePointerDown}
            onContextMenu={handleTitleContextMenu}
            placeholder={t.editor.placeholderTitle}
            style={{
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: '#f8fafc',
              fontSize: 13,
              fontWeight: 600,
              flex: 1,
              minWidth: 0,
              letterSpacing: '-0.01em',
            }}
          />
        </div>

        {/* Acciones de la barra superior */}
        <div
          data-no-drag
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            flexShrink: 0,
          }}
        >
          {/* New sticky note */}
          <Tooltip label={t.editor.stickyNew} placement="bottom">
            <button
              className="sticky-note-button"
              type="button"
              onClick={handleCreateStickyNote}
              aria-label={t.editor.stickyNew}
              style={{
                background: 'transparent',
                color: 'rgba(255, 255, 255, 0.6)',
                border: 'none',
                borderRadius: 4,
                padding: '4px 6px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Plus size={14} />
            </button>
          </Tooltip>

          {/* Always on top toggle */}
          <Tooltip
            label={
              isAlwaysOnTop
                ? t.editor.stickyAlwaysOnTop
                : t.editor.stickyNotAlwaysOnTop
            }
            placement="bottom"
          >
            <button
              className="sticky-note-button"
              onClick={handleTogglePin}
              style={{
                background: isAlwaysOnTop ? colorMeta.accentGlow : 'transparent',
                color: isAlwaysOnTop ? colorMeta.accent : 'rgba(255, 255, 255, 0.55)',
                border: 'none',
                borderRadius: 4,
                padding: '4px 6px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.15s ease',
              }}
            >
              <Pin size={13} style={{ transform: isAlwaysOnTop ? 'rotate(45deg)' : 'none' }} />
            </button>
          </Tooltip>

          {/* Color palette button */}
          <div style={{ position: 'relative' }}>
            <Tooltip label={t.editor.stickyColor} placement="bottom">
              <button
                className="sticky-note-button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowColorPicker(!showColorPicker);
                  setShowOpacityPicker(false);
                  setHoveredOpacity(null);
                }}
                style={{
                  background: showColorPicker ? 'rgba(255,255,255,0.1)' : 'transparent',
                  color: 'rgba(255, 255, 255, 0.6)',
                  border: 'none',
                  borderRadius: 4,
                  padding: '4px 6px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Palette size={13} />
              </button>
            </Tooltip>

            {showColorPicker && (
              <div
                data-no-drag
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'absolute',
                  top: '100%',
                  right: 0,
                  marginTop: 6,
                  zIndex: 100,
                  background: 'var(--bg-modal)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  padding: 6,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(5, 20px)',
                  gap: 6,
                  boxShadow: 'var(--shadow-elevated, 0 8px 24px rgba(0,0,0,0.6))',
                  transition: 'background 0.2s ease, border-color 0.2s ease',
                }}
                onMouseLeave={() => setHoveredColor(null)}
              >
                {(Object.keys(STICKY_COLORS) as StickyColorId[]).map((cid) => {
                  const meta = STICKY_COLORS[cid];
                  const isSelected = color === cid;
                  const isHovered = hoveredColor === cid;
                  return (
                    <button
                      className="sticky-note-button"
                      key={cid}
                      type="button"
                      onClick={() => handleSelectColor(cid)}
                      onMouseEnter={() => setHoveredColor(cid)}
                      aria-label={t.editor.stickyColors[meta.nameKey]}
                      aria-pressed={isSelected}
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: '50%',
                        background: meta.accent,
                        border: isSelected ? '2px solid var(--text-primary)' : '1px solid var(--border)',
                        boxShadow: isSelected || isHovered ? `0 0 10px ${meta.accent}` : 'none',
                        cursor: 'pointer',
                        padding: 0,
                        transition: 'transform 0.16s cubic-bezier(0.34, 1.56, 0.64, 1), filter 0.16s ease, box-shadow 0.16s ease',
                        transform: isSelected
                          ? isHovered ? 'scale(1.2)' : 'scale(1.15)'
                          : isHovered ? 'scale(1.08)' : 'scale(1)',
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>

          {/* Opacity selector */}
          <div style={{ position: 'relative' }}>
            <Tooltip label={t.editor.stickyOpacity} placement="bottom">
              <button
                className="sticky-note-button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowOpacityPicker(!showOpacityPicker);
                  setShowColorPicker(false);
                  setHoveredColor(null);
                }}
                style={{
                  background: showOpacityPicker ? 'rgba(255,255,255,0.1)' : 'transparent',
                  color: 'rgba(255, 255, 255, 0.6)',
                  border: 'none',
                  borderRadius: 4,
                  padding: '4px 6px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Blend size={13} />
              </button>
            </Tooltip>

            {showOpacityPicker && (
              <div
                data-no-drag
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'absolute',
                  top: '100%',
                  right: 0,
                  marginTop: 6,
                  zIndex: 100,
                  background: 'var(--bg-modal)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  padding: 4,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                  boxShadow: 'var(--shadow-elevated, 0 8px 24px rgba(0,0,0,0.6))',
                  minWidth: 80,
                }}
                onMouseLeave={() => setHoveredOpacity(null)}
              >
                {STICKY_OPACITY_OPTIONS.map((op) => (
                  <button
                    className="sticky-note-button"
                    key={op}
                    onClick={() => handleSelectOpacity(op)}
                    onMouseEnter={() => setHoveredOpacity(op)}
                    style={{
                      background: opacity === op ? 'var(--accent-dim)' : 'transparent',
                      color: opacity === op ? 'var(--accent-light)' : 'var(--text-secondary)',
                      border: 'none',
                      borderRadius: 4,
                      padding: '4px 8px',
                      cursor: 'pointer',
                      fontSize: 11,
                      fontWeight: 600,
                      textAlign: 'left',
                    }}
                  >
                    {Math.round(op * 100)}%
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Open in CyberNotes */}
          <Tooltip label={t.editor.stickyDockMain} placement="bottom">
            <button
              className="sticky-note-button"
              onClick={handleOpenInCyberNotes}
              style={{
                background: 'transparent',
                color: 'rgba(255, 255, 255, 0.6)',
                border: 'none',
                borderRadius: 4,
                padding: '4px 6px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Eye size={13} />
            </button>
          </Tooltip>

          {/* Convert back to normal note */}
          <Tooltip label={t.editor.stickyClose} placement="bottom">
            <button
              className="sticky-note-button"
              onClick={handleClose}
              style={{
                background: 'transparent',
                color: 'rgba(255, 255, 255, 0.6)',
                border: 'none',
                borderRadius: 4,
                padding: '4px 6px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <SquareArrowDownLeft size={14} />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* ── Editor Body ── */}
      <div
        ref={editorScrollRef}
        onMouseDown={handleEditorBodyMouseDown}
        onMouseDownCapture={handleEditorMouseDownCapture}
        onContextMenu={handleEditorContextMenu}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '10px 10px',
          userSelect: 'text',
          fontSize: 13.5 * zoom,
          lineHeight: 1.55,
          color: '#f1f5f9',
          outline: 'none',
        }}
      >
        <EditorContent editor={editor} style={{ minHeight: '100%' }} />
      </div>

      {contextMenu && editor && (
        <div
          className="sticky-context-menu"
          role="menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <button
            type="button"
            role="menuitem"
            disabled={!editor.can().undo()}
            onMouseDown={() => { void handleStickyContextAction('undo'); }}
          >
            <Undo2 size={13} />
            <span>{t.editor.undo}</span>
            <kbd>Ctrl+Z</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!editor.can().redo()}
            onMouseDown={() => { void handleStickyContextAction('redo'); }}
          >
            <Redo2 size={13} />
            <span>{t.editor.redo}</span>
            <kbd>Ctrl+Y</kbd>
          </button>
          <div className="sticky-context-separator" />
          <button
            type="button"
            role="menuitem"
            disabled={!hasEditorSelection}
            onMouseDown={() => { void handleStickyContextAction('cut'); }}
          >
            <Scissors size={13} />
            <span>{t.editor.stickyCut}</span>
            <kbd>Ctrl+X</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!hasEditorSelection}
            onMouseDown={() => { void handleStickyContextAction('copy'); }}
          >
            <Copy size={13} />
            <span>{t.editor.stickyCopy}</span>
            <kbd>Ctrl+C</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            onMouseDown={() => { void handleStickyContextAction('paste'); }}
          >
            <Clipboard size={13} />
            <span>{t.editor.stickyPaste}</span>
            <kbd>Ctrl+V</kbd>
          </button>
          <div className="sticky-context-separator" />
          <button
            type="button"
            role="menuitem"
            disabled={!hasEditorContent}
            onMouseDown={() => { void handleStickyContextAction('selectAll'); }}
          >
            <CheckSquare size={13} />
            <span>{t.editor.stickySelectAll}</span>
            <kbd>Ctrl+A</kbd>
          </button>
          <div className="sticky-context-separator" />
          <button
            type="button"
            role="menuitem"
            onMouseDown={() => { setContextMenu(null); setShowDeleteConfirm(true); }}
          >
            <Trash2 size={13} style={{ color: 'var(--danger)' }} />
            <span>{t.general.delete}</span>
          </button>
        </div>
      )}

      {titleMenu && (
        <div
          ref={titleMenuRef}
          className="sticky-context-menu"
          role="menu"
          style={{ left: titleMenu.x, top: titleMenu.y, minWidth: 200 }}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {titleMenu.suggestions.length > 0 && (
            <>
              {titleMenu.suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  role="menuitem"
                  onMouseDown={() => {
                    (window.cyberNotesAPI as any)?.replaceMisspelling?.(suggestion);
                    setTitleMenu(null);
                  }}
                >
                  <span style={{ flex: 1, fontWeight: 600 }}>{suggestion}</span>
                </button>
              ))}
              <div className="sticky-context-separator" />
            </>
          )}
          {titleMenu.misspelledWord && (
            <>
              <button
                type="button"
                role="menuitem"
                onMouseDown={() => {
                  (window.cyberNotesAPI as any)?.addToDictionary?.(titleMenu.misspelledWord!);
                  setTitleMenu(null);
                }}
                style={{ color: 'var(--success)' }}
              >
                <BookPlus size={13} />
                <span>{fill(TRANSLATIONS[language].editor.addMisspelledWordToDictionary, { misspelledWord: titleMenu.misspelledWord })}</span>
              </button>
              <div className="sticky-context-separator" />
            </>
          )}
          <button
            type="button"
            role="menuitem"
            onMouseDown={() => {
              titleInputRef.current?.focus();
              document.execCommand('undo');
              setTitleMenu(null);
            }}
          >
            <Undo2 size={13} />
            <span>{TRANSLATIONS[language].editor.undo}</span>
            <kbd>Ctrl+Z</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            onMouseDown={() => {
              titleInputRef.current?.focus();
              document.execCommand('redo');
              setTitleMenu(null);
            }}
          >
            <Redo2 size={13} />
            <span>{TRANSLATIONS[language].editor.redo}</span>
            <kbd>Ctrl+Y</kbd>
          </button>
          <div className="sticky-context-separator" />
          <button
            type="button"
            role="menuitem"
            disabled={!titleMenu.hasSelection}
            onMouseDown={() => {
              titleInputRef.current?.focus();
              document.execCommand('cut');
              setTitleMenu(null);
            }}
          >
            <Scissors size={13} />
            <span>{TRANSLATIONS[language].editor.stickyCut}</span>
            <kbd>Ctrl+X</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!titleMenu.hasSelection}
            onMouseDown={() => {
              titleInputRef.current?.focus();
              document.execCommand('copy');
              setTitleMenu(null);
            }}
          >
            <Copy size={13} />
            <span>{TRANSLATIONS[language].editor.stickyCopy}</span>
            <kbd>Ctrl+C</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!titleMenu.canPaste}
            onMouseDown={() => {
              const input = titleInputRef.current;
              setTitleMenu(null);
              if (!input) return;
              navigator.clipboard.readText().then(text => {
                const start = input.selectionStart || 0;
                const end = input.selectionEnd || 0;
                const val = input.value;
                handleTitleChange(val.slice(0, start) + text + val.slice(end));
                setTimeout(() => {
                  titleInputRef.current?.setSelectionRange(start + text.length, start + text.length);
                }, 0);
              }).catch(() => {
                input.focus();
                document.execCommand('paste');
              });
            }}
          >
            <Clipboard size={13} />
            <span>{TRANSLATIONS[language].editor.paste}</span>
            <kbd>Ctrl+V</kbd>
          </button>
          <div className="sticky-context-separator" />
          <button
            type="button"
            role="menuitem"
            disabled={!titleMenu.hasContent}
            onMouseDown={() => {
              titleInputRef.current?.select();
              setTitleMenu(null);
            }}
          >
            <CheckSquare size={13} />
            <span>{TRANSLATIONS[language].editor.stickySelectAll}</span>
            <kbd>Ctrl+A</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!titleMenu.hasSelection}
            onMouseDown={() => {
              const input = titleInputRef.current;
              if (input) {
                const start = input.selectionStart || 0;
                const end = input.selectionEnd || 0;
                handleTitleChange(input.value.slice(0, start) + input.value.slice(end));
                setTimeout(() => {
                  titleInputRef.current?.setSelectionRange(start, start);
                }, 0);
              }
              setTitleMenu(null);
            }}
          >
            <Trash2 size={13} style={{ color: 'var(--danger)' }} />
            <span>{t.general.delete}</span>
          </button>
        </div>
      )}

      {pasteNotice && (
        <div
          role="status"
          style={{
            position: 'absolute',
            left: 10,
            right: 10,
            bottom: 42,
            zIndex: 105,
            padding: '7px 10px',
            borderRadius: 6,
            border: `1px solid ${colorMeta.border}`,
            background: 'rgba(10, 10, 16, 0.92)',
            color: '#f8fafc',
            fontSize: 11,
            textAlign: 'center',
            boxShadow: '0 8px 20px rgba(0,0,0,0.32)',
            pointerEvents: 'none',
          }}
        >
          {pasteNotice === 'too-large' ? t.editor.stickyImageTooLarge : t.editor.stickyImagePasteError}
        </div>
      )}

      {/* ── Mini Toolbar Inferior ── */}
      {editor && (
        <div
          className="sticky-note-footer"
          style={{
            height: 34,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 8px',
            background: '#0a0a10',
            borderTop: `1px solid rgba(255, 255, 255, 0.07)`,
            gap: 4,
          }}
        >
          <div ref={stickyToolbarRef} style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            {visibleStickyIds.map((id, index) => {
              const group = STICKY_TOOLBAR_GROUPS.find(entries => entries.includes(id));
              const showDivider = index > 0 && group?.[0] === id;
              return (
                <div
                  key={id}
                  data-sticky-toolbar-unit
                  data-sticky-toolbar-id={id}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}
                >
                  {showDivider && <div style={{ width: 1, height: 14, background: 'rgba(255, 255, 255, 0.1)', margin: '0 2px' }} />}
                  {renderStickyToolbarControl(id)}
                </div>
              );
            })}
            {hiddenStickyIds.length > 0 && (
              <div data-sticky-toolbar-unit style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                <Tooltip label={fill(t.editor.moreLength, { length: hiddenStickyIds.length })} placement="top" delay={STICKY_FOOTER_TIP_DELAY}>
                  <button
                    ref={stickyMoreAnchorRef}
                    className="sticky-note-button"
                    type="button"
                    onClick={() => setShowStickyMore(value => !value)}
                    aria-haspopup="menu"
                    aria-expanded={showStickyMore}
                    aria-label={t.editor.moreEditorControls}
                    style={{
                      position: 'relative',
                      background: showStickyMore ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
                      color: 'rgba(255, 255, 255, 0.55)',
                      border: 'none',
                      borderRadius: 4,
                      padding: 4,
                      cursor: 'pointer',
                    }}
                  >
                    <MoreHorizontal size={12} />
                    <span style={{
                      position: 'absolute', top: 0, right: 0, minWidth: 11, height: 11,
                      borderRadius: 6, background: colorMeta.accent, color: '#0a0a10',
                      fontSize: 7.5, fontWeight: 800, lineHeight: '11px', textAlign: 'center',
                      padding: '0 1px',
                    }}>
                      {hiddenStickyIds.length}
                    </span>
                  </button>
                </Tooltip>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 1, height: 14, background: 'rgba(255, 255, 255, 0.1)', margin: '0 2px' }} />
            <Tooltip
              label={saveStatusTooltip}
              placement="top"
              delay={STICKY_FOOTER_TIP_DELAY}
              maxWidth="calc(100vw - 16px)"
              wrap
            >
              <span
                role="status"
                aria-live="polite"
                aria-label={saveStatusTooltip}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'default' }}
              >
                <span
                  className={`sticky-save-led${saveStatus === 'saving' ? ' is-saving' : ''}`}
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
                {saveTime && (
                  <span style={{ fontSize: 10, fontVariantNumeric: 'tabular-nums', color: 'rgba(255, 255, 255, 0.58)', whiteSpace: 'nowrap' }}>
                    {saveTime}
                  </span>
                )}
              </span>
            </Tooltip>
            <StickyFooterBtn
              label={t.noteList.moveToTrash}
              onClick={() => setShowDeleteConfirm(true)}
              danger
            >
              <Trash2 size={12} />
            </StickyFooterBtn>
          </div>
        </div>
      )}

      {showStickyMore && hiddenStickyIds.length > 0 && createPortal(
        <div
          data-sticky-more-menu="true"
          data-word-menu="true"
          style={{
            ...stickyMoreMenuStyle,
            zIndex: WORD_MENU_OVERLAY_Z,
            overflowY: 'auto',
            padding: 6,
            borderRadius: 10,
            background: 'rgba(var(--editor-menu-rgb, 10,10,18), 0.97)',
            border: '1px solid var(--border)',
            boxShadow: 'var(--shadow-elevated, 0 10px 28px rgba(0, 0, 0, 0.5))',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            userSelect: 'none',
            WebkitUserSelect: 'none',
          }}
        >
          {hiddenStickyIds.map((id) => (
            <div
              key={id}
              role="button"
              tabIndex={-1}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => {
                if (!event.currentTarget.contains(event.target as Node)) return;
                if ((event.target as HTMLElement).closest('button, input, select, textarea, a')) return;
                const control = event.currentTarget.querySelector('button, input') as HTMLElement | null;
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
                {renderStickyToolbarControl(id, true)}
              </span>
              <span
                className="more-label"
                style={{
                  flex: 1, fontSize: 12,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}
              >
                {stickyToolbarLabel(id)}
              </span>
            </div>
          ))}
        </div>,
        document.body,
      )}

      {/* ── Modal de Confirmación de Eliminación ── */}
      {showDeleteConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sticky-delete-confirm-title"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 110,
            background: 'var(--bg-modal)',
            color: 'var(--text-primary)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            textAlign: 'center',
            gap: 12,
          }}
        >
          <span id="sticky-delete-confirm-title" style={{ fontSize: 13, fontWeight: 600 }}>{t.noteList.deleteConfirm}</span>
          <div className="modal-actions" style={{ flexWrap: 'wrap' }}>
            <button
              type="button"
              className="modal-action-btn is-cancel"
              data-initial-focus=""
              onClick={() => setShowDeleteConfirm(false)}
            >
              {t.general.cancel}
              <KeyHint>Esc</KeyHint>
            </button>
            <button
              type="button"
              className="modal-action-btn is-danger"
              onClick={handleDeleteNote}
            >
              {t.general.delete}
              <EnterGlyph />
            </button>
          </div>
        </div>
      )}

      {/* ── Escudo de Bloqueo de Sesión (Privacy Shield) ── */}
      {isSessionLocked && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={TRANSLATIONS[language].sticky.cyberNotesLocked}
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 120,
            background: 'rgba(10, 10, 16, 0.94)',
            backdropFilter: 'blur(12px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            padding: 24,
            textAlign: 'center',
          }}
        >
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: '50%',
              background: 'rgba(255, 255, 255, 0.05)',
              border: `1px solid ${colorMeta.border}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: colorMeta.accent,
            }}
          >
            <Lock size={20} />
          </div>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#f8fafc' }}>
            {TRANSLATIONS[language].sticky.cyberNotesLocked}
          </span>
          <button
            className="btn btn-primary sticky-note-button"
            onClick={handleOpenInCyberNotes}
            style={{ fontSize: 12, padding: '6px 14px', gap: 6 }}
          >
            <ExternalLink size={13} />
            {TRANSLATIONS[language].sticky.unlockInCyberNotes}
          </button>
        </div>
      )}

      <GlobalErrorToast language={language} />
    </div>
  );
}
