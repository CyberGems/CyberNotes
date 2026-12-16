/**
 * Shared geometry helper for revealing partially clipped tabs in the note tab bar.
 * Pure TypeScript with no Electron or DOM imports.
 */

export interface HorizontalRect {
  left: number;
  right: number;
}

export const TAB_REVEAL_PADDING_PX = 4;
export const TAB_CLIP_TOLERANCE_PX = 1;
export const TAB_HOVER_REVEAL_MS = 140;
export const TAB_MARQUEE_MIN_DURATION_S = 2.25;
export const TAB_MARQUEE_TRAVEL_PX_PER_S = 40;
export const TAB_MARQUEE_BASE_DURATION_S = 1.35;

/**
 * Compute the full animation duration (seconds) for a tab title marquee that
 * travels `travelPx` pixels. The CSS keyframes hold still for 5% of the
 * duration before moving and 15% at the far end, so scaling the duration this
 * way keeps the previous visual scroll speed while starting almost at once.
 */
export function computeTabMarqueeDuration(travelPx: number): number {
  const travel = Number.isFinite(travelPx) ? Math.max(0, travelPx) : 0;
  return Math.max(
    TAB_MARQUEE_MIN_DURATION_S,
    (travel / TAB_MARQUEE_TRAVEL_PX_PER_S) + TAB_MARQUEE_BASE_DURATION_S
  );
}

/**
 * Compute the minimal horizontal scroll delta (`scrollBy({ left: delta })`)
 * needed to bring a partially clipped tab fully inside the visible strip.
 * Returns `0` when the tab already fits or overflows both edges at once.
 */
export function computeClippedTabScrollDelta(
  tab: HorizontalRect,
  strip: HorizontalRect,
  padding = TAB_REVEAL_PADDING_PX
): number {
  const tabWidth = tab.right - tab.left;
  const stripWidth = strip.right - strip.left;
  if (tabWidth <= 0 || stripWidth <= 0) return 0;

  const clippedRight = tab.right > strip.right + TAB_CLIP_TOLERANCE_PX;
  const clippedLeft = tab.left < strip.left - TAB_CLIP_TOLERANCE_PX;
  if (clippedLeft === clippedRight) return 0;

  const effectivePadding = Math.max(0, Math.min(padding, Math.floor((stripWidth - tabWidth) / 2)));
  if (clippedRight) {
    return Math.ceil(tab.right - strip.right + effectivePadding);
  }
  return Math.floor(tab.left - strip.left - effectivePadding);
}
