import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCK_TOAST_SETTINGS,
  DEFAULT_TOAST_ANCHOR,
  DEFAULT_TOAST_DURATION_MS,
  DEFAULT_TOAST_KEYS,
  DEFAULT_TOAST_OPACITY,
  LOCK_TOAST_SETTING_KEYS,
  TOAST_ANCHOR_GRID,
  TOAST_DURATION_MAX_MS,
  TOAST_DURATION_MIN_MS,
  TOAST_DURATION_PERSISTENT_MS,
  TOAST_OPACITY_MAX,
  TOAST_OPACITY_MIN,
  TOAST_SHADOW_PAD,
  TOAST_WINDOW_HEIGHT,
  TOAST_WINDOW_WIDTH,
  computeToastBounds,
  changedNotifiedLockKeys,
  diffLockKeyStates,
  formatToastDisplayLabel,
  isPersistentToastDuration,
  isPointInsideToastCard,
  isToastActive,
  isToastKeyEnabled,
  parseFullscreenStateLine,
  parseLockKeyStateLine,
  parseLockToastSetting,
  parseLockToastSettings,
  parseToastAnchor,
  parseToastAnchorMap,
  parseToastDurationMs,
  parseToastEnabled,
  parseToastKeys,
  parseToastMonitor,
  parseToastOpacity,
  resolveToastAnchor,
  serializeLockToastSetting,
  serializeToastAnchorMap,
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
    expect(parseToastKeys('insert, caps')).toEqual(['caps', 'insert']);
    expect(parseToastKeys('["insert","num"]')).toEqual(['num', 'insert']);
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
    expect(parseToastDurationMs(0)).toBe(TOAST_DURATION_PERSISTENT_MS);
    expect(parseToastDurationMs('0')).toBe(TOAST_DURATION_PERSISTENT_MS);
    expect(parseToastDurationMs('')).toBe(DEFAULT_TOAST_DURATION_MS);
    expect(isPersistentToastDuration(0)).toBe(true);
    expect(isPersistentToastDuration('2500')).toBe(false);
    expect(isPersistentToastDuration(undefined)).toBe(false);
    expect(parseToastOpacity(undefined)).toBe(DEFAULT_TOAST_OPACITY);
    expect(parseToastOpacity(0)).toBe(TOAST_OPACITY_MIN);
    expect(parseToastOpacity(500)).toBe(TOAST_OPACITY_MAX);
    expect(parseToastOpacity('55')).toBe(55);
    expect(parseToastAnchor('center-left')).toBe('center-left');
    expect(parseToastAnchor('center-right')).toBe('center-right');
  });

  it('formats monitor labels from display names and device paths', () => {
    expect(formatToastDisplayLabel('DELL U2415', 0)).toBe('DELL U2415');
    expect(formatToastDisplayLabel('\\\\.\\DISPLAY2', 1)).toBe('Monitor 2');
    expect(formatToastDisplayLabel('DISPLAY3', 2)).toBe('Monitor 3');
    expect(formatToastDisplayLabel('', 1)).toBe('Monitor 2');
    expect(formatToastDisplayLabel(null, 0)).toBe('Monitor 1');
  });

  it('parses, serializes and resolves per-monitor anchors with fallback', () => {
    expect(parseToastAnchorMap(undefined)).toEqual({});
    expect(parseToastAnchorMap('')).toEqual({});
    expect(parseToastAnchorMap('{bad')).toEqual({});
    expect(parseToastAnchorMap('["top-left"]')).toEqual({});
    expect(parseToastAnchorMap('{"1":"top-left","2":"bogus","3":5,"":"bottom-right","4":"center-left"}')).toEqual({
      '1': 'top-left',
      '4': 'center-left',
    });
    expect(parseToastAnchorMap({ b: 'bottom-left', a: 'top-right' })).toEqual({
      b: 'bottom-left',
      a: 'top-right',
    });
    expect(serializeToastAnchorMap({ b: 'bottom-left', a: 'top-right', c: 'nope' })).toBe(
      '{"a":"top-right","b":"bottom-left"}',
    );
    expect(resolveToastAnchor({ '2': 'bottom-left' }, 'top-right', 2)).toBe('bottom-left');
    expect(resolveToastAnchor('{"2":"bottom-left"}', 'top-right', '2')).toBe('bottom-left');
    expect(resolveToastAnchor({ '2': 'bottom-left' }, 'top-right', 3)).toBe('top-right');
    expect(resolveToastAnchor({ '2': 'bottom-left' }, 'invalid', 3)).toBe(DEFAULT_TOAST_ANCHOR);
    expect(resolveToastAnchor({ '2': 'bottom-left' }, 'center-left', null)).toBe('center-left');
    expect(resolveToastAnchor(undefined, 'center-left', undefined)).toBe('center-left');
  });

  it('reads, patches and serializes the full lock toast settings record', () => {
    expect(parseLockToastSettings({})).toEqual(DEFAULT_LOCK_TOAST_SETTINGS);
    const parsed = parseLockToastSettings({
      caps_lock_toast_enabled: 'false',
      caps_lock_toast_keys: '["num","caps"]',
      caps_lock_toast_anchor: 'bottom-left',
      caps_lock_toast_anchors: '{"2":"center-right","1":"top-center"}',
      caps_lock_toast_monitor: 'primary',
      caps_lock_toast_duration_ms: '4000',
      caps_lock_toast_opacity: '65',
      caps_lock_toast_show_settings_button: 'false',
      caps_lock_toast_animations: 'false',
      caps_lock_toast_hide_fullscreen: 'false',
    });
    expect(parsed).toEqual({
      enabled: false,
      keys: ['caps', 'num'],
      anchor: 'bottom-left',
      anchors: { '1': 'top-center', '2': 'center-right' },
      monitor: 'primary',
      durationMs: 4000,
      opacity: 65,
      showSettingsButton: false,
      animations: false,
      hideFullscreen: false,
    });
    expect(parseLockToastSetting('caps_lock_toast_anchor', 'center-right')).toEqual({ anchor: 'center-right' });
    expect(parseLockToastSetting('caps_lock_toast_keys', 'scroll')).toEqual({ keys: ['scroll'] });
    expect(parseLockToastSetting('caps_lock_toast_enabled', 'false')).toEqual({ enabled: false });
    expect(parseLockToastSetting('caps_lock_toast_opacity', '999')).toEqual({ opacity: TOAST_OPACITY_MAX });
    expect(parseLockToastSetting('unrelated_key', 'x')).toBeNull();
    expect(serializeLockToastSetting('keys', ['scroll', 'caps'])).toBe('["caps","scroll"]');
    expect(serializeLockToastSetting('anchor', 'top-center')).toBe('top-center');
    expect(serializeLockToastSetting('monitor', 'primary')).toBe('primary');
    expect(serializeLockToastSetting('durationMs', 99999)).toBe(String(TOAST_DURATION_MAX_MS));
    expect(serializeLockToastSetting('durationMs', 0)).toBe('0');
    expect(serializeLockToastSetting('opacity', 10)).toBe(String(TOAST_OPACITY_MIN));
    expect(serializeLockToastSetting('enabled', false)).toBe('false');
    expect(serializeLockToastSetting('showSettingsButton', false)).toBe('false');
    expect(serializeLockToastSetting('animations', true)).toBe('true');
    expect(parseLockToastSetting('caps_lock_toast_hide_fullscreen', 'false')).toEqual({ hideFullscreen: false });
    expect(parseLockToastSetting('caps_lock_toast_hide_fullscreen', 'nonsense')).toEqual({ hideFullscreen: true });
    expect(serializeLockToastSetting('hideFullscreen', false)).toBe('false');
    expect(parseLockToastSetting('caps_lock_toast_anchors', '{"1":"bottom-left"}')).toEqual({
      anchors: { '1': 'bottom-left' },
    });
    expect(serializeLockToastSetting('anchors', { '1': 'bottom-left', '2': 'top-right' })).toBe(
      '{"1":"bottom-left","2":"top-right"}',
    );
    expect(LOCK_TOAST_SETTING_KEYS.durationMs).toBe('caps_lock_toast_duration_ms');
    // The 3×3 selector exposes every anchor once and a decorative center cell.
    const anchors = TOAST_ANCHOR_GRID.filter((anchor): anchor is NonNullable<typeof anchor> => anchor !== null);
    expect(anchors).toHaveLength(8);
    expect(new Set(anchors).size).toBe(8);
    expect(TOAST_ANCHOR_GRID).toHaveLength(9);
    expect(TOAST_ANCHOR_GRID[4]).toBeNull();
  });
});

