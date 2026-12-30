import { logError } from '../utils/logging';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import type { Editor } from '@tiptap/react';
import { Search, Sigma, X } from 'lucide-react';
import { Language, TRANSLATIONS } from '../languages';
import { zVar } from '../utils/zLayers';
import { EnterGlyph, KeyHint, modalCardMotion, modalOverlayMotion, modalOverlayStyle, useModalKeys, useDialogFocusTrap } from './ModalActions';
import NativeGlyph from './NativeGlyph';
import { PickerModeButton, PickerTray, reorderPickerEntries } from './PickerControls';
import { loadGlyphSupport, SYMBOL_FONT_FAMILY } from '../utils/glyphSupport';
import { useInputContextMenu } from '../hooks/useInputContextMenu';

type CharacterCategory = 'latin' | 'punctuation' | 'brackets' | 'math' | 'currency' | 'arrows' | 'greek' | 'super' | 'shapes' | 'emoji';
type CharacterFilter = 'all' | 'recent' | CharacterCategory;

interface CharacterEntry {
  value: string;
  category: CharacterCategory;
}

interface QueuedCharacter extends CharacterEntry { queueId: number; }

type CharacterGroup = { id: CharacterCategory; entries: string[] };

/**
 * The characters the map offers, grouped for the filter chips. Each group
 * holds codepoints only: the name shown and read by a screen reader comes
 * from `characterMap.names.<hex>`, so every shipped language has its own.
 * The list lives here because it is data about Unicode, not wording.
 */
