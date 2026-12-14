import { useEffect, useState } from 'react';
import { History, RotateCcw, X } from 'lucide-react';
import { Language, TRANSLATIONS, fill, intlLocale } from '../languages';
import type { Note, NoteRevision, NoteRevisionMeta } from '../types';
import { useModalKeys, useDialogFocusTrap } from './ModalActions';
import Tooltip from './Tooltip';

interface Props {
  note: Note;
  language: Language;
  onClose: () => void;
  onRestore: (revision: NoteRevision) => void;
}

function excerptOf(html: string, max = 1500): string {
  try {
    const tmp = document.createElement('div');
    tmp.innerHTML = html || '';
    return ((tmp.textContent || '').replace(/\s+/g, ' ').trim()).slice(0, max);
  } catch {
    return '';
  }
}

function formatWhen(iso: string, language: Language): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const locale = intlLocale(language);
  return d.toLocaleString(locale, {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

/**
 * Historial de versiones de una nota (fase 1): lista de snapshots locales
 * con vista previa de texto y restauración. Restaurar deja a salvo la
 * versión actual antes de sobrescribir.
 */
export default function VersionHistoryModal({ note, language, onClose, onRestore }: Props) {
  const [items, setItems] = useState<NoteRevisionMeta[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [preview, setPreview] = useState<NoteRevision | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  useModalKeys({ enabled: true, onEsc: onClose });
  useDialogFocusTrap({ initialFocus: true });

  useEffect(() => {
    let cancelled = false;
    setItems(null);
    setFailed(false);
    setSelectedId(null);
    setPreview(null);
    window.cyberNotesAPI
      ?.listRevisions(note.id)
      .then((res) => {
        if (cancelled) return;
        if (res?.ok && Array.isArray(res.revisions)) setItems(res.revisions);
        else setFailed(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [note.id]);

  const selectRevision = (id: number) => {
    setSelectedId(id);
    setPreview(null);
    setPreviewLoading(true);
    window.cyberNotesAPI
      ?.getRevision(id)
      .then((res) => {
        if (res?.ok && res.revision) setPreview(res.revision);
      })
      .catch(() => {})
      .finally(() => setPreviewLoading(false));
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={TRANSLATIONS[language].versionHistory.versionHistory}
        style={{ width: 640 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <History size={15} style={{ color: 'var(--accent)' }} />
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>
              {TRANSLATIONS[language].versionHistory.versionHistory}
            </h2>
          </div>
          <Tooltip label={TRANSLATIONS[language].lockScreen.close} placement="bottom">
            <button type="button" className="settings-header-close" onClick={onClose} aria-label={TRANSLATIONS[language].lockScreen.close}>
              <X size={15} />
            </button>
          </Tooltip>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
          {items === null && !failed && (
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', textAlign: 'center', padding: '18px 0' }}>
              {TRANSLATIONS[language].versionHistory.loadingVersions}
            </p>
          )}
          {failed && (
            <p style={{ margin: 0, fontSize: 13, color: 'var(--danger)', textAlign: 'center', padding: '18px 0' }}>
              {TRANSLATIONS[language].versionHistory.couldNotReadHistory}
            </p>
          )}
          {items !== null && !failed && items.length === 0 && (
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', textAlign: 'center', padding: '18px 0', lineHeight: 1.5 }}>
              {TRANSLATIONS[language].versionHistory.noVersionsYetTheySaveAutomaticallyWhileEditing}
            </p>
          )}
          {items !== null && !failed && items.length > 0 && (
            <div style={{ display: 'flex', gap: 10, minHeight: 0 }}>
              <div style={{ width: 210, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 4, overflowY: 'auto', maxHeight: 320 }}>
                {items.map((item) => {
                  const isCurrent = selectedId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectRevision(item.id)}
                      style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2,
                        padding: '8px 10px', borderRadius: 8, cursor: 'pointer', textAlign: 'left',
                        border: isCurrent ? '1px solid var(--accent)' : '1px solid var(--border)',
                        background: isCurrent ? 'var(--accent-dim)' : 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <span style={{ fontSize: 12, fontWeight: 700 }}>
                        {formatWhen(item.created_at, language)}
                      </span>
                      <span style={{
                        fontSize: 11, color: 'var(--text-secondary)',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%',
                      }}>
                        {(item.title || (TRANSLATIONS[language].main.untitled))}
                        {' · '}
                        {item.words === 1
                          ? (TRANSLATIONS[language].main.n1Word)
                          : (fill(TRANSLATIONS[language].editor.wordCount, { words: item.words }))}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div style={{
                flex: 1, minWidth: 0, border: '1px solid var(--border)', borderRadius: 8,
                background: 'var(--inset-bg, rgba(0, 0, 0, 0.25))', padding: '10px 12px',
                display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto', maxHeight: 320,
              }}>
                {previewLoading && (
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
                    {TRANSLATIONS[language].editor.loadingPreview}
                  </p>
                )}
                {!previewLoading && !preview && (
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
                    {TRANSLATIONS[language].versionHistory.pickAVersionToPreviewIt}
                  </p>
                )}
                {!previewLoading && preview && (
                  <>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
                      {preview.title || (TRANSLATIONS[language].main.untitled)}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {formatWhen(preview.created_at, language)}
                    </div>
                    <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                      {excerptOf(preview.content) || (TRANSLATIONS[language].main.empty)}
                    </p>
                    <div>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => onRestore(preview)}
                        style={{ gap: 6, fontSize: 12 }}
                      >
                        <RotateCcw size={13} />
                        {TRANSLATIONS[language].versionHistory.restoreThisVersion}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