describe('lock key watcher transitions', () => {
  it('parses watcher lines and ignores malformed ones', () => {
    expect(parseLockKeyStateLine('LOCK 1 0 1')).toEqual({ caps: true, num: false, scroll: true, insert: false });
    expect(parseLockKeyStateLine('  lock 0 1 0  ')).toEqual({ caps: false, num: true, scroll: false, insert: false });
    expect(parseLockKeyStateLine('LOCK 1 0 1 1')).toEqual({ caps: true, num: false, scroll: true, insert: true });
    expect(parseLockKeyStateLine('lock 0 0 0 0')).toEqual({ caps: false, num: false, scroll: false, insert: false });
    expect(parseLockKeyStateLine('STATE 1 0')).toBeNull();
    expect(parseLockKeyStateLine('LOCK 1 0')).toBeNull();
    expect(parseLockKeyStateLine('LOCK 2 0 0')).toBeNull();
    expect(parseLockKeyStateLine('LOCK 1 0 0 2')).toBeNull();
    expect(parseFullscreenStateLine('FULLSCREEN 1')).toBe(true);
    expect(parseFullscreenStateLine('  fullscreen 0 ')).toBe(false);
    expect(parseFullscreenStateLine('FULLSCREEN 2')).toBeNull();
    expect(parseFullscreenStateLine('LOCK 1 0 0')).toBeNull();
  });

  it('treats the first reading as baseline and reports only real changes', () => {
    const first = { caps: false, num: true, scroll: false, insert: false };
    expect(diffLockKeyStates(null, first)).toEqual([]);
    expect(diffLockKeyStates(first, first)).toEqual([]);
    expect(diffLockKeyStates(first, { caps: true, num: true, scroll: false, insert: false })).toEqual([
      { key: 'caps', active: true },
    ]);
    expect(diffLockKeyStates(first, { caps: false, num: false, scroll: true, insert: true })).toEqual([
      { key: 'num', active: false },
      { key: 'scroll', active: true },
      { key: 'insert', active: true },
    ]);
  });

  it('reports only notified keys that changed for the shared sound', () => {
    const first = { caps: false, num: true, scroll: false, insert: false };
    const next = { caps: true, num: false, scroll: true, insert: true };
    expect(changedNotifiedLockKeys(null, next, ['caps', 'num', 'scroll', 'insert'])).toEqual([]);
    expect(changedNotifiedLockKeys(first, first, ['caps', 'num', 'scroll', 'insert'])).toEqual([]);
    expect(changedNotifiedLockKeys(first, next, ['caps', 'num', 'scroll', 'insert'])).toEqual(['caps', 'num', 'scroll', 'insert']);
    expect(changedNotifiedLockKeys(first, next, ['num'])).toEqual(['num']);
    expect(changedNotifiedLockKeys(first, next, ['insert'])).toEqual(['insert']);
    expect(changedNotifiedLockKeys(first, next, [])).toEqual([]);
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
    expect(computeToastBounds(workArea, size, 'center-left', 8)).toEqual({
      x: 8, y: Math.round((1040 - size.height) / 2), width: size.width, height: size.height,
    });
    expect(computeToastBounds(workArea, size, 'center-right', 8)).toEqual({
      x: 1920 - size.width - 8, y: Math.round((1040 - size.height) / 2), width: size.width, height: size.height,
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

  it('detects points inside the toast card but outside the shadow padding', () => {
    const bounds = computeToastBounds(workArea, size, 'top-right', 8);
    const cardLeft = bounds.x + TOAST_SHADOW_PAD;
    const cardTop = bounds.y + TOAST_SHADOW_PAD;
    expect(isPointInsideToastCard({ x: cardLeft, y: cardTop }, bounds)).toBe(true);
    expect(isPointInsideToastCard({ x: cardLeft + 40, y: cardTop + 40 }, bounds)).toBe(true);
    expect(isPointInsideToastCard({ x: bounds.x + 10, y: cardTop + 40 }, bounds)).toBe(false);
    expect(isPointInsideToastCard({ x: cardLeft + 40, y: bounds.y + bounds.height - 5 }, bounds)).toBe(false);
    expect(isPointInsideToastCard({ x: bounds.x, y: bounds.y }, bounds)).toBe(false);
    // The padding is wide enough for the 40px shadow blur plus its 18px offset.
    expect(TOAST_SHADOW_PAD).toBeGreaterThanOrEqual(40 + 18);
  });
});
