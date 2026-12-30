import { describe, expect, it, vi } from 'vitest';
import { runPagedNoteSearch } from './noteSearchRunner';

describe('paged note search', () => {
  const rows = [
    { id: 'meta', title: 'Auditoría', preview: '', deleted_at: null },
    { id: 'body', title: 'Otra', preview: '', deleted_at: null },
    { id: 'none', title: 'Sin coincidencia', preview: 'tampoco', deleted_at: null },
    { id: 'body2', title: 'Más', preview: '', deleted_at: null },
  ];

  it('keeps metadata matches, checks content in batches and preserves row order', async () => {
    const fetchContents = vi.fn(async (ids: string[]) => {
      const contents: Record<string, string> = {
        body: '<p>una auditoria distinta</p>',
        none: '<p>nada</p>',
        body2: '<p>más auditoría</p>',
      };
      return ids.map((id) => ({ id, content: contents[id] }));
    });
    const yieldFn = vi.fn(async () => {});
    const result = await runPagedNoteSearch(rows, 'auditoria', true, fetchContents, { batchSize: 2, yieldFn });

    expect(result.map((row) => row.id)).toEqual(['meta', 'body', 'body2']);
    expect(fetchContents).toHaveBeenCalledTimes(2);
    expect(fetchContents.mock.calls[0][0]).toEqual(['body', 'none']);
    expect(fetchContents.mock.calls[1][0]).toEqual(['body2']);
    expect(yieldFn).toHaveBeenCalledTimes(2);
  });

  it('never reads content for short queries or empty searches', async () => {
    const fetchContents = vi.fn(async () => []);
    const short = await runPagedNoteSearch(rows, 'zz', false, fetchContents);
    expect(short).toEqual([]);
    expect(fetchContents).not.toHaveBeenCalled();

    const all = await runPagedNoteSearch(rows, '', true, fetchContents);
    expect(all).toEqual(rows);
    expect(fetchContents).not.toHaveBeenCalled();
  });
});
