/**
 * Accent- and case-insensitive note search helpers.
 *
 * SQLite's LIKE only folds ASCII case and never folds diacritics, so a note
 * titled "auditoría" was missed by "auditoria" or "AUDITORÍA". The main
 * process filters rows with these helpers instead of relying on LIKE.
 */

export interface SearchableNote {
  title?: string | null;
  preview?: string | null;
  content?: string | null;
}

/** Lowercases and strips diacritics so "Auditoría", "auditoria" and "AUDITORÍA" fold to the same text. */
export function foldSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ß/g, 'ss');
}

/**
 * True when the folded query appears in the title or preview, or in the
 * content when the query is long enough to search it (2+ trimmed chars).
 */
export function matchesNoteSearch(note: SearchableNote, foldedQuery: string, includeContent: boolean): boolean {
  if (!foldedQuery) return true;
  if (foldSearchText(note.title || '').includes(foldedQuery)) return true;
  if (foldSearchText(note.preview || '').includes(foldedQuery)) return true;
  return includeContent && foldSearchText(note.content || '').includes(foldedQuery);
}
