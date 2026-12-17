import { useMemo, useState, type MouseEvent } from 'react';
import { Keyboard, Search, X } from 'lucide-react';
import { Language, TRANSLATIONS } from '../languages';
import { SHORTCUT_GROUPS } from '../shortcuts';
import { EscHint, useDialogFocusTrap, useModalKeys } from './ModalActions';
import { useInputContextMenu } from '../hooks/useInputContextMenu';

interface Props {
  language: Language;
  onClose: () => void;
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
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

  const filteredGroups = useMemo(() => {
    const needle = normalize(query.trim());
    return SHORTCUT_GROUPS.map(group => {
      const entries = group.entries.filter(entry => {
        if (!needle) return true;
        const label = labels[entry.id] ?? '';
        return normalize(label).includes(needle) || normalize(entry.chord).includes(needle);
      });
      return { id: group.id, label: groupLabels[group.id] ?? group.id, entries };
    }).filter(group => group.entries.length > 0);
  }, [query, labels, groupLabels]);

  const stopOverlay = (event: MouseEvent) => event.stopPropagation();

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal shortcuts-modal"
        role="dialog"
        aria-modal="true"
        aria-label={copy.title}
        onClick={stopOverlay}
      >
        <div className="modal-header shortcuts-header">
          <span className="shortcuts-title-icon" aria-hidden="true"><Keyboard size={18} /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2>{copy.title}</h2>
            <p>{copy.subtitle}</p>
          </div>
          <button type="button" className="btn-icon shortcuts-close" onClick={onClose} aria-label={copy.close}>
            <EscHint />
          </button>
        </div>

        <div className="shortcuts-body">
          <div className="shortcuts-search" role="search">
            <Search size={15} aria-hidden="true" />
            <input
              autoFocus
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder={copy.searchPlaceholder}
              aria-label={copy.searchLabel}
              onContextMenu={searchMenu.onContextMenu}
              autoComplete="off"
              spellCheck={false}
            />
            {query && (
              <button type="button" className="shortcuts-clear" onClick={() => setQuery('')} aria-label={copy.close}>
                <X size={13} />
              </button>
            )}
          </div>

          <div className="shortcuts-list">
            {filteredGroups.length === 0 ? (
              <div className="shortcuts-empty">{copy.noResults}</div>
            ) : (
              filteredGroups.map(group => (
                <section key={group.id} className="shortcuts-group" aria-label={group.label}>
                  <h3 className="shortcuts-group-title">{group.label}</h3>
                  {group.entries.map(entry => (
                    <div key={entry.id} className="shortcuts-row">
                      <span className="shortcuts-label">{labels[entry.id] ?? entry.id}</span>
                      <span className="shortcuts-keys" aria-label={entry.chord}>
                        {entry.chord.split('+').map((part, index) => (
                          <span key={`${part}-${index}`} className="shortcuts-key-part">
                            {index > 0 && <span className="shortcuts-plus" aria-hidden="true">+</span>}
                            <kbd className="modal-key shortcuts-key">{part}</kbd>
                          </span>
                        ))}
                      </span>
                    </div>
                  ))}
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
