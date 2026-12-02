import en from './factoryNotes.en.json';
import es from './factoryNotes.es.json';
import de from './factoryNotes.de.json';
import fr from './factoryNotes.fr.json';
import it from './factoryNotes.it.json';
import pt from './factoryNotes.pt.json';

/**
 * Seeded notes for a new profile. Content is stored per language as plain data
 * so a new translation is one JSON file, and the seed code never branches on a
 * language code.
 */
export interface FactoryNoteText {
  title: string;
  preview: string;
  content: string;
}

export interface FactoryNoteSeed extends FactoryNoteText {
  id: string;
  folderId: string | null;
  pinned: number;
  floating?: boolean;
}

const CATALOGS: Record<string, Record<string, FactoryNoteText>> = { en, es, de, fr, it, pt };

/** Seeded notes for a language, falling back to the default catalog. */
export function factoryNoteTexts(language: string): Record<string, FactoryNoteText> {
  return CATALOGS[language] ?? CATALOGS.en;
}
