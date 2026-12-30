import { logError } from '../utils/logging';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent } from 'react';
import { motion } from 'motion/react';
import type { Editor } from '@tiptap/react';
import { Hand, Search, Smile, X } from 'lucide-react';
import { Language, TRANSLATIONS } from '../languages';
import { zVar } from '../utils/zLayers';
import emojiCatalogJson from '../data/emoji-catalog.json';
import emojiComponentsJson from '../data/emoji-components.json';
import { emojiDisplayName as emojiNameIn, emojiSearchNames } from '../utils/emojiNames';
import { EnterGlyph, KeyHint, modalCardMotion, modalOverlayMotion, modalOverlayStyle, useModalKeys, useDialogFocusTrap } from './ModalActions';
import { EMOJI_FONT_FAMILY, filterSupportedEmojis } from '../utils/emojiSupport';
import NativeGlyph from './NativeGlyph';
import { PickerModeButton, PickerTray, reorderPickerEntries } from './PickerControls';
import { useInputContextMenu } from '../hooks/useInputContextMenu';

type EmojiGroup = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
type EmojiFilter = 'all' | 'recent' | EmojiGroup;
type EmojiTuple = [string, string, string, number, string];
interface EmojiEntry { value: string; es: string; en: string; group: EmojiGroup; search: string; normalizedSearch: string; toneVariants?: EmojiEntry[]; }
interface EmojiCatalog { entries: EmojiTuple[]; }
interface QueuedEmoji extends EmojiEntry { queueId: number; }

const TONE_RE = /[\u{1F3FB}-\u{1F3FF}]/u;

/**
 * A tone variant spells its family by appending `: <tone> skin tone` to the base
 * name. Couples put one tone per person, so the phrase can repeat and sit in the
 * middle (`kiss: person, person, light skin tone, dark skin tone`), and a person
 * can carry a second attribute (`person: light skin tone, blond hair`). Drop
 * every tone phrase and the separators it leaves behind, and what remains is the
 * name of the family's base entry.
 */
function familyName(name: string): string {
  return name
    .replace(/(?:light|medium-light|medium|medium-dark|dark) skin tone/gi, '')
    .replace(/:\s*,/g, ':')
    .replace(/[\s,]+$/, '')
    .replace(/:\s*$/, '')
    .trim();
}

/**
 * The catalog lists every skin-tone combination as its own entry. That expands
 * 1.923 base emoji into 3.972 rows, which is what makes the grid feel enormous.
 * Keep one row per family and attach the variants to it, so the tone picker can
 * offer them when a family is selected.
 */
function groupToneVariants(entries: EmojiEntry[]): EmojiEntry[] {
  const byName = new Map(entries.map(entry => [entry.en, entry]));
  const familyOf = (entry: EmojiEntry): EmojiEntry => {
    if (!TONE_RE.test(entry.value)) return entry;
    const base = byName.get(familyName(entry.en));
    return base ?? entry;
  };
  const families = new Map<EmojiEntry, EmojiEntry[]>();
  for (const entry of entries) {
    const family = familyOf(entry);
    const members = families.get(family);
    if (members) members.push(entry);
    else families.set(family, [entry]);
  }
  const result: EmojiEntry[] = [];
  for (const [family, members] of families) {
    result.push(members.length > 1 ? { ...family, toneVariants: members } : family);
  }
  return result;
}

/**
 * Turn a family back into the rows it collapsed, so a search for
 * `wave dark skin tone` still returns that exact emoji.
 */
function expandToneVariants(entries: EmojiEntry[]): EmojiEntry[] {
  return entries.flatMap(entry => entry.toneVariants ?? [entry]);
}

const EMOJI_GROUPS: { id: EmojiGroup; label: keyof typeof TRANSLATIONS.en.emojiPicker.groups }[] = [
  { id: 0, label: 'smileysAndEmotion' },
  { id: 1, label: 'peopleAndBody' },
  { id: 2, label: 'animalsAndNature' },
  { id: 3, label: 'foodAndDrink' },
  { id: 4, label: 'travelAndPlaces' },
  { id: 5, label: 'activities' },
  { id: 6, label: 'objects' },
  { id: 7, label: 'symbols' },
  { id: 8, label: 'flags' },
];
const EMOJI_CATALOG_ENTRIES = [
  ...(emojiCatalogJson as unknown as EmojiCatalog).entries,
  ...(emojiComponentsJson as unknown as EmojiCatalog).entries,
];
/** The name to show for an emoji in the UI language (English as the fallback). */
const emojiDisplayName = (entry: EmojiEntry, language: Language): string =>
  emojiNameIn(entry.value, entry.es, entry.en, language);

