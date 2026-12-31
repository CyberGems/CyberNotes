import { describe, expect, it } from 'vitest';
import {
  TRAY_PIN_TIP_DEFAULT_HEIGHT,
  TRAY_PIN_TIP_BLEED,
  TRAY_PIN_TIP_MARGIN,
  TRAY_PIN_TIP_MIN_HEIGHT,
  TRAY_PIN_TIP_WIDTH,
  clampTrayPinTipHeight,
  computeTrayPinTipBounds,
  resolveTrayPinTipHeight,
  shouldRememberDismissal,
  shouldShowAutomaticPinTip,
} from './trayPinTip';

const WORK_AREA = { x: 0, y: 0, width: 1920, height: 1040 };

describe('shouldShowAutomaticPinTip', () => {
  it('shows once for an onboarded user who never saw the tip', () => {
    expect(shouldShowAutomaticPinTip(false, false)).toBe(true);
    expect(shouldShowAutomaticPinTip(undefined, false)).toBe(true);
  });

  it('never interrupts onboarding', () => {
    expect(shouldShowAutomaticPinTip(false, true)).toBe(false);
  });

  it('stays hidden once the tip was seen', () => {
    expect(shouldShowAutomaticPinTip(true, false)).toBe(false);
  });
});

describe('shouldRememberDismissal', () => {
  it('remembers only automatic dismissals that asked for it', () => {
    expect(shouldRememberDismissal(true, true, false)).toBe(true);
    expect(shouldRememberDismissal(true, false, false)).toBe(false);
    expect(shouldRememberDismissal(false, true, false)).toBe(false);
  });

  it('does not write again when the tip was already seen', () => {
    expect(shouldRememberDismissal(true, true, true)).toBe(false);
  });
});

describe('resolveTrayPinTipHeight', () => {
  it('keeps a valid reported height and falls back on garbage', () => {
    expect(resolveTrayPinTipHeight(412)).toBe(412);
    expect(resolveTrayPinTipHeight('420.4')).toBe(420);
    expect(resolveTrayPinTipHeight(undefined)).toBe(TRAY_PIN_TIP_DEFAULT_HEIGHT);
    expect(resolveTrayPinTipHeight('nope')).toBe(TRAY_PIN_TIP_DEFAULT_HEIGHT);
    expect(resolveTrayPinTipHeight(0)).toBe(TRAY_PIN_TIP_DEFAULT_HEIGHT);
  });
});

describe('clampTrayPinTipHeight', () => {
  it('keeps the tip inside the work area with slack', () => {
    expect(clampTrayPinTipHeight(400, 1040)).toBe(400);
    expect(clampTrayPinTipHeight(200, 1040)).toBe(TRAY_PIN_TIP_MIN_HEIGHT);
    expect(clampTrayPinTipHeight(2000, 1040)).toBe(1040 - 24);
  });

  it('never drops below the minimum on a tiny work area', () => {
    expect(clampTrayPinTipHeight(400, 200)).toBe(TRAY_PIN_TIP_MIN_HEIGHT);
  });
});

describe('computeTrayPinTipBounds', () => {
  it('anchors to the bottom-right of the work area', () => {
    expect(computeTrayPinTipBounds(WORK_AREA, 420)).toEqual({
      x: 1920 - TRAY_PIN_TIP_WIDTH - TRAY_PIN_TIP_MARGIN + TRAY_PIN_TIP_BLEED,
      y: 1040 - 420 - TRAY_PIN_TIP_MARGIN + TRAY_PIN_TIP_BLEED,
      width: TRAY_PIN_TIP_WIDTH,
      height: 420,
    });
  });

  it('honours a secondary monitor work area offset', () => {
    const secondary = { x: 1920, y: 40, width: 1280, height: 960 };
    const bounds = computeTrayPinTipBounds(secondary, 400);
    expect(bounds.x).toBe(1920 + 1280 - TRAY_PIN_TIP_WIDTH - TRAY_PIN_TIP_MARGIN + TRAY_PIN_TIP_BLEED);
    expect(bounds.y).toBe(40 + 960 - 400 - TRAY_PIN_TIP_MARGIN + TRAY_PIN_TIP_BLEED);
  });

  it('clamps a taller card so it never leaves the work area', () => {
    const bounds = computeTrayPinTipBounds(WORK_AREA, 2000);
    expect(bounds.height).toBe(WORK_AREA.height - 24);
    expect(bounds.y).toBe(TRAY_PIN_TIP_MARGIN + TRAY_PIN_TIP_BLEED);
  });
});
