import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TOAST_ANCHOR,
  DEFAULT_TOAST_DURATION_MS,
  DEFAULT_TOAST_KEYS,
  DEFAULT_TOAST_OPACITY,
  TOAST_DURATION_MAX_MS,
  TOAST_DURATION_MIN_MS,
  TOAST_OPACITY_MAX,
  TOAST_OPACITY_MIN,
  TOAST_WINDOW_HEIGHT,
  TOAST_WINDOW_WIDTH,
  computeToastBounds,
  diffLockKeyStates,
  isToastActive,
  isToastKeyEnabled,
  parseLockKeyStateLine,
  parseToastAnchor,
  parseToastDurationMs,
  parseToastEnabled,
  parseToastKeys,
  parseToastMonitor,
  parseToastOpacity,
  serializeToastKeys,
} from './toast';

describe('lock keys toast settings', () => {
  it('enables the toast by default and only disables it on an explicit false', () => {
    expect(parseToastEnabled(undefined)).toBe(true);
    expect(parseToastEnabled('')).toBe(true);
    expect(parseToastEnabled('true')).toBe(true);
    expect(parseToastEnabled('false')).toBe(false);
    expect(parseToastEnabled(false)).toBe(false);
    expect(parseToastEnabled('nonsense')).toBe(true);
  });

  it('parses lock key lists in canonical order and falls back to all keys', () => {
    expect(parseToastKeys(undefined)).toEqual([...DEFAULT_TOAST_KEYS]);
    expect(parseToastKeys('')).toEqual([...DEFAULT_TOAST_KEYS]);
    expect(parseToastKeys('caps')).toEqual(['caps']);
    expect(parseToastKeys('scroll, caps, scroll')).toEqual(['caps', 'scroll']);
    expect(parseToastKeys('["num","bogus","caps"]')).toEqual(['caps', 'num']);
    expect(parseToastKeys(['scroll'])).toEqual(['scroll']);
    // An explicit empty selection is respected; invalid names fall back to all.
    expect(parseToastKeys('[]')).toEqual([]);
    expect(parseToastKeys(['bogus'])).toEqual([...DEFAULT_TOAST_KEYS]);
    expect(parseToastKeys('{bad json')).toEqual([...DEFAULT_TOAST_KEYS]);
    expect(serializeToastKeys(['scroll', 'caps', 'caps'])).toBe('["caps","scroll"]');
    expect(isToastKeyEnabled('["caps","num"]', 'num')).toBe(true);
    expect(isToastKeyEnabled('["caps","num"]', 'scroll')).toBe(false);
    expect(isToastActive('true', '["caps"]')).toBe(true);
    expect(isToastActive('false', '["caps"]')).toBe(false);
    expect(isToastActive('true', '[]')).toBe(false);
  });

  it('normalizes anchor, monitor, duration and opacity', () => {
    expect(parseToastAnchor('bottom-center')).toBe('bottom-center');
    expect(parseToastAnchor('somewhere')).toBe(DEFAULT_TOAST_ANCHOR);
    expect(parseToastAnchor(null)).toBe(DEFAULT_TOAST_ANCHOR);
    expect(parseToastMonitor('primary')).toBe('primary');
    expect(parseToastMonitor('cursor')).toBe('cursor');
    expect(parseToastMonitor('other')).toBe('cursor');
    expect(parseToastDurationMs(undefined)).toBe(DEFAULT_TOAST_DURATION_MS);
    expect(parseToastDurationMs(100)).toBe(TOAST_DURATION_MIN_MS);
    expect(parseToastDurationMs(99999)).toBe(TOAST_DURATION_MAX_MS);
    expect(parseToastDurationMs('3200')).toBe(3200);
    expect(parseToastOpacity(undefined)).toBe(DEFAULT_TOAST_OPACITY);
    expect(parseToastOpacity(0)).toBe(TOAST_OPACITY_MIN);
    expect(parseToastOpacity(500)).toBe(TOAST_OPACITY_MAX);
    expect(parseToastOpacity('55')).toBe(55);
  });
});

describe('lock key watcher transitions', () => {
  it('parses watcher lines and ignores malformed ones', () => {
    expect(parseLockKeyStateLine('LOCK 1 0 1')).toEqual({ caps: true, num: false, scroll: true });
    expect(parseLockKeyStateLine('  lock 0 1 0  ')).toEqual({ caps: false, num: true, scroll: false });
    expect(parseLockKeyStateLine('STATE 1 0')).toBeNull();
    expect(parseLockKeyStateLine('LOCK 1 0')).toBeNull();
    expect(parseLockKeyStateLine('LOCK 2 0 0')).toBeNull();
  });

  it('treats the first reading as baseline and reports only real changes', () => {
    const first = { caps: false, num: true, scroll: false };
    expect(diffLockKeyStates(null, first)).toEqual([]);
    expect(diffLockKeyStates(first, first)).toEqual([]);
    expect(diffLockKeyStates(first, { caps: true, num: true, scroll: false })).toEqual([
      { key: 'caps', active: true },
    ]);
    expect(diffLockKeyStates(first, { caps: false, num: false, scroll: true })).toEqual([
      { key: 'num', active: false },
      { key: 'scroll', active: true },
    ]);
  });
});

describe('toast placement', () => {
  const workArea = { x: 0, y: 0, width: 1920, height: 1040 };
  const size = { width: TOAST_WINDOW_WIDTH, height: TOAST_WINDOW_HEIGHT };

  it('anchors the window to each corner, edge center and clamps to the work area', () => {
    expect(computeToastBounds(workArea, size, 'top-left', 8)).toEqual({
      x: 8, y: 8, width: size.width, height: size.height,
    });
    expect(computeToastBounds(workArea, size, 'top-right', 8)).toEqual({
      x: 1920 - size.width - 8, y: 8, width: size.width, height: size.height,
    });
    expect(computeToastBounds(workArea, size, 'top-center', 8)).toEqual({
      x: Math.round((1920 - size.width) / 2), y: 8, width: size.width, height: size.height,
    });
    expect(computeToastBounds(workArea, size, 'bottom-left', 8)).toEqual({
      x: 8, y: 1040 - size.height - 8, width: size.width, height: size.height,
    });
    expect(computeToastBounds(workArea, size, 'bottom-right', 8)).toEqual({
      x: 1920 - size.width - 8, y: 1040 - size.height - 8, width: size.width, height: size.height,
    });
    expect(computeToastBounds(workArea, size, 'bottom-center', 8)).toEqual({
      x: Math.round((1920 - size.width) / 2), y: 1040 - size.height - 8, width: size.width, height: size.height,
    });
  });

  it('respects a secondary monitor origin and tiny work areas', () => {
    const secondary = { x: 1920, y: -200, width: 1280, height: 720 };
    expect(computeToastBounds(secondary, size, 'top-left', 8)).toEqual({
      x: 1928, y: -192, width: size.width, height: size.height,
    });
    expect(computeToastBounds({ x: 0, y: 0, width: 200, height: 100 }, size, 'bottom-right', 8)).toEqual({
      x: 0, y: 0, width: size.width, height: size.height,
    });
  });
});
