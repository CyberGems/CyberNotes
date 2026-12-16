import { describe, expect, it } from 'vitest';
import { balancedToolbarBreak, layoutSingleRowToolbar, layoutToolbar } from './balanceToolbar';

describe('balancedToolbarBreak', () => {
  it('fills the first row while respecting the available width and gaps', () => {
    expect(balancedToolbarBreak([120, 70, 30, 30, 30, 30, 30, 30], 250, 4)).toBe(3);
    expect(balancedToolbarBreak([80, 40, 40, 40, 40, 40], 180, 4)).toBe(3);
  });
  it('leaves one-row, three-row, unmeasured and oversized layouts to normal wrapping', () => {
    expect(balancedToolbarBreak([40, 40], 100, 4)).toBeNull();
    expect(balancedToolbarBreak([100, 100, 100], 150, 4)).toBeNull();
    expect(balancedToolbarBreak([0, 40], 100, 4)).toBeNull();
    expect(balancedToolbarBreak([200, 30], 100, 4)).toBeNull();
  });
});

describe('layoutToolbar', () => {
  it('keeps all controls in two balanced rows when they fit', () => {
    const widths = [130, 62, 27, 34, 27, 34, 27, 27, 27, 27, 27];
    const layout = layoutToolbar(widths, 260, 2, 27, true);
    expect(layout.overflowed).toBe(false);
    expect(layout.visibleCount).toBe(widths.length);
    expect(layout.breakIndex).not.toBeNull();
  });

  it('moves trailing controls to More instead of forming a third row', () => {
    const widths = Array.from({ length: 20 }, () => 30);
    const layout = layoutToolbar(widths, 200, 0, 30, false);
    // Row one holds 6 controls (180); row two holds 5 (150) plus the 30px More.
    expect(layout.overflowed).toBe(true);
    expect(layout.visibleCount).toBe(11);
    expect(layout.breakIndex).toBe(6);
  });

  it('keeps the measured layout untouched until every width is known', () => {
    expect(layoutToolbar([0, 30, 30], 100, 0, 30, true)).toEqual({ visibleCount: 3, breakIndex: null, overflowed: false });
  });

  it('fits all toolbar controls in two rows at the default window size', () => {
    // Compact control widths at ui scale 1: combos 130/62, icon buttons 27,
    // divider unit 34, gap 2; available width at 1100px with the default
    // 240 + 300 columns and 8px side padding.
    const all = [
      130, 62, 27, 34, 27, 34, 27, 34, 27, 27, 27, 27, 27,
      34, 27, 34, 27, 34, 27, 27, 27, 34, 27,
      34, 27, 27, 27, 27, 27, 27,
    ];
    const layout = layoutToolbar(all, 544, 2, 27, false);
    expect(layout.overflowed).toBe(false);
    expect(layout.visibleCount).toBe(30);
    expect(layout.breakIndex).not.toBeNull();
    expect(layout.breakIndex).toBeGreaterThan(0);
    expect(layout.breakIndex!).toBeLessThan(30);
  });

  it('keeps a 28-control selection with More in two rows at a narrower width', () => {
    const legacy = [
      130, 62, 27, 34, 27, 34, 27, 34, 27, 27, 27, 27, 27,
      34, 27, 34, 27, 27, 27, 34, 27,
      34, 27, 27, 27, 27, 27, 27,
    ];
    const layout = layoutToolbar(legacy, 528, 2, 27, true);
    expect(layout.overflowed).toBe(false);
    expect(layout.visibleCount).toBe(28);
    expect(layout.breakIndex).not.toBeNull();
  });
});

describe('layoutSingleRowToolbar', () => {
  it('keeps every control visible when the full row fits', () => {
    expect(layoutSingleRowToolbar([30, 30, 30], 100, 2, 24)).toEqual({ visibleCount: 3, overflowed: false });
  });

  it('moves trailing controls to More when the row is too narrow', () => {
    const widths = Array.from({ length: 10 }, () => 30);
    expect(layoutSingleRowToolbar(widths, 200, 2, 24)).toEqual({ visibleCount: 5, overflowed: true });
  });

  it('reserves the gap before the More button and handles unmeasured or tiny widths', () => {
    expect(layoutSingleRowToolbar([30, 30], 60, 2, 24)).toEqual({ visibleCount: 1, overflowed: true });
    expect(layoutSingleRowToolbar([0, 30], 100, 2, 24)).toEqual({ visibleCount: 2, overflowed: false });
    expect(layoutSingleRowToolbar([30, 30], 20, 2, 24)).toEqual({ visibleCount: 0, overflowed: true });
    expect(layoutSingleRowToolbar([], 100, 2, 24)).toEqual({ visibleCount: 0, overflowed: false });
  });
});