const CHARACTER_GROUPS: CharacterGroup[] = [
  { id: 'latin', entries: ['á', 'Á', 'é', 'É', 'í', 'ó', 'ú', 'ñ', 'Ñ', 'ü', 'ç', 'ß', 'æ', 'Æ', 'œ', 'Œ', 'ø', 'Ø', 'ł', 'đ', 'ð', 'þ', 'ı', 'ə', 'ʃ', 'ʒ', 'ŋ', 'ħ'] },
  { id: 'punctuation', entries: ['¿', '¡', '«', '»', '‹', '›', '“', '”', '‘', '’', '„', '…', '—', '–', '‐', '·', '•', '‣', '§', '¶', '†', '‡', '※', '№', '‰', '‱', '′', '″', '‽'] },
  { id: 'brackets', entries: ['(', ')', '[', ']', '{', '}', '<', '>', '⟨', '⟩', '〈', '〉', '《', '》', '「', '」', '『', '』', '【', '】', '〔', '〕', '〖', '〗', '〘', '〙', '〚', '〛', '⟪', '⟫', '⦃', '⦄', '⦅', '⦆', '❨', '❩', '❪', '❫', '❬', '❭', '❮', '❯', '❰', '❱', '❲', '❳', '❴', '❵'] },
  { id: 'math', entries: ['±', '×', '÷', '≠', '≈', '≡', '≤', '≥', '∞', '√', '∛', '∑', '∏', '∫', '∂', '∆', '∇', '∈', '∉', '∩', '∪', '⊂', '⊃', '⊆', '⊇', '∧', '∨', '¬', '∀', '∃', '∴', '∵', '∝', '∠', '⊥', '∥', '°'] },
  { id: 'currency', entries: ['€', '£', '¥', '¢', '₹', '₽', '₩', '₪', '₫', '₱', '₦', '₴', '₡', '₲', '₵', '₸', '₺', '₼', '₾', '฿', '₭'] },
  { id: 'arrows', entries: ['←', '↑', '→', '↓', '↔', '↕', '↖', '↗', '↘', '↙', '⇐', '⇑', '⇒', '⇓', '⇔', '⇕', '↩', '↪', '↻', '↺', '⟵', '⟶', '➜', '➤'] },
  { id: 'greek', entries: ['α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ', 'ι', 'κ', 'λ', 'μ', 'ν', 'ξ', 'ο', 'π', 'ρ', 'σ', 'ς', 'τ', 'υ', 'φ', 'χ', 'ψ', 'ω', 'Α', 'Β', 'Γ', 'Δ', 'Θ', 'Λ', 'Π', 'Σ', 'Φ', 'Ψ', 'Ω'] },
  { id: 'super', entries: ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹', '⁺', '⁻', '⁼', '₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉', '₊', '₋', '₌'] },
  { id: 'shapes', entries: ['★', '☆', '♥', '♡', '✓', '✔', '✗', '✘', '☑', '☒', '⚠', 'ℹ', '■', '□', '▪', '▫', '●', '○', '◉', '◎', '◆', '◇', '▲', '△', '▼', '▽', '♪', '♫'] },
  { id: 'emoji', entries: ['😀', '😂', '🥹', '😍', '🤔', '🙃', '🔥', '✨', '🎉', '✅', '🚀', '🧠', '💡', '❤️', '👍', '🙏', '🫶', '🌟', '📌', '🎯'] },
];

/**
 * Category labels come from `characterMap.groups`; every filter maps to one of
 * its keys, so the tab label is a single lookup.
 */
type CharacterGroupKey = keyof typeof TRANSLATIONS.en.characterMap.groups;
const CATEGORY_KEYS: Record<CharacterFilter, CharacterGroupKey> = {
  all: 'all',
  recent: 'recent',
  latin: 'letters',
  punctuation: 'punctuation',
  brackets: 'brackets',
  math: 'math',
  currency: 'currency',
  arrows: 'arrows',
  greek: 'greek',
  super: 'superAndSubscript',
  shapes: 'shapesAndMarks',
  emoji: 'emoji',
};

const CHARACTER_ENTRIES: CharacterEntry[] = CHARACTER_GROUPS.flatMap(group =>
  group.entries.map(value => ({ value, category: group.id })),
);

/** Catalog key for a character's name. Keyed by code point, which is unique. */
function nameKey(value: string): string {
  return value.codePointAt(0)!.toString(16).padStart(4, '0');
}
const RECENT_STORAGE_KEY = 'cybernotes-character-map-recents-v1';
const VIEW_SESSION_KEY = 'cybernotes-character-map-view-v1';

interface CharacterMapViewState {
  category: CharacterFilter;
  gridScrollTop: Partial<Record<CharacterFilter, number>>;
  modalHeight: number | null;
}

const CHARACTER_FILTERS = new Set<CharacterFilter>([
  'all', 'recent', ...CHARACTER_GROUPS.map(group => group.id),
]);

function readCharacterMapViewState(): CharacterMapViewState {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(VIEW_SESSION_KEY) || 'null');
    if (!value || typeof value !== 'object') {
      return { category: 'all', gridScrollTop: {}, modalHeight: null };
    }
    const stored = value as Partial<CharacterMapViewState>;
    const gridScrollTop: Partial<Record<CharacterFilter, number>> = {};
    if (stored.gridScrollTop && typeof stored.gridScrollTop === 'object') {
      for (const [filter, scrollTop] of Object.entries(stored.gridScrollTop)) {
        if (CHARACTER_FILTERS.has(filter as CharacterFilter) && typeof scrollTop === 'number' && Number.isFinite(scrollTop) && scrollTop >= 0) {
          gridScrollTop[filter as CharacterFilter] = scrollTop;
        }
      }
    }
    const modalHeight = typeof stored.modalHeight === 'number' && Number.isFinite(stored.modalHeight) && stored.modalHeight > 0
      ? stored.modalHeight
      : null;
    return {
      category: CHARACTER_FILTERS.has(stored.category as CharacterFilter) ? stored.category as CharacterFilter : 'all',
      gridScrollTop,
      modalHeight,
    };
  } catch {
    return { category: 'all', gridScrollTop: {}, modalHeight: null };
  }
}

function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
}

function codePointLabel(value: string): string {
  return Array.from(value)
    .map(character => `U+${(character.codePointAt(0) || 0).toString(16).toUpperCase().padStart(4, '0')}`)
    .join(' · ');
}

