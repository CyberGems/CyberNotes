import { useId } from 'react';
import { FileText, PanelLeft, Plus } from 'lucide-react';
import { Language, TRANSLATIONS } from '../languages';

export default function EditorEmptyState({ language, onCreateNote, onShowNotes }: { language: Language; onCreateNote?: () => void; onShowNotes?: () => void }) {
  const isEs = language === 'es';
  const titleId = useId();
  return (
    <section className="editor-empty-state" aria-labelledby={titleId}>
      <div className="editor-empty-content">
        <div className="editor-empty-art" aria-hidden="true">
          <span className="editor-empty-sheet is-back" />
          <span className="editor-empty-sheet is-front"><FileText size={34} strokeWidth={1.25} /></span>
        </div>
        <span className="editor-empty-eyebrow">{TRANSLATIONS[language].emptyState.yOURWRITINGSPACE}</span>
        <h1 id={titleId}>{TRANSLATIONS[language].emptyState.noNoteSelected}</h1>
        <p>{TRANSLATIONS[language].emptyState.chooseANoteFromTheListOrYour}</p>
        <div className="editor-empty-actions">
        {onCreateNote && <button type="button" className="btn btn-primary editor-empty-create" onClick={onCreateNote}>
          <Plus size={15} aria-hidden="true" />
          {TRANSLATIONS[language].emptyState.newNote}
          <kbd>Ctrl+N</kbd>
        </button>}
        {onShowNotes && <button type="button" className="btn btn-ghost" onClick={onShowNotes}>
          <PanelLeft size={15} aria-hidden="true" /> {TRANSLATIONS[language].emptyState.browseNotes}
        </button>}
        </div>
      </div>
    </section>
  );
}
