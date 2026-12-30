import { matchesNoteSearch, type SearchableNote } from './noteSearch';

export interface SearchableMetaNote extends SearchableNote {
  id: string;
}

export interface NoteContentRow {
  id: string;
  content?: string | null;
}

const DEFAULT_BATCH_SIZE = 25;

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

/**
 * Filters note metadata without pulling every HTML body into memory at once.
 * Title/preview matches are resolved from the metadata rows; content matches
 * are checked in small batches that yield to the event loop between reads.
 */
export async function runPagedNoteSearch<T extends SearchableMetaNote>(
  rows: readonly T[],
  foldedQuery: string,
  includeContent: boolean,
  fetchContents: (ids: string[]) => Promise<readonly NoteContentRow[]> | readonly NoteContentRow[],
  options: { batchSize?: number; yieldFn?: () => Promise<void> } = {},
): Promise<T[]> {
  if (!foldedQuery) return [...rows];

  const matchedIds = new Set<string>();
  const pendingContent: T[] = [];
  for (const row of rows) {
    if (matchesNoteSearch(row, foldedQuery, false)) {
      matchedIds.add(row.id);
    } else if (includeContent) {
      pendingContent.push(row);
    }
  }

  if (pendingContent.length > 0) {
    const batchSize = Math.max(1, Math.floor(options.batchSize ?? DEFAULT_BATCH_SIZE));
    const yieldFn = options.yieldFn ?? yieldToEventLoop;
    for (let offset = 0; offset < pendingContent.length; offset += batchSize) {
      const batch = pendingContent.slice(offset, offset + batchSize);
      const contents = await fetchContents(batch.map((row) => row.id));
      for (const item of contents) {
        if (matchesNoteSearch({ content: item.content }, foldedQuery, true)) {
          matchedIds.add(item.id);
        }
      }
      await yieldFn();
    }
  }

  return rows.filter((row) => matchedIds.has(row.id));
}