function parseCodePoint(query: string): string | null {
  const trimmed = query.trim();
  const hasPrefix = /^(?:u\+|0x)/i.test(trimmed);
  const normalized = trimmed.replace(/^(?:u\+|0x)/i, '');
  if (!/^[0-9a-f]{1,6}$/i.test(normalized) || (!hasPrefix && normalized.length < 3)) return null;
  const codePoint = Number.parseInt(normalized, 16);
  if (
    codePoint > 0x10ffff ||
    (codePoint >= 0xd800 && codePoint <= 0xdfff) ||
    codePoint < 0x20 ||
    (codePoint >= 0x7f && codePoint <= 0x9f) ||
    (codePoint >= 0xfdd0 && codePoint <= 0xfdef) ||
    (codePoint & 0xffff) >= 0xfffe
  ) return null;
  return String.fromCodePoint(codePoint);
}

export default function CharacterMapModal({ editor, language, uiScale, onClose }: {
  editor: Editor;
  language: Language;
  uiScale: number;
  onClose: () => void;
}) {
  const searchRef = useRef<HTMLInputElement | null>(null);
  const nextQueueId = useRef(0);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const resizeStartRef = useRef<{ pointerId: number; startY: number; startHeight: number } | null>(null);
  const skipActiveGridScrollRef = useRef(false);
  const scrollPersistTimerRef = useRef<number | null>(null);
  const viewStateRef = useRef<CharacterMapViewState | null>(null);
  if (!viewStateRef.current) viewStateRef.current = readCharacterMapViewState();
  const initialViewState = viewStateRef.current;
  const gridScrollPositionsRef = useRef(initialViewState.gridScrollTop);
  const resizeHeightRef = useRef<number | null>(initialViewState.modalHeight);
  const insertionRangeRef = useRef({ from: editor.state.selection.from, to: editor.state.selection.to });
  const [query, setQuery] = useState('');
  const searchMenu = useInputContextMenu(language);
  const [isSupported, setIsSupported] = useState<((value: string) => boolean) | null>(null);
  const [compatibilityError, setCompatibilityError] = useState(false);
  const [category, setCategory] = useState<CharacterFilter>(initialViewState.category);
  const [modalHeight, setModalHeight] = useState<number | null>(initialViewState.modalHeight);
  const [multiSelect, setMultiSelect] = useState(false);
  const [batchEntries, setBatchEntries] = useState<QueuedCharacter[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [selected, setSelected] = useState<CharacterEntry | null>(null);
  const [recentCharacters, setRecentCharacters] = useState<string[]>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(RECENT_STORAGE_KEY) || '[]');
      return Array.isArray(stored) ? stored.filter((value): value is string => typeof value === 'string').slice(0, 16) : [];
    } catch {
      return [];
    }
  });
  // Every character name comes from the catalog, so the label follows the app
  // language instead of picking between two hardcoded fields.
  const charCopy = TRANSLATIONS[language].characterMap;
  const characterName = (value: string): string =>
    charCopy.names[nameKey(value) as keyof typeof charCopy.names] ?? charCopy.unicodeCharacter;
  const persistViewState = useCallback((patch: Partial<CharacterMapViewState>) => {
    const current = viewStateRef.current || { category: 'all', gridScrollTop: {}, modalHeight: null };
    const next: CharacterMapViewState = {
      ...current,
      ...patch,
      gridScrollTop: patch.gridScrollTop
        ? { ...current.gridScrollTop, ...patch.gridScrollTop }
        : current.gridScrollTop,
    };
    viewStateRef.current = next;
    try { sessionStorage.setItem(VIEW_SESSION_KEY, JSON.stringify(next)); } catch { /* session storage opcional */ }
  }, []);

  const filteredEntries = useMemo(() => {
    const normalizedQuery = normalizeSearch(query.trim());
    const copy = TRANSLATIONS[language].characterMap;
    const nameOf = (value: string): string =>
      copy.names[nameKey(value) as keyof typeof copy.names] ?? '';
    const source = category === 'recent'
      ? recentCharacters.map(value => CHARACTER_ENTRIES.find(entry => entry.value === value) || {
          value,
          category: 'latin' as const,
        })
      : CHARACTER_ENTRIES.filter(entry => category === 'all' || entry.category === category);
    const matches = source.filter(entry => {
      if (!isSupported?.(entry.value)) return false;
      if (!normalizedQuery) return true;
      const name = nameOf(entry.value);
      return normalizeSearch(`${entry.value} ${name} ${codePointLabel(entry.value)}`).includes(normalizedQuery);
    });
    const typedCharacter = parseCodePoint(query);
    if (typedCharacter && isSupported?.(typedCharacter) && !matches.some(entry => entry.value === typedCharacter)) {
      matches.unshift({
        value: typedCharacter,
        category: 'latin',
      });
    }
    return matches;
  }, [category, query, recentCharacters, isSupported, language]);

  const close = useCallback(() => {
    if (scrollPersistTimerRef.current !== null) window.clearTimeout(scrollPersistTimerRef.current);
    persistViewState({
      category,
      gridScrollTop: { [category]: query ? gridScrollPositionsRef.current[category] || 0 : gridRef.current?.scrollTop || 0 },
      modalHeight,
    });
    onClose();
    requestAnimationFrame(() => {
      if (!editor.isDestroyed) editor.commands.focus();
    });
  }, [category, editor, modalHeight, onClose, persistViewState, query]);

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  useEffect(() => {
    let mounted = true;
    loadGlyphSupport(SYMBOL_FONT_FAMILY).then(check => {
      if (mounted) setIsSupported(() => check);
    }).catch(error => {
      logError('Could not check native character support:', error);
      if (mounted) setCompatibilityError(true);
    });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    skipActiveGridScrollRef.current = true;
    if (gridRef.current) gridRef.current.scrollTop = query ? 0 : gridScrollPositionsRef.current[category] || 0;
  }, [category, query]);

  useEffect(() => {
    if (skipActiveGridScrollRef.current) {
      skipActiveGridScrollRef.current = false;
      return;
    }
    const buttons = gridRef.current?.querySelectorAll<HTMLButtonElement>('button');
    const button = buttons?.[Math.min(activeIndex, buttons.length - 1)];
    const grid = gridRef.current;
    if (!grid || !button) return;
    const view = grid.getBoundingClientRect(), cell = button.getBoundingClientRect();
    if (cell.top < view.top) grid.scrollTop -= view.top - cell.top;
    else if (cell.bottom > view.bottom) grid.scrollTop += cell.bottom - view.bottom;
  }, [activeIndex, filteredEntries]);

  useEffect(() => () => {
    if (scrollPersistTimerRef.current !== null) window.clearTimeout(scrollPersistTimerRef.current);
  }, []);

  const resizeModalTo = useCallback((height: number) => {
    const maxHeight = Math.max(300, Math.min(780 * uiScale, window.innerHeight - 24));
    const minHeight = Math.min(440 * uiScale, maxHeight);
    const nextHeight = Math.max(minHeight, Math.min(maxHeight, height));
    resizeHeightRef.current = nextHeight;
    setModalHeight(nextHeight);
    return nextHeight;
  }, [uiScale]);

  const beginResize = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.pointerType === 'mouse' && event.button !== 0) || !modalRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    const startHeight = modalRef.current.getBoundingClientRect().height;
    resizeHeightRef.current = startHeight;
    resizeStartRef.current = { pointerId: event.pointerId, startY: event.clientY, startHeight };
    event.currentTarget.setPointerCapture(event.pointerId);
  }, []);

  const moveResize = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const start = resizeStartRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    resizeModalTo(start.startHeight + event.clientY - start.startY);
  }, [resizeModalTo]);

  const finishResize = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const start = resizeStartRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    resizeStartRef.current = null;
    persistViewState({ modalHeight: resizeHeightRef.current ?? modalHeight });
  }, [modalHeight, persistViewState]);

  const resizeWithKeyboard = useCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const currentHeight = modalRef.current?.getBoundingClientRect().height ?? modalHeight ?? 600;
    const nextHeight = resizeModalTo(currentHeight + (event.key === 'ArrowUp' ? 24 : -24));
    persistViewState({ modalHeight: nextHeight });
  }, [modalHeight, persistViewState, resizeModalTo]);

  const insertText = useCallback((text: string) => {
    if (editor.isDestroyed) return;
    const maxPos = editor.state.doc.content.size;
    const from = Math.max(0, Math.min(insertionRangeRef.current.from, maxPos));
    const to = Math.max(from, Math.min(insertionRangeRef.current.to, maxPos));
    const inserted = editor.chain()
      .focus()
      .setTextSelection({ from, to })
      .insertContent({ type: 'text', text })
      .run();
    if (!inserted) return false;
    const cursor = editor.state.selection.from;
    insertionRangeRef.current = { from: cursor, to: cursor };
    return true;
  }, [editor]);

  const insertEntries = useCallback((entries: readonly CharacterEntry[]) => {
    if (!entries.length || !insertText(entries.map(entry => entry.value).join(''))) return;
    const next = entries.reduce((recent, entry) => [entry.value, ...recent.filter(value => value !== entry.value)], recentCharacters).slice(0, 16);
    // Save before closing; pending state updaters can be discarded on unmount.
    try { localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next)); } catch { /* storage opcional */ }
    setRecentCharacters(next);
    close();
  }, [close, insertText, recentCharacters]);

  const appendBatchCharacter = useCallback((entry: CharacterEntry) => {
    const queued = { ...entry, queueId: nextQueueId.current++ };
    setBatchEntries(current => [...current, queued]);
  }, []);

  const confirmInsertion = useCallback(() => {
    if (multiSelect) insertEntries(batchEntries);
    else if (selected) insertEntries([selected]);
  }, [batchEntries, insertEntries, multiSelect, selected]);
  useModalKeys({ enabled: true, onEsc: close, onEnter: confirmInsertion });
  useDialogFocusTrap({ initialFocus: true });

  const activeEntry = filteredEntries.length > 0 ? filteredEntries[Math.min(activeIndex, filteredEntries.length - 1)] : null;
  const previewEntry = selected || activeEntry;
  const moveGridCursor = (index: number) => {
    const next = ((index % filteredEntries.length) + filteredEntries.length) % filteredEntries.length;
    setActiveIndex(next);
    if (!multiSelect) setSelected(filteredEntries[next]);
    gridRef.current?.querySelectorAll<HTMLButtonElement>('[data-character-index]')[next]?.focus({ preventScroll: true });
  };
  const handleSearchKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && filteredEntries.length) {
      event.preventDefault();
      moveGridCursor(activeIndex + (event.key === 'ArrowDown' ? 1 : -1));
    } else if (event.key === 'Enter') {
      event.preventDefault(); event.stopPropagation();
      if (multiSelect) confirmInsertion();
      else if (activeEntry && (selected || query.trim())) insertEntries([activeEntry]);
    }
  };
  const handleGridKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.nativeEvent.isComposing) return;
    const columns = Math.max(1, getComputedStyle(gridRef.current!).gridTemplateColumns.split(' ').length);
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns };
    if (event.key in steps) { event.preventDefault(); moveGridCursor(index + steps[event.key]); }
    else if (event.key === 'Enter') {
      event.preventDefault(); event.stopPropagation();
      if (multiSelect) confirmInsertion(); else insertEntries([filteredEntries[index]]);
    }
  };

  return createPortal(
    <motion.div
      className="modal-overlay character-map-overlay"
      data-leave-guard="modal"
      style={{ ...modalOverlayStyle, zIndex: zVar('picker-modal'), '--ui-scale': uiScale.toString() } as CSSProperties}
      initial={modalOverlayMotion.initial}
      animate={modalOverlayMotion.animate}
      exit={modalOverlayMotion.exit}
      onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}
    >
      <motion.div
        className="modal character-map-modal"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={TRANSLATIONS[language].characterMap.characterMap}
        style={{ width: 'calc(720px * var(--ui-scale, 1))', height: modalHeight ? `${modalHeight}px` : 'min(calc(740px * var(--ui-scale, 1)), calc(100vh - 24px))', maxWidth: 'calc(100vw - 24px)', maxHeight: 'min(calc(780px * var(--ui-scale, 1)), calc(100vh - 24px))' }}
        initial={modalCardMotion.initial}
        animate={modalCardMotion.animate}
        exit={modalCardMotion.exit}
        onMouseDown={event => event.stopPropagation()}
      >
        <div className="modal-header character-map-header">
          <span className="character-map-title-icon"><Sigma size={19} aria-hidden="true" /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2>{TRANSLATIONS[language].characterMap.characterMap}</h2>
            <p>{TRANSLATIONS[language].characterMap.symbolsLettersAndSpecialCharactersForYourNote}</p>
          </div>
          <button type="button" className="btn-icon" onClick={close} aria-label={TRANSLATIONS[language].characterMap.closeCharacterMap}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body character-map-body picker-body">
          <div className="picker-search-row">
            <div className="search-field character-map-search" role="search">
              <Search size={16} className="search-icon" aria-hidden="true" />
              <input
                ref={searchRef}
                value={query}
                onChange={event => { setQuery(event.target.value); setActiveIndex(0); setSelected(null); }}
                onKeyDown={handleSearchKeyDown}
                placeholder={TRANSLATIONS[language].characterMap.searchCharacterNameOrCodeU}
                aria-label={TRANSLATIONS[language].characterMap.searchCharacters}
                onContextMenu={searchMenu.onContextMenu}
                autoComplete="off"
                spellCheck={false}
              />
              {query && <button type="button" className="character-map-clear-search" onMouseDown={event => event.preventDefault()} onClick={() => { setQuery(''); setActiveIndex(0); }} aria-label={TRANSLATIONS[language].characterMap.clearSearch}>×</button>}
              <span className="search-underline" aria-hidden="true" />
            </div>
            <PickerModeButton language={language} active={multiSelect} count={batchEntries.length} onToggle={() => setMultiSelect(value => !value)} />
          </div>
          {searchMenu.menu}
          <p className="picker-instructions">{multiSelect
            ? (TRANSLATIONS[language].characterMap.clickOrSpaceAddsToTheTrayEnter)
            : (TRANSLATIONS[language].characterMap.selectASymbolEnterOrDoubleClickInserts)}</p>

          <div className="character-map-browser">
            <div className="character-map-categories" role="tablist" aria-label={TRANSLATIONS[language].characterMap.characterCategories}>
              {(['all', 'recent', ...CHARACTER_GROUPS.map(group => group.id)] as CharacterFilter[]).map(filter => (
                <button
                  key={filter}
                  type="button"
                  role="tab"
                  aria-selected={category === filter}
                  className={category === filter ? 'is-active' : ''}
                  onClick={() => {
                    if (scrollPersistTimerRef.current !== null) window.clearTimeout(scrollPersistTimerRef.current);
                    persistViewState({
                      category: filter,
                      gridScrollTop: { [category]: query ? gridScrollPositionsRef.current[category] || 0 : gridRef.current?.scrollTop || 0 },
                    });
                    setCategory(filter);
                    setSelected(null);
                    setActiveIndex(0);
                  }}
                >
                  {TRANSLATIONS[language].characterMap.groups[CATEGORY_KEYS[filter]]}
                </button>
              ))}
            </div>

            <div
              ref={gridRef}
              className="character-map-grid"
              role="group"
              aria-label={TRANSLATIONS[language].characterMap.availableCharacters}
              onScroll={event => {
                if (query) return;
                const scrollTop = event.currentTarget.scrollTop;
                gridScrollPositionsRef.current[category] = scrollTop;
                if (scrollPersistTimerRef.current !== null) window.clearTimeout(scrollPersistTimerRef.current);
                scrollPersistTimerRef.current = window.setTimeout(() => {
                  persistViewState({ gridScrollTop: { [category]: scrollTop } });
                  scrollPersistTimerRef.current = null;
                }, 180);
              }}
            >
            {filteredEntries.map((entry, index) => (
              <button
                key={`${entry.value}-${index}`}
                type="button"
                data-character-index={index}
                aria-label={`${entry.value}, ${characterName(entry.value)}, ${codePointLabel(entry.value)}`}
                aria-current={activeIndex === index ? 'true' : undefined}
                aria-pressed={multiSelect ? batchEntries.some(item => item.value === entry.value) : selected?.value === entry.value}
                tabIndex={activeIndex === index ? 0 : -1}
                className={`${activeIndex === index && (query || selected) ? 'is-current' : ''}${!multiSelect && selected?.value === entry.value ? ' is-selected' : ''}${multiSelect && batchEntries.some(item => item.value === entry.value) ? ' is-batch-selected' : ''}`}
                onMouseDown={event => event.preventDefault()}
                onFocus={() => { setActiveIndex(index); if (!multiSelect) setSelected(entry); }}
                onKeyDown={event => handleGridKeyDown(event, index)}
                onClick={() => { setActiveIndex(index); setSelected(entry); if (multiSelect) appendBatchCharacter(entry); }}
                onDoubleClick={() => { if (!multiSelect) insertEntries([entry]); }}
              >
                <NativeGlyph value={entry.value} fontFamily={SYMBOL_FONT_FAMILY} />
              </button>
            ))}
            {isSupported === null ? (
              <div className="character-map-compatibility" role={compatibilityError ? 'alert' : 'status'}>
                {compatibilityError
                  ? (TRANSLATIONS[language].characterMap.couldNotCheckCharacterCompatibility)
                  : (TRANSLATIONS[language].characterMap.checkingCharacterCompatibility)}
              </div>
            ) : filteredEntries.length === 0 && (
              <div className="character-map-empty">
                {category === 'recent' && !query.trim()
                  ? (TRANSLATIONS[language].characterMap.charactersYouInsertWillAppearHere)
                  : (TRANSLATIONS[language].characterMap.noSupportedCharactersFound)}
              </div>
            )}
          </div>
          </div>

          {multiSelect ? (
            <PickerTray language={language} kind="symbol" entries={batchEntries} fontFamily={SYMBOL_FONT_FAMILY}
              describe={entry => characterName(entry.value)}
              onReorder={(sourceId, targetId, after) => setBatchEntries(current => reorderPickerEntries(current, sourceId, targetId, after))}
              onRemove={queueId => setBatchEntries(current => current.filter(entry => entry.queueId !== queueId))}
              onClear={() => setBatchEntries([])} focusSearch={() => searchRef.current?.focus({ preventScroll: true })} />
          ) : (
            <div className="character-map-details" aria-live="polite">
              {previewEntry ? <>
                <span className="character-map-preview"><NativeGlyph value={previewEntry.value} fontFamily={SYMBOL_FONT_FAMILY} /></span>
                <span className="character-map-detail-copy"><strong>{characterName(previewEntry.value)}</strong><code>{codePointLabel(previewEntry.value)}</code></span>
              </> : <span className="character-map-detail-hint">{TRANSLATIONS[language].characterMap.selectASymbolFromTheResults}</span>}
            </div>
          )}
        </div>

        <div className="modal-actions character-map-actions">
          <button type="button" className="modal-action-btn is-cancel" onClick={close}>
            {TRANSLATIONS[language].lockScreen.close}
            <KeyHint>Esc</KeyHint>
          </button>
          <button
            type="button"
            className="modal-action-btn is-save"
            onClick={confirmInsertion}
            disabled={multiSelect ? !batchEntries.length : !selected}
          >
            {TRANSLATIONS[language].characterMap.insert}{multiSelect && batchEntries.length > 0 ? ` (${batchEntries.length})` : ''}
            <EnterGlyph />
          </button>
        </div>
        <div
          className="character-map-resize-handle"
          role="separator"
          aria-orientation="horizontal"
          aria-label={TRANSLATIONS[language].characterMap.resizeCharacterMapHeight}
          tabIndex={0}
          onPointerDown={beginResize}
          onPointerMove={moveResize}
          onPointerUp={finishResize}
          onPointerCancel={finishResize}
          onKeyDown={resizeWithKeyboard}
        />
      </motion.div>
    </motion.div>,
    document.body,
  );
}
