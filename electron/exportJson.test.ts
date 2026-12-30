import { describe, expect, it } from 'vitest';
import { jsonChunks, writeJsonChunks } from './exportJson';

describe('chunked JSON export', () => {
  it('matches JSON.stringify output and emits multiple chunks', () => {
    const value = {
      folders: [],
      notes: [
        { id: 'a', content: '<p>hola</p>', pinned: 0, deleted_at: null },
        { id: 'b', tags: ['uno', 'dos'], optional: undefined },
      ],
      images: { 'a.png': 'AAAA' },
      settings: { bg_image: '' },
      version: 2,
      skipped: undefined,
    };
    const chunks = [...jsonChunks(value)];
    expect(chunks.length).toBeGreaterThan(10);
    expect(JSON.parse(chunks.join(''))).toEqual(JSON.parse(JSON.stringify(value)));
    expect(chunks.join('')).toBe(JSON.stringify(JSON.parse(JSON.stringify(value)), null, 2));
  });

  it('writes sequential chunks and represents undefined array items as null', async () => {
    const written: string[] = [];
    await writeJsonChunks(async (chunk) => { written.push(chunk); }, [undefined, 'x', { a: 1 }]);
    expect(JSON.parse(written.join(''))).toEqual([null, 'x', { a: 1 }]);
    expect(written.length).toBeGreaterThan(3);
  });
});