const EMOJI_ENTRIES: EmojiEntry[] = EMOJI_CATALOG_ENTRIES.map(([value, es, en, group, search]) => {
  const localizedNames = emojiSearchNames(value);
  const searchText = `${value} ${es} ${en} ${search} ${localizedNames} ${codePointLabel(value)}`;
  return { value, es, en, group: group as EmojiGroup, search, normalizedSearch: normalizeSearch(searchText) };
});
const EMOJI_BY_VALUE = new Map(EMOJI_ENTRIES.map(entry => [entry.value, entry]));

/** Exported for the test that pins the collapse: the grid data is not otherwise observable. */
export const __emojiToneGrouping = { groupToneVariants, expandToneVariants, entries: EMOJI_ENTRIES };
let compatibleEntriesPromise: Promise<EmojiEntry[]> | null = null;
let compatibleEntriesCache: EmojiEntry[] | null = null;

function loadCompatibleEntries() {
  if (!compatibleEntriesPromise) {
    compatibleEntriesPromise = filterSupportedEmojis(EMOJI_ENTRIES.map(entry => entry.value))
      .then(supported => {
        // Group after filtering: a family keeps only the variants this device
        // can actually render, and an unsupported base leaves its variants
        // standing on their own instead of making the family unreachable.
        compatibleEntriesCache = groupToneVariants(EMOJI_ENTRIES.filter(entry => supported.has(entry.value)));
        return compatibleEntriesCache;
      })
      .catch(error => { compatibleEntriesPromise = null; throw error; });
  }
  return compatibleEntriesPromise;
}
const RECENT_STORAGE_KEY = 'cybernotes-emoji-picker-recents-v1';
const VIEW_SESSION_KEY = 'cybernotes-emoji-picker-view-v1';
const TONES_SESSION_KEY = 'cybernotes-emoji-picker-tones-v1';
const EMOJI_FILTERS = new Set<EmojiFilter>(['all', 'recent', ...EMOJI_GROUPS.map(group => group.id)]);

function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
}

function codePointLabel(value: string): string {
  return Array.from(value)
    .map(character => `U+${(character.codePointAt(0) || 0).toString(16).toUpperCase().padStart(4, '0')}`)
    .join(' · ');
}

function readViewState(): { category: EmojiFilter; scrollTop: Partial<Record<EmojiFilter, number>> } {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(VIEW_SESSION_KEY) || 'null');
    if (!stored || typeof stored !== 'object') return { category: 'all', scrollTop: {} };
    const state = stored as { category?: unknown; scrollTop?: unknown };
    const scrollTop: Partial<Record<EmojiFilter, number>> = {};
    if (state.scrollTop && typeof state.scrollTop === 'object') {
      for (const [filter, value] of Object.entries(state.scrollTop)) {
        const parsedFilter: EmojiFilter = filter === 'all' || filter === 'recent' ? filter : Number(filter) as EmojiGroup;
        if (EMOJI_FILTERS.has(parsedFilter) && typeof value === 'number' && Number.isFinite(value) && value >= 0) {
          scrollTop[parsedFilter] = value;
        }
      }
    }
    return { category: EMOJI_FILTERS.has(state.category as EmojiFilter) ? state.category as EmojiFilter : 'all', scrollTop };
  } catch {
    return { category: 'all', scrollTop: {} };
  }
}

