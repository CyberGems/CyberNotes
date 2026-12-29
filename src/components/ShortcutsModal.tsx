import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { AlertTriangle, Check, Copy, Keyboard, RotateCcw, Search, X } from 'lucide-react';
import { fill, Language, TRANSLATIONS } from '../languages';
import {
  findShortcutConflict,
  GLOBAL_SHORTCUT_DEFAULTS,
  GLOBAL_SHORTCUT_SETTINGS,
  isGlobalShortcutId,
  SHORTCUT_GROUPS,
  type GlobalShortcutId,
  type ShortcutEntry,
  type ShortcutGroupId,
} from '../shortcuts';
import { useDialogFocusTrap, useModalKeys } from './ModalActions';
import { useInputContextMenu } from '../hooks/useInputContextMenu';

interface Props {
  language: Language;
  onClose: () => void;
}

type GroupFilter = ShortcutGroupId | 'all' | 'custom';

interface MatchSegment {
  text: string;
  match: boolean;
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** Splits `text` into plain and matching segments for an accent-insensitive needle. */
function highlightSegments(text: string, needle: string): MatchSegment[] {
  if (!needle) return [{ text, match: false }];
  let normalized = '';
  const indexMap: number[] = [];
  for (let index = 0; index < text.length; index += 1) {
    const chunk = normalize(text[index]);
    for (let offset = 0; offset < chunk.length; offset += 1) {
      normalized += chunk[offset];
      indexMap.push(index);
    }
  }
  const segments: MatchSegment[] = [];
  let cursor = 0;
  let found = normalized.indexOf(needle, cursor);
  while (found !== -1) {
    const start = indexMap[found];
    const end = indexMap[found + needle.length - 1] + 1;
    if (start > cursor) segments.push({ text: text.slice(cursor, start), match: false });
    segments.push({ text: text.slice(start, end), match: true });
    cursor = end;
    found = normalized.indexOf(needle, found + needle.length);
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), match: false });
  return segments;
}

function Highlighted({ text, needle }: { text: string; needle: string }) {
  if (!needle) return <>{text}</>;
  return (
    <>
      {highlightSegments(text, needle).map((segment, index) =>
        segment.match
          ? <mark key={index} className="shortcuts-match">{segment.text}</mark>
          : <span key={index}>{segment.text}</span>
      )}
    </>
  );
}

function currentChord(entry: ShortcutEntry, hotkeys: Record<GlobalShortcutId, string>): string {
  return isGlobalShortcutId(entry.id) ? hotkeys[entry.id] : entry.chord;
}

function isCustomized(entry: ShortcutEntry, hotkeys: Record<GlobalShortcutId, string>): boolean {
  return isGlobalShortcutId(entry.id) && hotkeys[entry.id] !== GLOBAL_SHORTCUT_DEFAULTS[entry.id];
}

async function readStoredHotkey(key: string, legacyKey: string, fallback: string): Promise<string> {
  const api = window.cyberNotesAPI;
  if (!api || typeof api.getSetting !== 'function') return fallback;
  try {
    const value = await api.getSetting(key);
    if (value !== null && value !== undefined) return value === 'disabled' ? '' : value;
    const legacy = await api.getSetting(legacyKey);
    return legacy === 'false' ? '' : fallback;
  } catch {
    return fallback;
  }
}

