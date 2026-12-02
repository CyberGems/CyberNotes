import { describe, expect, it } from 'vitest';
import { __emojiToneGrouping } from './EmojiPickerModal';

const { groupToneVariants, expandToneVariants, entries } = __emojiToneGrouping;
const collapse = () => groupToneVariants(entries);

describe('emoji tone variants', () => {
  // The catalog ships every skin-tone combination as its own row. Collapsing
  // them is what keeps the browse grid scannable; the numbers here come from
  // `src/data/emoji-catalog.json`, so a catalog update fails this deliberately.
  it('collapses the catalog to one row per family', () => {
    const collapsed = collapse();
    expect(entries.length).toBe(3972);
    // 1.923 base emoji plus the 49 tone combinations with no neutral spelling
    // (couples), which stay as their own rows rather than vanish.
    expect(collapsed.length).toBe(1972);
    expect(expandToneVariants(collapsed).length).toBe(entries.length);
  });

  it('keeps every tone variant reachable from its family', () => {
    const collapsed = collapse();
    const thumb = collapsed.find(entry => entry.value === '👍');
    expect(thumb?.toneVariants?.map(entry => entry.value)).toEqual(['👍', '👍🏻', '👍🏼', '👍🏽', '👍🏾', '👍🏿']);
    // No variant may disappear: every original value is either a row or a member.
    const reachable = new Set(expandToneVariants(collapsed).map(entry => entry.value));
    for (const entry of entries) expect(reachable.has(entry.value)).toBe(true);
  });

  it('keeps a family whose base emoji is not in the catalog', () => {
    const collapsed = collapse();
    // `handshake` with two tones has no single-tone base, so it becomes its own row.
    const handshakes = collapsed.filter(entry => entry.toneVariants?.some(member => member.en.startsWith('handshake:')));
    expect(handshakes.length).toBe(1);
    expect(handshakes[0].toneVariants!.length).toBe(26);
    expect(expandToneVariants(handshakes).map(entry => entry.en)).toContain('handshake: light skin tone, dark skin tone');
  });

  it('expands a search hit back to the exact emoji', () => {
    const collapsed = collapse();
    const thumb = collapsed.find(entry => entry.value === '👍')!;
    const expanded = expandToneVariants([thumb]);
    expect(expanded.map(entry => entry.en)).toContain('thumbs up: dark skin tone');
  });
});
