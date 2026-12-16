/** Fill the first row when the natural layout needs exactly two rows. */
export function balancedToolbarBreak(widths: readonly number[], available: number, gap: number): number | null {
  if (available <= 0 || widths.length < 2 || widths.some(width => width <= 0 || width > available)) return null;
  let rows = 1, used = 0;
  for (const width of widths) {
    if (used && used + gap + width > available + 0.5) { rows++; used = width; }
    else used += (used ? gap : 0) + width;
  }
  if (rows !== 2) return null;
  const rowWidth = (start: number, end: number) => widths.slice(start, end).reduce((sum, width) => sum + width, 0) + Math.max(0, end - start - 1) * gap;
  let best: number | null = null;
  for (let index = 1; index < widths.length; index++) {
    const first = rowWidth(0, index), second = rowWidth(index, widths.length);
    if (first > available + 0.5 || second > available + 0.5) continue;
    best = index;
  }
  return best;
}

export interface ToolbarLayout {
  /** Leading controls that stay in the toolbar; the rest overflow to More. */
  visibleCount: number;
  /** Unit index (controls plus trailing More button) where row two starts. */
  breakIndex: number | null;
  /** True when at least one control was moved to More for lack of width. */
  overflowed: boolean;
}

export interface SingleRowToolbarLayout {
  /** Leading controls that stay in the toolbar; the rest overflow to More. */
  visibleCount: number;
  /** True when at least one control was moved to More for lack of width. */
  overflowed: boolean;
}

/**
 * Lay out a single-row toolbar. Trailing controls move to More when the full
 * row (including the More button) does not fit the available width.
 */
export function layoutSingleRowToolbar(
  widths: readonly number[],
  available: number,
  gap: number,
  moreWidth: number,
): SingleRowToolbarLayout {
  const total = widths.length;
  const fallback: SingleRowToolbarLayout = { visibleCount: total, overflowed: false };
  if (available <= 0 || total === 0) return fallback;
  if (widths.some(width => width <= 0)) return fallback;
  const fullWidth = widths.reduce((sum, width) => sum + width, 0) + Math.max(0, total - 1) * gap;
  if (fullWidth <= available + 0.5) return fallback;
  let best = 0;
  let used = 0;
  for (let count = 1; count < total; count++) {
    used = count === 1 ? widths[0] : used + gap + widths[count - 1];
    if (used + gap + moreWidth <= available + 0.5) best = count;
    else break;
  }
  return { visibleCount: best, overflowed: best < total };
}

function rowsNeeded(widths: readonly number[], available: number, gap: number): number {
  let rows = 1, used = 0;
  for (const width of widths) {
    if (used && used + gap + width > available + 0.5) { rows++; used = width; }
    else used += (used ? gap : 0) + width;
  }
  return rows;
}

/**
 * Lay out the formatting toolbar in at most two rows.
 * When everything fits, the two rows are balanced. When it does not, the
 * trailing controls move to More instead of wrapping into a third row.
 */
export function layoutToolbar(
  widths: readonly number[],
  available: number,
  gap: number,
  moreWidth: number,
  hasHidden: boolean,
): ToolbarLayout {
  const total = widths.length;
  const fallback: ToolbarLayout = { visibleCount: total, breakIndex: null, overflowed: false };
  if (available <= 0 || total === 0) return fallback;
  // Unmeasured controls (0 width) wait for the next pass instead of guessing.
  if (widths.some(width => width <= 0)) return fallback;
  const fullUnits = hasHidden ? [...widths, moreWidth] : [...widths];
  if (rowsNeeded(fullUnits, available, gap) <= 2) {
    return { visibleCount: total, breakIndex: balancedToolbarBreak(fullUnits, available, gap), overflowed: false };
  }
  let row1Count = 0, used1 = 0;
  for (let index = 0; index < total; index++) {
    const width = widths[index];
    const next = row1Count === 0 ? width : used1 + gap + width;
    if (row1Count > 0 && next > available + 0.5) break;
    row1Count++;
    used1 = next;
  }
  let row2Count = 0, used2 = 0;
  const row2Limit = available - moreWidth - gap;
  for (let index = row1Count; index < total; index++) {
    if (row2Limit <= 0) break;
    const width = widths[index];
    const next = row2Count === 0 ? width : used2 + gap + width;
    if (next > row2Limit + 0.5) break;
    row2Count++;
    used2 = next;
  }
  const visibleCount = row1Count + row2Count;
  return {
    visibleCount,
    breakIndex: row1Count > 0 ? row1Count : null,
    overflowed: visibleCount < total,
  };
}
