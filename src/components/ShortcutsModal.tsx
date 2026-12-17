import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { Keyboard, Search, X } from 'lucide-react';
import { Language, TRANSLATIONS } from '../languages';
import { SHORTCUT_GROUPS, type ShortcutGroupId } from '../shortcuts';
import { useDialogFocusTrap, useModalKeys } from './ModalActions';
import { useInputContextMenu } from '../hooks/useInputContextMenu';

interface Props {
  language: Language;
  onClose: () => void;
}

type GroupFilter = ShortcutGroupId | 'all';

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
  const listRef = useRef<HTMLDivElement>(null);

  const needle = normalize(query.trim());

  const filteredGroups = useMemo(() => {
    return SHORTCUT_GROUPS.map(group => {
      if (groupFilter !== 'all' && group.id !== groupFilter) {
        return { id: group.id, label: groupLabels[group.id] ?? group.id, entries: [] };
      }
      const entries = group.entries.filter(entry => {
        if (!needle) return true;
        const label = labels[entry.id] ?? '';
        return normalize(label).includes(needle) || normalize(entry.chord).includes(needle);
      });
      return { id: group.id, label: groupLabels[group.id] ?? group.id, entries };
    }).filter(group => group.entries.length > 0);
  }, [needle, groupFilter, labels, groupLabels]);

  const flatRows = useMemo(
    () => filteredGroups.flatMap(group => group.entries.map(entry => `${group.id}:${entry.id}`)),
    [filteredGroups]
  );
  const safeActive = activeIndex >= 0 && activeIndex < flatRows.length ? activeIndex : -1;

  useEffect(() => {
    if (safeActive < 0) return;
    const row = listRef.current?.querySelector<HTMLElement>('.shortcuts-row-active');
    row?.scrollIntoView?.({ block: 'nearest' });
  }, [safeActive]);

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
          <button type="button" className="btn-icon shortcuts-close" onClick={onClose} aria-label={copy.close}>
            <X size={16} />
          </button>
        </div>

        <div className="shortcuts-body">
          <div className="shortcuts-search" role="search">
            <Search size={15} aria-hidden="true" />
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
              <button type="button" className="shortcuts-clear" onClick={() => changeQuery('')} aria-label={copy.close}>
                <X size={13} />
              </button>
            )}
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
              <div className="shortcuts-empty">{copy.noResults}</div>
            ) : (
              filteredGroups.map(group => (
                <section key={group.id} className="shortcuts-group" aria-label={group.label}>
                  <h3 className="shortcuts-group-title">{group.label}</h3>
                  {group.entries.map(entry => {
                    const rowKey = `${group.id}:${entry.id}`;
                    const active = safeActive >= 0 && flatRows[safeActive] === rowKey;
                    return (
                      <div
                        key={entry.id}
                        className={`shortcuts-row${active ? ' shortcuts-row-active' : ''}`}
                        data-active={active ? 'true' : undefined}
                      >
                        <span className="shortcuts-label">
                          <Highlighted text={labels[entry.id] ?? entry.id} needle={needle} />
                        </span>
                        <span className="shortcuts-keys" aria-label={entry.chord}>
                          {entry.chord.split('+').map((part, index) => (
                            <span key={`${part}-${index}`} className="shortcuts-key-part">
                              {index > 0 && <span className="shortcuts-plus" aria-hidden="true">+</span>}
                              <kbd className="modal-key shortcuts-key">
                                <Highlighted text={part} needle={needle} />
                              </kbd>
                            </span>
                          ))}
                        </span>
                      </div>
                    );
                  })}
                </section>
              ))
            )}
          </div>
        </div>
        {searchMenu.menu}
      </div>
    </div>
  );
}