export default function EmojiPickerModal({ editor, language, uiScale, onClose }: {
  editor: Editor;
  language: Language;
  uiScale: number;
  onClose: () => void;
}) {
  const searchRef = useRef<HTMLInputElement | null>(null);
  const nextQueueId = useRef(0);
  const focusGridRef = useRef(false);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const ensureActiveVisibleRef = useRef(false);
  const insertionRangeRef = useRef({ from: editor.state.selection.from, to: editor.state.selection.to });
  const [initialViewState] = useState(readViewState);
  const scrollTopRef = useRef(initialViewState.scrollTop);
  const [query, setQuery] = useState('');
  const searchMenu = useInputContextMenu(language);
  const [compatibleEntries, setCompatibleEntries] = useState<EmojiEntry[] | null>(() => compatibleEntriesCache);
  const [compatibilityError, setCompatibilityError] = useState(false);
  const [category, setCategory] = useState<EmojiFilter>(initialViewState.category);
  const [activeIndex, setActiveIndex] = useState(0);
  const [gridMetrics, setGridMetrics] = useState({ columns: 8, rowStep: 57, rowGap: 5, viewportHeight: 0, scrollTop: 0 });
  const gridMetricsRef = useRef(gridMetrics);
  gridMetricsRef.current = gridMetrics;
  const [selected, setSelected] = useState<EmojiEntry | null>(null);
  const [multiSelect, setMultiSelect] = useState(false);
  const [showTones, setShowTones] = useState(() => {
    try { return sessionStorage.getItem(TONES_SESSION_KEY) === 'true'; } catch { return false; }
  });
  const [batchEntries, setBatchEntries] = useState<QueuedEmoji[]>([]);
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(RECENT_STORAGE_KEY) || '[]');
      return Array.isArray(stored) ? stored.filter((value): value is string => typeof value === 'string').slice(0, 32) : [];
    } catch {
      return [];
    }
  });
  const persistViewState = useCallback((nextCategory: EmojiFilter, nextScrollTop: Partial<Record<EmojiFilter, number>>) => {
    try { sessionStorage.setItem(VIEW_SESSION_KEY, JSON.stringify({ category: nextCategory, scrollTop: nextScrollTop })); } catch { /* session storage opcional */ }
  }, []);

  const compatibleValues = useMemo(() => new Set(compatibleEntries?.map(entry => entry.value)), [compatibleEntries]);
  const filteredEntries = useMemo(() => {
    const source = category === 'recent'
      ? recentEmojis.filter(value => compatibleValues.has(value)).map(value => EMOJI_BY_VALUE.get(value)).filter((entry): entry is EmojiEntry => Boolean(entry))
      : (compatibleEntries || []).filter(entry => category === 'all' || entry.group === category);
    const normalizedQuery = normalizeSearch(query.trim());
    const matched = normalizedQuery
      ? source.filter(entry => entry.normalizedSearch.includes(normalizedQuery))
      : source;
    // Search always reaches the tone variants: hiding a row from the browse grid
    // must not make `thumbs up dark skin tone` unfindable. Only the unfiltered
    // subject grid is collapsed, and the toggle reveals the rest.
    return showTones || normalizedQuery ? expandToneVariants(matched) : matched;
  }, [category, query, recentEmojis, compatibleEntries, compatibleValues, showTones]);

  const rememberEmojis = useCallback((entries: readonly EmojiEntry[]) => {
    const next = entries.reduce((recent, entry) => [entry.value, ...recent.filter(value => value !== entry.value)], recentEmojis).slice(0, 32);
    // Persist before onClose unmounts the modal. React may discard pending
    // state updaters during that unmount, so storage writes must happen here.
    try { localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next)); } catch { /* storage opcional */ }
    setRecentEmojis(next);
  }, [recentEmojis]);

  const close = useCallback(() => {
    if (!query && gridRef.current) scrollTopRef.current[category] = gridRef.current.scrollTop;
    persistViewState(category, scrollTopRef.current);
    onClose();
    requestAnimationFrame(() => { if (!editor.isDestroyed) editor.commands.focus(); });
  }, [category, editor, onClose, persistViewState, query]);

  const insertText = useCallback((text: string) => {
    if (editor.isDestroyed) return false;
    const maxPos = editor.state.doc.content.size;
    const from = Math.max(0, Math.min(insertionRangeRef.current.from, maxPos));
    const to = Math.max(from, Math.min(insertionRangeRef.current.to, maxPos));
    const inserted = editor.chain().focus().setTextSelection({ from, to }).insertContent({ type: 'text', text }).run();
    if (!inserted) return false;
    const cursor = editor.state.selection.from;
    insertionRangeRef.current = { from: cursor, to: cursor };
    return true;
  }, [editor]);

  const insertEntries = useCallback((entries: readonly EmojiEntry[]) => {
    if (!entries.length || !insertText(entries.map(entry => entry.value).join(''))) return;
    rememberEmojis(entries);
    close();
  }, [close, insertText, rememberEmojis]);

  const appendBatchEmoji = useCallback((entry: EmojiEntry) => {
    const queued = { ...entry, queueId: nextQueueId.current++ };
    setBatchEntries(current => [...current, queued]);
  }, []);

  const confirmInsertion = useCallback(() => {
    if (multiSelect) insertEntries(batchEntries);
    else if (selected) insertEntries([selected]);
  }, [batchEntries, insertEntries, multiSelect, selected]);

  useEffect(() => { searchRef.current?.focus(); }, []);
  useEffect(() => {
    let mounted = true;
    loadCompatibleEntries().then(entries => { if (mounted) setCompatibleEntries(entries); }).catch(error => {
      logError('Could not check native emoji support:', error);
      if (mounted) setCompatibilityError(true);
    });
    return () => { mounted = false; };
  }, []);
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const updateMetrics = () => {
      const styles = window.getComputedStyle(grid);
      const scale = Number.parseFloat(styles.getPropertyValue('--ui-scale')) || 1;
      const rowHeight = 52 * scale;
      const rowGap = 5 * scale;
      const horizontalPadding = (Number.parseFloat(styles.paddingLeft) || 0) + (Number.parseFloat(styles.paddingRight) || 0);
      const contentWidth = Math.max(1, grid.clientWidth - horizontalPadding);
      const columns = Math.max(1, Math.floor((contentWidth + rowGap) / (50 * scale + rowGap)));
      setGridMetrics(current => ({ ...current, columns, rowGap, rowStep: rowHeight + rowGap, viewportHeight: grid.clientHeight }));
    };
    updateMetrics();
    const observer = new ResizeObserver(updateMetrics);
    observer.observe(grid);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (gridRef.current) {
      const scrollTop = query ? 0 : scrollTopRef.current[category] || 0;
      gridRef.current.scrollTop = scrollTop;
      setGridMetrics(current => ({ ...current, scrollTop }));
    }
  }, [category, query]);
  useEffect(() => {
    if (!ensureActiveVisibleRef.current) return;
    ensureActiveVisibleRef.current = false;
    if (filteredEntries.length === 0) return;
    const metrics = gridMetricsRef.current;
    const firstVisibleRow = Math.max(0, Math.floor(Math.max(0, metrics.scrollTop - 3) / metrics.rowStep) - 2);
    const lastVisibleRow = Math.ceil((metrics.scrollTop + metrics.viewportHeight) / metrics.rowStep) + 2;
    const row = Math.floor(activeIndex / metrics.columns);
    if (row < firstVisibleRow || row >= lastVisibleRow) {
      const top = row * metrics.rowStep;
      if (gridRef.current) gridRef.current.scrollTop = top;
      setGridMetrics(current => ({ ...current, scrollTop: top }));
      return;
    }
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-emoji-index="${Math.min(activeIndex, filteredEntries.length - 1)}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex, filteredEntries.length]);

  const activeEntry = filteredEntries.length > 0 ? filteredEntries[Math.min(activeIndex, filteredEntries.length - 1)] : null;
  const previewEntry = selected || activeEntry;
  const totalRows = Math.ceil(filteredEntries.length / gridMetrics.columns);
  const firstVisibleRow = Math.max(0, Math.floor(Math.max(0, gridMetrics.scrollTop - 3) / gridMetrics.rowStep) - 2);
  const lastVisibleRow = Math.min(totalRows, Math.ceil((gridMetrics.scrollTop + gridMetrics.viewportHeight) / gridMetrics.rowStep) + 2);
  const visibleEntries = filteredEntries.slice(firstVisibleRow * gridMetrics.columns, lastVisibleRow * gridMetrics.columns);
  useModalKeys({ enabled: true, onEsc: close, onEnter: confirmInsertion });
  useDialogFocusTrap({ initialFocus: true });
  useEffect(() => {
    if (!focusGridRef.current) return;
    const button = gridRef.current?.querySelector<HTMLButtonElement>(`[data-emoji-index="${activeIndex}"]`);
    if (button) {
      focusGridRef.current = false;
      button.focus({ preventScroll: true });
    }
  }, [activeIndex, gridMetrics.scrollTop, filteredEntries]);

  const moveGridCursor = (index: number) => {
    const next = ((index % filteredEntries.length) + filteredEntries.length) % filteredEntries.length;
    ensureActiveVisibleRef.current = true;
    focusGridRef.current = true;
    setActiveIndex(next);
    if (!multiSelect) setSelected(filteredEntries[next]);
    const button = gridRef.current?.querySelector<HTMLButtonElement>(`[data-emoji-index="${next}"]`);
    if (button) {
      focusGridRef.current = false;
      button.focus({ preventScroll: true });
    }
  };

  const filterList: EmojiFilter[] = ['all', 'recent', ...EMOJI_GROUPS.map(group => group.id)];
  const filterLabel = (filter: EmojiFilter) => filter === 'all'
    ? (TRANSLATIONS[language].emojiPicker.all)
    : filter === 'recent'
      ? (TRANSLATIONS[language].noteList.recent)
      : TRANSLATIONS[language].emojiPicker.groups[EMOJI_GROUPS.find(group => group.id === filter)!.label];

  const handleSearchKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && filteredEntries.length > 0) {
      event.preventDefault();
      moveGridCursor(activeIndex + (event.key === 'ArrowDown' ? 1 : -1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      if (multiSelect) confirmInsertion();
      else if (activeEntry && (selected || query.trim())) insertEntries([activeEntry]);
    }
  };

  const handleGridKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.nativeEvent.isComposing) return;
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -gridMetrics.columns, ArrowDown: gridMetrics.columns };
    if (event.key in steps) {
      event.preventDefault();
      moveGridCursor(index + steps[event.key]);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      if (multiSelect) confirmInsertion();
      else insertEntries([filteredEntries[index]]);
    }
  };

  return createPortal(
    <motion.div
      className="modal-overlay character-map-overlay emoji-picker-overlay"
      data-leave-guard="modal"
      style={{ ...modalOverlayStyle, zIndex: zVar('picker-modal'), '--ui-scale': uiScale.toString(), '--font-emoji': EMOJI_FONT_FAMILY } as CSSProperties}
      initial={modalOverlayMotion.initial}
      animate={modalOverlayMotion.animate}
      exit={modalOverlayMotion.exit}
      onMouseDown={event => { if (event.target === event.currentTarget) close(); }}
    >
      <motion.div
        className="modal character-map-modal emoji-picker-modal"
        role="dialog"
        aria-modal="true"
        aria-label={TRANSLATIONS[language].emojiPicker.emojiPicker}
        style={{ width: 'min(calc(900px * var(--ui-scale, 1)), calc(100vw - 24px))', height: 'min(calc(740px * var(--ui-scale, 1)), calc(100vh - 24px))', maxWidth: 'calc(100vw - 24px)', maxHeight: 'calc(100vh - 24px)' }}
        initial={modalCardMotion.initial}
        animate={modalCardMotion.animate}
        exit={modalCardMotion.exit}
        onMouseDown={event => event.stopPropagation()}
      >
        <div className="modal-header character-map-header">
          <span className="character-map-title-icon"><Smile size={19} aria-hidden="true" /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2>{TRANSLATIONS[language].emojiPicker.emojiPicker}</h2>
            <p>{compatibleEntries
              ? `${compatibleEntries.length.toLocaleString(language)} emojis`
              : (TRANSLATIONS[language].emojiPicker.emojisAvailableOnThisDevice)}</p>
          </div>
          <button type="button" className="btn-icon" onClick={close} aria-label={TRANSLATIONS[language].emojiPicker.closeEmojiPicker}><X size={16} /></button>
        </div>

        <div className="modal-body character-map-body picker-body">
          <div className="picker-search-row">
            <div className="search-field character-map-search" role="search">
              <Search size={16} className="search-icon" aria-hidden="true" />
              <input
                ref={searchRef}
                value={query}
                onChange={event => { focusGridRef.current = false; ensureActiveVisibleRef.current = false; setQuery(event.target.value); setActiveIndex(0); setSelected(null); }}
                onKeyDown={handleSearchKeyDown}
                placeholder={TRANSLATIONS[language].emojiPicker.searchEmojiNameOrKeyword}
                aria-label={TRANSLATIONS[language].emojiPicker.searchEmojis}
                onContextMenu={searchMenu.onContextMenu}
                autoComplete="off"
                spellCheck={false}
              />
              {query && <button type="button" className="character-map-clear-search" onMouseDown={event => event.preventDefault()} onClick={() => { setQuery(''); setActiveIndex(0); }} aria-label={TRANSLATIONS[language].characterMap.clearSearch}>×</button>}
              <span className="search-underline" aria-hidden="true" />
            </div>
            <PickerModeButton language={language} active={multiSelect} count={batchEntries.length} onToggle={() => setMultiSelect(value => !value)} />
            {searchMenu.menu}
            <button
              type="button"
              className={`picker-tones${showTones ? ' is-active' : ''}`}
              aria-pressed={showTones}
              title={TRANSLATIONS[language].emojiPicker.skinTones}
              onClick={() => {
                setShowTones(value => {
                  try { sessionStorage.setItem(TONES_SESSION_KEY, String(!value)); } catch { /* session storage opcional */ }
                  return !value;
                });
                setActiveIndex(0);
                setSelected(null);
              }}
            >
              <Hand size={15} aria-hidden="true" />
              <span>{TRANSLATIONS[language].emojiPicker.skinTones}</span>
            </button>
          </div>

          <p className="picker-instructions">{multiSelect
            ? (TRANSLATIONS[language].characterMap.clickOrSpaceAddsToTheTrayEnter)
            : (TRANSLATIONS[language].emojiPicker.selectAnEmojiEnterOrDoubleClickInserts)}</p>

          <div className="character-map-browser emoji-picker-browser">
            <div className="character-map-categories" role="tablist" aria-label={TRANSLATIONS[language].emojiPicker.emojiCategories}>
              {filterList.map(filter => (
                <button
                  key={filter}
                  type="button"
                  role="tab"
                  aria-selected={category === filter}
                  className={category === filter ? 'is-active' : ''}
                  onClick={() => {
                    if (!query && gridRef.current) scrollTopRef.current[category] = gridRef.current.scrollTop;
                    focusGridRef.current = false;
                    ensureActiveVisibleRef.current = false;
                    setCategory(filter);
                    setSelected(null);
                    setActiveIndex(0);
                    persistViewState(filter, scrollTopRef.current);
                  }}
                >{filterLabel(filter)}</button>
              ))}
            </div>

            <div
              ref={gridRef}
              className="character-map-grid emoji-picker-grid"
              role="group"
              aria-label={TRANSLATIONS[language].emojiPicker.availableEmojis}
              onScroll={event => {
                const scrollTop = event.currentTarget.scrollTop;
                if (!query) scrollTopRef.current[category] = scrollTop;
                setGridMetrics(current => current.scrollTop === scrollTop ? current : { ...current, scrollTop });
              }}
            >
              {compatibleEntries === null ? (
                <div className="emoji-picker-compatibility" role={compatibilityError ? 'alert' : 'status'}>
                  {compatibilityError
                    ? (TRANSLATIONS[language].emojiPicker.couldNotCheckEmojiCompatibility)
                    : (TRANSLATIONS[language].emojiPicker.checkingEmojiCompatibility)}
                </div>
              ) : filteredEntries.length > 0 ? (
                <div className="emoji-picker-grid-extent" style={{ height: totalRows * gridMetrics.rowStep }}>
                  <div
                    className="emoji-picker-grid-window"
                    style={{
                      top: firstVisibleRow * gridMetrics.rowStep,
                      gridTemplateColumns: `repeat(${gridMetrics.columns}, minmax(0, 1fr))`,
                      gridAutoRows: `${gridMetrics.rowStep - gridMetrics.rowGap}px`,
                      gap: gridMetrics.rowGap,
                    }}
                  >
                    {visibleEntries.map((entry, localIndex) => {
                      const index = firstVisibleRow * gridMetrics.columns + localIndex;
                      return (
                        <button
                          key={entry.value}
                          type="button"
                          data-emoji-index={index}
                          aria-label={`${entry.value}, ${emojiDisplayName(entry, language)}`}
                          aria-current={activeIndex === index ? 'true' : undefined}
                          aria-pressed={multiSelect ? batchEntries.some(staged => staged.value === entry.value) : selected?.value === entry.value}
                          tabIndex={activeIndex === index ? 0 : -1}
                          className={`${activeIndex === index && (query || selected) ? 'is-current' : ''}${!multiSelect && selected?.value === entry.value ? ' is-selected' : ''}${multiSelect && batchEntries.some(staged => staged.value === entry.value) ? ' is-batch-selected' : ''}`}
                          onMouseDown={event => event.preventDefault()}
                          onFocus={() => { setActiveIndex(index); if (!multiSelect) setSelected(entry); }}
                          onKeyDown={event => handleGridKeyDown(event, index)}
                          onClick={() => {
                            setActiveIndex(index);
                            setSelected(entry);
                            if (multiSelect) appendBatchEmoji(entry);
                          }}
                          onDoubleClick={() => { if (!multiSelect) insertEntries([entry]); }}
                        ><NativeGlyph value={entry.value} fontFamily={EMOJI_FONT_FAMILY} className="emoji-picker-glyph" /></button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="character-map-empty">
                  {category === 'recent' && !query.trim()
                    ? (TRANSLATIONS[language].emojiPicker.emojisYouInsertWillAppearHere)
                    : (TRANSLATIONS[language].emojiPicker.noEmojisFound)}
                </div>
              )}
            </div>
          </div>

          {multiSelect ? (
            <PickerTray language={language} kind="emoji" entries={batchEntries} fontFamily={EMOJI_FONT_FAMILY}
              onReorder={(sourceId, targetId, after) => setBatchEntries(current => reorderPickerEntries(current, sourceId, targetId, after))}
              onRemove={queueId => setBatchEntries(current => current.filter(entry => entry.queueId !== queueId))}
              onClear={() => setBatchEntries([])} focusSearch={() => searchRef.current?.focus({ preventScroll: true })} />
          ) : (
            <div className="character-map-details" aria-live="polite">
              {previewEntry ? <>
                <span className="character-map-preview emoji-picker-preview"><NativeGlyph value={previewEntry.value} fontFamily={EMOJI_FONT_FAMILY} /></span>
                <span className="character-map-detail-copy"><strong>{emojiDisplayName(previewEntry, language)}</strong></span>
                {/* The grid shows one row per family, so the tones live here:
                    picking one swaps the preview, and Insert uses it. */}
                {previewEntry.toneVariants && previewEntry.toneVariants.length > 1 && (
                  <span className="emoji-tone-row" role="group" aria-label={TRANSLATIONS[language].emojiPicker.skinTones}>
                    {previewEntry.toneVariants.map(variant => (
                      <button
                        key={variant.value}
                        type="button"
                        className={`emoji-tone-chip${variant.value === previewEntry.value ? ' is-active' : ''}`}
                        aria-pressed={variant.value === previewEntry.value}
                        title={emojiDisplayName(variant, language)}
                        onClick={() => setSelected(variant)}
                        onDoubleClick={() => insertEntries([variant])}
                      ><NativeGlyph value={variant.value} fontFamily={EMOJI_FONT_FAMILY} /></button>
                    ))}
                  </span>
                )}
              </> : <span className="character-map-detail-hint">{TRANSLATIONS[language].emojiPicker.selectAnEmojiFromTheResults}</span>}
            </div>
          )}
        </div>

        <div className="modal-actions character-map-actions">
          <button type="button" className="modal-action-btn is-cancel" onClick={close}>{TRANSLATIONS[language].lockScreen.close}<KeyHint>Esc</KeyHint></button>
          <button type="button" className="modal-action-btn is-save" onClick={confirmInsertion} disabled={multiSelect ? !batchEntries.length : !selected}>
            {TRANSLATIONS[language].characterMap.insert}{multiSelect && batchEntries.length > 0 ? ` (${batchEntries.length})` : ''}
            <EnterGlyph />
          </button>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