/** Searchable sheet listing the app shortcuts by group. */
export default function ShortcutsModal({ language, onClose }: Props) {
  useDialogFocusTrap({ initialFocus: true });
  useModalKeys({ enabled: true, onEsc: onClose });
  const t = TRANSLATIONS[language];
  const copy = t.shortcuts;
  const labels = copy.items as Record<string, string>;
  const groupLabels = copy.groups as Record<string, string>;
  const searchMenu = useInputContextMenu(language);
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [copyFeedback, setCopyFeedback] = useState<{ rowKey: string; state: 'copied' | 'failed' } | null>(null);
  const [resetFeedback, setResetFeedback] = useState<{ id: GlobalShortcutId; ok: boolean } | null>(null);
  const [globalHotkeys, setGlobalHotkeys] = useState<Record<GlobalShortcutId, string>>({
    toggleWindow: GLOBAL_SHORTCUT_DEFAULTS.toggleWindow,
    toggleSticky: GLOBAL_SHORTCUT_DEFAULTS.toggleSticky,
  });
  const listRef = useRef<HTMLDivElement>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const needle = normalize(query.trim());

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      readStoredHotkey('toggle_hotkey', 'toggle_hotkey_enabled', GLOBAL_SHORTCUT_DEFAULTS.toggleWindow),
      readStoredHotkey('sticky_toggle_hotkey', 'sticky_toggle_hotkey_enabled', GLOBAL_SHORTCUT_DEFAULTS.toggleSticky),
    ]).then(([toggleWindow, toggleSticky]) => {
      if (!cancelled) setGlobalHotkeys({ toggleWindow, toggleSticky });
    });
    return () => { cancelled = true; };
  }, []);

  const filteredGroups = useMemo(() => {
    return SHORTCUT_GROUPS.map(group => {
      const allowedByGroup = groupFilter === 'all'
        || (groupFilter === 'custom' ? group.id === 'global' : group.id === groupFilter);
      if (!allowedByGroup) {
        return { id: group.id, label: groupLabels[group.id] ?? group.id, entries: [] };
      }
      const entries = group.entries.filter(entry => {
        if (groupFilter === 'custom' && !isCustomized(entry, globalHotkeys)) return false;
        if (!needle) return true;
        const label = labels[entry.id] ?? '';
        const chord = currentChord(entry, globalHotkeys);
        return normalize(label).includes(needle)
          || normalize(chord).includes(needle)
          || normalize(copy.disabledShortcut).includes(needle);
      });
      return { id: group.id, label: groupLabels[group.id] ?? group.id, entries };
    }).filter(group => group.entries.length > 0);
  }, [needle, groupFilter, labels, groupLabels, globalHotkeys, copy.disabledShortcut]);

  const customizedCount = useMemo(
    () => SHORTCUT_GROUPS.reduce(
      (count, group) => count + group.entries.filter(entry => isCustomized(entry, globalHotkeys)).length,
      0
    ),
    [globalHotkeys]
  );

  const flatRows = useMemo(
    () => filteredGroups.flatMap(group => group.entries.map(entry => `${group.id}:${entry.id}`)),
    [filteredGroups]
  );
  const chordByRow = useMemo(
    () => new Map<string, string>(
      filteredGroups.flatMap(group => group.entries.map(entry => [`${group.id}:${entry.id}`, currentChord(entry, globalHotkeys)] as const))
    ),
    [filteredGroups, globalHotkeys]
  );
  const safeActive = activeIndex >= 0 && activeIndex < flatRows.length ? activeIndex : -1;

  useEffect(() => {
    if (safeActive < 0) return;
    const row = listRef.current?.querySelector<HTMLElement>('.shortcuts-row-active');
    row?.scrollIntoView?.({ block: 'nearest' });
  }, [safeActive]);

  useEffect(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
    if (resetTimer.current) clearTimeout(resetTimer.current);
  }, []);

  const writeClipboard = async (rowKey: string, text: string) => {
    let state: 'copied' | 'failed' = 'copied';
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      state = 'failed';
    }
    setCopyFeedback({ rowKey, state });
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopyFeedback(null), 1800);
  };

  const copyChord = async (rowKey: string, chord: string) => {
    if (!chord) return;
    await writeClipboard(rowKey, chord);
  };

  const copyAll = async () => {
    if (filteredGroups.length === 0) return;
    const lines: string[] = [copy.title, ''];
    for (const group of filteredGroups) {
      lines.push(group.label);
      for (const entry of group.entries) {
        const chord = currentChord(entry, globalHotkeys);
        lines.push(`${labels[entry.id] ?? entry.id}: ${chord || copy.disabledShortcut}`);
      }
      lines.push('');
    }
    await writeClipboard('__all__', lines.join('\n').trimEnd());
  };

  const resetShortcut = async (id: GlobalShortcutId) => {
    const api = window.cyberNotesAPI;
    const fallback = GLOBAL_SHORTCUT_DEFAULTS[id];
    const keys = GLOBAL_SHORTCUT_SETTINGS[id];
    let ok = true;
    if (!api || typeof api.setSetting !== 'function') {
      ok = false;
    } else {
      try {
        await api.setSetting(keys.valueKey, fallback);
        await api.setSetting(keys.enabledKey, 'true');
      } catch {
        ok = false;
      }
    }
    if (ok) setGlobalHotkeys(previous => ({ ...previous, [id]: fallback }));
    setResetFeedback({ id, ok });
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setResetFeedback(null), 1800);
  };

  const changeQuery = (value: string) => {
    setQuery(value);
    setActiveIndex(-1);
  };

  const changeGroup = (value: GroupFilter) => {
    setGroupFilter(value);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (flatRows.length === 0) return;
    if (event.key === 'Enter') {
      if (safeActive < 0) return;
      const rowKey = flatRows[safeActive];
      const chord = chordByRow.get(rowKey) ?? '';
      if (!chord) return;
      event.preventDefault();
      void copyChord(rowKey, chord);
      return;
    }
    let next: number;
    if (event.key === 'ArrowDown') {
      next = safeActive < 0 ? 0 : (safeActive + 1) % flatRows.length;
    } else if (event.key === 'ArrowUp') {
      next = safeActive < 0 ? flatRows.length - 1 : (safeActive - 1 + flatRows.length) % flatRows.length;
    } else {
      return;
    }
    event.preventDefault();
    setActiveIndex(next);
  };

  const stopOverlay = (event: MouseEvent) => event.stopPropagation();
  const emptyMessage = groupFilter === 'custom' && customizedCount === 0 ? copy.noCustomized : copy.noResults;
  const allFeedback = copyFeedback?.rowKey === '__all__' ? copyFeedback.state : null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal shortcuts-modal"
        role="dialog"
        aria-modal="true"
        aria-label={copy.title}
        onClick={stopOverlay}
        onKeyDown={handleKeyDown}
      >
        <div className="modal-header shortcuts-header">
          <span className="shortcuts-title-icon" aria-hidden="true"><Keyboard size={18} /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2>{copy.title}</h2>
            <p>{copy.subtitle}</p>
          </div>
          <button
            type="button"
            className={`shortcuts-copy-all${allFeedback ? ` is-${allFeedback}` : ''}`}
            onClick={() => { void copyAll(); }}
            disabled={filteredGroups.length === 0}
          >
            {allFeedback ? (
              <>
                {allFeedback === 'copied' ? <Check size={13} aria-hidden="true" /> : <X size={13} aria-hidden="true" />}
                {allFeedback === 'copied' ? t.copyable.copied : t.copyable.copyFailed}
              </>
            ) : (
              <>
                <Copy size={13} aria-hidden="true" />
                {copy.copyAll}
              </>
            )}
          </button>
          <button type="button" className="btn-icon shortcuts-close" onClick={onClose} aria-label={copy.close}>
            <X size={16} />
          </button>
        </div>

        <div className="shortcuts-body">
          <div className="search-field shortcuts-search" role="search">
            <Search size={15} className="search-icon" aria-hidden="true" />
            <input
              autoFocus
              value={query}
              onChange={event => changeQuery(event.target.value)}
              placeholder={copy.searchPlaceholder}
              aria-label={copy.searchLabel}
              onContextMenu={searchMenu.onContextMenu}
              autoComplete="off"
              spellCheck={false}
            />
            {query && (
              <button type="button" className="shortcuts-clear" onMouseDown={event => event.preventDefault()} onClick={() => changeQuery('')} aria-label={copy.close}>
                <X size={13} />
              </button>
            )}
            <span className="search-underline" aria-hidden="true" />
          </div>

          <div className="shortcuts-filters" role="group" aria-label={copy.filtersLabel}>
            <button
              type="button"
              className={`shortcuts-filter${groupFilter === 'all' ? ' is-active' : ''}`}
              aria-pressed={groupFilter === 'all'}
              onClick={() => changeGroup('all')}
            >
              {copy.filters.all}
            </button>
            <button
              type="button"
              className={`shortcuts-filter${groupFilter === 'custom' ? ' is-active' : ''}`}
              aria-pressed={groupFilter === 'custom'}
              onClick={() => changeGroup('custom')}
            >
              {copy.customizedFilter}{customizedCount > 0 ? ` (${customizedCount})` : ''}
            </button>
            {SHORTCUT_GROUPS.map(group => (
              <button
                key={group.id}
                type="button"
                className={`shortcuts-filter${groupFilter === group.id ? ' is-active' : ''}`}
                aria-pressed={groupFilter === group.id}
                onClick={() => changeGroup(group.id)}
              >
                {groupLabels[group.id] ?? group.id}
              </button>
            ))}
          </div>

          <div className="shortcuts-list" ref={listRef}>
            {filteredGroups.length === 0 ? (
              <div className="shortcuts-empty">{emptyMessage}</div>
            ) : (
              filteredGroups.map(group => (
                <section key={group.id} className="shortcuts-group" aria-label={group.label}>
                  <h3 className="shortcuts-group-title">{group.label}</h3>
                  {group.entries.map(entry => {
                    const rowKey = `${group.id}:${entry.id}`;
                    const active = safeActive >= 0 && flatRows[safeActive] === rowKey;
                    const feedback = copyFeedback?.rowKey === rowKey ? copyFeedback.state : null;
                    const chord = currentChord(entry, globalHotkeys);
                    const customized = isCustomized(entry, globalHotkeys);
                    const globalId = isGlobalShortcutId(entry.id) ? entry.id : null;
                    const disabled = globalId !== null && !chord;
                    const defaultChord = globalId ? GLOBAL_SHORTCUT_DEFAULTS[globalId] : '';
                    const conflict = globalId && chord ? findShortcutConflict(chord, entry.id, globalHotkeys) : null;
                    return (
                      <div
                        key={entry.id}
                        className={`shortcuts-row${active ? ' shortcuts-row-active' : ''}`}
                        data-active={active ? 'true' : undefined}
                      >
                        <button
                          type="button"
                          tabIndex={-1}
                          className="shortcuts-row-main"
                          onClick={() => {
                            setActiveIndex(flatRows.indexOf(rowKey));
                            void copyChord(rowKey, chord);
                          }}
                        >
                          <span className="shortcuts-label">
                            <span className="shortcuts-label-text">
                              <Highlighted text={labels[entry.id] ?? entry.id} needle={needle} />
                              {customized && <span className="shortcuts-badge">{copy.customized}</span>}
                            </span>
                            {customized && defaultChord && (
                              <span className="shortcuts-default-note">
                                {fill(copy.defaultChord, { chord: defaultChord })}
                              </span>
                            )}
                            {conflict && (
                              <span className="shortcuts-conflict">
                                <AlertTriangle size={11} aria-hidden="true" />
                                {fill(copy.conflict, {
                                  label: labels[conflict.entry.id] ?? conflict.entry.id,
                                  chord: conflict.chord,
                                })}
                              </span>
                            )}
                          </span>
                          <span className="shortcuts-keys" aria-label={chord || copy.disabledShortcut}>
                            {feedback ? (
                              <span className={`shortcuts-feedback is-${feedback}`}>
                                {feedback === 'copied' ? <Check size={12} aria-hidden="true" /> : <X size={12} aria-hidden="true" />}
                                {feedback === 'copied' ? t.copyable.copied : t.copyable.copyFailed}
                              </span>
                            ) : disabled ? (
                              <span className="shortcuts-disabled">{copy.disabledShortcut}</span>
                            ) : (
                              chord.split('+').map((part, index) => (
                                <span key={`${part}-${index}`} className="shortcuts-key-part">
                                  {index > 0 && <span className="shortcuts-plus" aria-hidden="true">+</span>}
                                  <kbd className="modal-key shortcuts-key">
                                    <Highlighted text={part} needle={needle} />
                                  </kbd>
                                </span>
                              ))
                            )}
                          </span>
                        </button>
                        {globalId && customized && (
                          <button
                            type="button"
                            className="shortcuts-reset"
                            onClick={() => { void resetShortcut(globalId); }}
                          >
                            <RotateCcw size={11} aria-hidden="true" />
                            {copy.resetShortcut}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </section>
              ))
            )}
          </div>
        </div>
        <span className="sr-only" role="status" aria-live="polite">
          {copyFeedback
            ? (copyFeedback.state === 'copied' ? t.copyable.copied : t.copyable.copyFailed)
            : resetFeedback
              ? (resetFeedback.ok ? copy.shortcutReset : copy.resetFailed)
              : ''}
        </span>
        {searchMenu.menu}
      </div>
    </div>
  );
}
