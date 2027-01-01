/**
 * Decisions for the tray pin tip: when the automatic tip may appear, whether
 * a dismissal should be remembered, and the tip window geometry inside the
 * work area. The BrowserWindow lifecycle stays in main.ts; everything here is
 * pure and unit-tested in trayPinTip.test.ts.
 */

/** Window width: the 380px card plus the transparent bleed for its shadow (SHELL_PADDING in src/trayPinTip.tsx). */
export const TRAY_PIN_TIP_WIDTH = 468;
export const TRAY_PIN_TIP_DEFAULT_HEIGHT = 400;
/** The tip never shrinks below this height. */
export const TRAY_PIN_TIP_MIN_HEIGHT = 220;
export const TRAY_PIN_TIP_MARGIN = 12;
/** Transparent shadow bleed on every side of the card inside the window. */
export const TRAY_PIN_TIP_BLEED = 44;
/** Slack kept between the tip and the bottom edge of the work area. */
export const TRAY_PIN_TIP_WORK_AREA_SLACK = 24;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The automatic tip only appears after onboarding and only once. */
export function shouldShowAutomaticPinTip(
  hasSeenTrayPinTip: boolean | undefined,
  onboardingPending: boolean,
): boolean {
  return !hasSeenTrayPinTip && !onboardingPending;
}

/** "Do not show again" only applies to automatic tips, and only once. */
export function shouldRememberDismissal(
  automatic: boolean,
  dontShow: unknown,
  hasSeenTrayPinTip: boolean | undefined,
): boolean {
  return automatic && dontShow === true && !hasSeenTrayPinTip;
}

/** The renderer reports the content height; garbage falls back to the default. */
export function resolveTrayPinTipHeight(requested: unknown): number {
  return Math.round(Number(requested) || TRAY_PIN_TIP_DEFAULT_HEIGHT);
}

/** Clamps a height between the minimum and the work area minus the slack. */
export function clampTrayPinTipHeight(height: number, workAreaHeight: number): number {
  const rounded = Math.round(height || TRAY_PIN_TIP_DEFAULT_HEIGHT);
  const max = Math.max(TRAY_PIN_TIP_MIN_HEIGHT, workAreaHeight - TRAY_PIN_TIP_WORK_AREA_SLACK);
  return Math.min(Math.max(rounded, TRAY_PIN_TIP_MIN_HEIGHT), max);
}

/** Bottom-right of the work area, above the tray corner the tip points at. */
export function computeTrayPinTipBounds(
  workArea: Rect,
  height = TRAY_PIN_TIP_DEFAULT_HEIGHT,
): Rect {
  const clampedH = clampTrayPinTipHeight(height, workArea.height);
  return {
    x: workArea.x + workArea.width - TRAY_PIN_TIP_WIDTH - TRAY_PIN_TIP_MARGIN + TRAY_PIN_TIP_BLEED,
    y: workArea.y + workArea.height - clampedH - TRAY_PIN_TIP_MARGIN + TRAY_PIN_TIP_BLEED,
    width: TRAY_PIN_TIP_WIDTH,
    height: clampedH,
  };
}
