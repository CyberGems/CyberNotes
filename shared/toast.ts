// Pure logic for the Lock keys toast overlay (no fs, Electron or Node):
// settings parsing, lock-state transitions and screen anchoring, testable in
// Vitest and shared by the main process and the renderer.

export type LockKeyId = 'caps' | 'num' | 'scroll' | 'insert';

export type ToastAnchor =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center-left'
  | 'center-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type ToastMonitor = 'cursor' | 'primary';

export interface LockKeyState {
  caps: boolean;
  num: boolean;
  scroll: boolean;
  insert: boolean;
}

export interface LockKeyChange {
  key: LockKeyId;
  active: boolean;
}

export interface RectLike {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const LOCK_KEY_IDS: readonly LockKeyId[] = ['caps', 'num', 'scroll', 'insert'];
export const TOAST_ANCHORS: readonly ToastAnchor[] = [
  'top-left',
  'top-center',
  'top-right',
  'center-left',
  'center-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
];

/** 3×3 anchor selector layout (center is decorative, like the other suite apps). */
export const TOAST_ANCHOR_GRID: readonly (ToastAnchor | null)[] = [
  'top-left', 'top-center', 'top-right',
  'center-left', null, 'center-right',
  'bottom-left', 'bottom-center', 'bottom-right',
];

export const DEFAULT_TOAST_KEYS: readonly LockKeyId[] = ['caps', 'num', 'scroll', 'insert'];
export const DEFAULT_TOAST_ANCHOR: ToastAnchor = 'top-right';
export const DEFAULT_TOAST_MONITOR: ToastMonitor = 'cursor';
export const DEFAULT_TOAST_DURATION_MS = 2500;
export const TOAST_DURATION_MIN_MS = 1000;
export const TOAST_DURATION_MAX_MS = 10000;
/** A duration of 0 keeps the toast on screen until the user closes it. */
export const TOAST_DURATION_PERSISTENT_MS = 0;
export const DEFAULT_TOAST_OPACITY = 80;
export const TOAST_OPACITY_MIN = 30;
export const TOAST_OPACITY_MAX = 100;

// Window geometry shared by the main process (placement) and toast.css.
// The transparent padding around the card leaves room for the drop shadow:
// the largest blur (40px) plus the 18px vertical offset fades out inside
// 60px, so the shadow is never clipped by the window edges. Keep in sync with
// `.shell { padding }` in public/toast.css.
export const TOAST_EDGE_MARGIN = 8;
export const TOAST_CARD_WIDTH = 344;
export const TOAST_CARD_HEIGHT = 88;
export const TOAST_SHADOW_PAD = 60;
export const TOAST_WINDOW_WIDTH = TOAST_CARD_WIDTH + TOAST_SHADOW_PAD * 2;
export const TOAST_WINDOW_HEIGHT = TOAST_CARD_HEIGHT + TOAST_SHADOW_PAD * 2;

export function isLockKeyId(value: unknown): value is LockKeyId {
  return typeof value === 'string' && (LOCK_KEY_IDS as readonly string[]).includes(value);
}

/** Reads a boolean setting saved as 'true'/'false'; anything else uses the fallback. */
export function parseBooleanSetting(value: unknown, fallback: boolean): boolean {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return fallback;
}

/** The toast is on by default; only an explicit false/'false' disables it. */
export function parseToastEnabled(value: unknown): boolean {
  return parseBooleanSetting(value, true);
}

/**
 * Parses the enabled lock keys from a JSON array, an array or a comma list.
 * Unknown names are ignored and the result keeps LOCK_KEY_IDS order. An
 * explicit empty array disables every key; an absent or invalid value falls
 * back to all lock keys.
 */
export function parseToastKeys(value: unknown): LockKeyId[] {
  let raw: unknown = value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [...DEFAULT_TOAST_KEYS];
    if (trimmed.startsWith('[')) {
      try {
        raw = JSON.parse(trimmed);
      } catch {
        return [...DEFAULT_TOAST_KEYS];
      }
    } else {
      raw = trimmed.split(',');
    }
  }
  if (!Array.isArray(raw)) return [...DEFAULT_TOAST_KEYS];
  if (raw.length === 0) return [];
  const candidates = raw.map(item => (typeof item === 'string' ? item.trim().toLowerCase() : item));
  const requested = new Set(candidates.filter(isLockKeyId));
  if (requested.size === 0) return [...DEFAULT_TOAST_KEYS];
  return LOCK_KEY_IDS.filter(key => requested.has(key));
}

/** Canonical JSON string for the enabled lock keys setting. */
export function serializeToastKeys(keys: unknown): string {
  return JSON.stringify(parseToastKeys(keys));
}

export function parseToastAnchor(value: unknown): ToastAnchor {
  return typeof value === 'string' && (TOAST_ANCHORS as readonly string[]).includes(value)
    ? value as ToastAnchor
    : DEFAULT_TOAST_ANCHOR;
}

export type ToastAnchorMap = Record<string, ToastAnchor>;

/** Parses a per-display anchor map (JSON string or object), dropping invalid entries. */
export function parseToastAnchorMap(value: unknown): ToastAnchorMap {
  let raw: unknown = value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return {};
    try {
      raw = JSON.parse(trimmed);
    } catch {
      return {};
    }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: ToastAnchorMap = {};
  for (const [rawKey, rawValue] of Object.entries(raw as Record<string, unknown>)) {
    const key = String(rawKey).trim();
    if (!key || key.length > 64) continue;
    if (typeof rawValue !== 'string' || !(TOAST_ANCHORS as readonly string[]).includes(rawValue)) continue;
    result[key] = rawValue as ToastAnchor;
  }
  return result;
}

/** Canonical JSON for the per-display anchor map (keys sorted for stable diffs). */
export function serializeToastAnchorMap(value: unknown): string {
  const map = parseToastAnchorMap(value);
  const sorted: ToastAnchorMap = {};
  for (const key of Object.keys(map).sort()) sorted[key] = map[key];
  return JSON.stringify(sorted);
}

/** Anchor for a display: its saved corner, or the default anchor when unset. */
export function resolveToastAnchor(
  anchors: unknown,
  fallback: unknown,
  displayId: string | number | null | undefined,
): ToastAnchor {
  const safeFallback = parseToastAnchor(fallback);
  if (displayId === null || displayId === undefined) return safeFallback;
  return parseToastAnchorMap(anchors)[String(displayId)] ?? safeFallback;
}

/** Human-readable monitor name for the settings card. */
export function formatToastDisplayLabel(label: unknown, index: number): string {
  const raw = typeof label === 'string' ? label.trim() : '';
  if (raw) {
    const match = /^(?:\\\\\.\\)?DISPLAY(\d+)$/i.exec(raw);
    if (match) return `Monitor ${match[1]}`;
    return raw;
  }
  const position = Number.isFinite(index) ? Math.max(0, Math.round(index)) : 0;
  return `Monitor ${position + 1}`;
}

export function parseToastMonitor(value: unknown): ToastMonitor {
  return value === 'primary' || value === 'cursor' ? value : DEFAULT_TOAST_MONITOR;
}

export function parseToastDurationMs(value: unknown): number {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
    return DEFAULT_TOAST_DURATION_MS;
  }
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULT_TOAST_DURATION_MS;
  if (n === TOAST_DURATION_PERSISTENT_MS) return TOAST_DURATION_PERSISTENT_MS;
  return Math.round(Math.min(TOAST_DURATION_MAX_MS, Math.max(TOAST_DURATION_MIN_MS, n)));
}

/** True when the toast stays on screen until the user dismisses it. */
export function isPersistentToastDuration(durationMs: unknown): boolean {
  return parseToastDurationMs(durationMs) === TOAST_DURATION_PERSISTENT_MS;
}

export function parseToastOpacity(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULT_TOAST_OPACITY;
  return Math.round(Math.min(TOAST_OPACITY_MAX, Math.max(TOAST_OPACITY_MIN, n)));
}

export function isToastKeyEnabled(keys: unknown, key: LockKeyId): boolean {
  return parseToastKeys(keys).includes(key);
}

/** True when the toast is enabled and at least one lock key is selected. */
export function isToastActive(enabled: unknown, keys: unknown): boolean {
  return parseToastEnabled(enabled) && parseToastKeys(keys).length > 0;
}

/** Every persisted setting that controls the lock keys toast. */
export interface LockToastSettings {
  enabled: boolean;
  keys: LockKeyId[];
  anchor: ToastAnchor;
  anchors: ToastAnchorMap;
  monitor: ToastMonitor;
  durationMs: number;
  opacity: number;
  showSettingsButton: boolean;
  animations: boolean;
  hideFullscreen: boolean;
}

export const DEFAULT_LOCK_TOAST_SETTINGS: LockToastSettings = {
  enabled: true,
  keys: [...DEFAULT_TOAST_KEYS],
  anchor: DEFAULT_TOAST_ANCHOR,
  anchors: {},
  monitor: DEFAULT_TOAST_MONITOR,
  durationMs: DEFAULT_TOAST_DURATION_MS,
  opacity: DEFAULT_TOAST_OPACITY,
  showSettingsButton: true,
  animations: true,
  hideFullscreen: true,
};

/** Maps each LockToastSettings field to the key used in the settings table. */
export const LOCK_TOAST_SETTING_KEYS = {
  enabled: 'caps_lock_toast_enabled',
  keys: 'caps_lock_toast_keys',
  anchor: 'caps_lock_toast_anchor',
  anchors: 'caps_lock_toast_anchors',
  monitor: 'caps_lock_toast_monitor',
  durationMs: 'caps_lock_toast_duration_ms',
  opacity: 'caps_lock_toast_opacity',
  showSettingsButton: 'caps_lock_toast_show_settings_button',
  animations: 'caps_lock_toast_animations',
  hideFullscreen: 'caps_lock_toast_hide_fullscreen',
} as const satisfies Record<keyof LockToastSettings, string>;

/** Parses a single persisted toast setting into a partial settings patch. */
export function parseLockToastSetting(key: string, value: unknown): Partial<LockToastSettings> | null {
  switch (key) {
    case LOCK_TOAST_SETTING_KEYS.enabled:
      return { enabled: parseToastEnabled(value) };
    case LOCK_TOAST_SETTING_KEYS.keys:
      return { keys: parseToastKeys(value) };
    case LOCK_TOAST_SETTING_KEYS.anchor:
      return { anchor: parseToastAnchor(value) };
    case LOCK_TOAST_SETTING_KEYS.anchors:
      return { anchors: parseToastAnchorMap(value) };
    case LOCK_TOAST_SETTING_KEYS.monitor:
      return { monitor: parseToastMonitor(value) };
    case LOCK_TOAST_SETTING_KEYS.durationMs:
      return { durationMs: parseToastDurationMs(value) };
    case LOCK_TOAST_SETTING_KEYS.opacity:
      return { opacity: parseToastOpacity(value) };
    case LOCK_TOAST_SETTING_KEYS.showSettingsButton:
      return { showSettingsButton: parseBooleanSetting(value, true) };
    case LOCK_TOAST_SETTING_KEYS.animations:
      return { animations: parseBooleanSetting(value, true) };
    case LOCK_TOAST_SETTING_KEYS.hideFullscreen:
      return { hideFullscreen: parseBooleanSetting(value, true) };
    default:
      return null;
  }
}

/** Serializes one toast setting field for `settings:set`. */
export function serializeLockToastSetting<K extends keyof LockToastSettings>(
  field: K,
  value: LockToastSettings[K],
): string {
  switch (field) {
    case 'enabled':
      return String(parseToastEnabled(value));
    case 'keys':
      return serializeToastKeys(value);
    case 'anchor':
      return parseToastAnchor(value);
    case 'anchors':
      return serializeToastAnchorMap(value);
    case 'monitor':
      return parseToastMonitor(value);
    case 'durationMs':
      return String(parseToastDurationMs(value));
    case 'opacity':
      return String(parseToastOpacity(value));
    case 'showSettingsButton':
      return String(parseBooleanSetting(value, true));
    default:
      return String(parseBooleanSetting(value, true));
  }
}

/** Reads every toast setting from a settings record, applying defaults. */
export function parseLockToastSettings(values: Record<string, string | null | undefined>): LockToastSettings {
  const read = (key: string): string | null | undefined => values[key];
  return {
    enabled: parseToastEnabled(read(LOCK_TOAST_SETTING_KEYS.enabled)),
    keys: parseToastKeys(read(LOCK_TOAST_SETTING_KEYS.keys)),
    anchor: parseToastAnchor(read(LOCK_TOAST_SETTING_KEYS.anchor)),
    anchors: parseToastAnchorMap(read(LOCK_TOAST_SETTING_KEYS.anchors)),
    monitor: parseToastMonitor(read(LOCK_TOAST_SETTING_KEYS.monitor)),
    durationMs: parseToastDurationMs(read(LOCK_TOAST_SETTING_KEYS.durationMs)),
    opacity: parseToastOpacity(read(LOCK_TOAST_SETTING_KEYS.opacity)),
    showSettingsButton: parseBooleanSetting(read(LOCK_TOAST_SETTING_KEYS.showSettingsButton), true),
    animations: parseBooleanSetting(read(LOCK_TOAST_SETTING_KEYS.animations), true),
    hideFullscreen: parseBooleanSetting(read(LOCK_TOAST_SETTING_KEYS.hideFullscreen), true),
  };
}

/** Parses the watcher output line "LOCK <caps> <num> <scroll> <insert>". */
export function parseLockKeyStateLine(line: string): LockKeyState | null {
  const match = /^LOCK\s+([01])\s+([01])\s+([01])(?:\s+([01]))?\s*$/i.exec(String(line).trim());
  if (!match) return null;
  return {
    caps: match[1] === '1',
    num: match[2] === '1',
    scroll: match[3] === '1',
    insert: match[4] === '1',
  };
}

/** Parses the watcher output line "FULLSCREEN <0|1>". */
export function parseFullscreenStateLine(line: string): boolean | null {
  const match = /^FULLSCREEN\s+([01])\s*$/i.exec(String(line).trim());
  if (!match) return null;
  return match[1] === '1';
}

/**
 * Returns the keys whose state changed since the previous reading. A null
 * previous state is the watcher baseline and never produces notifications.
 */
export function diffLockKeyStates(previous: LockKeyState | null, next: LockKeyState): LockKeyChange[] {
  if (!previous) return [];
  const changes: LockKeyChange[] = [];
  for (const key of LOCK_KEY_IDS) {
    if (previous[key] !== next[key]) changes.push({ key, active: next[key] });
  }
  return changes;
}

/**
 * Keys enabled for notifications whose state changed between two readings.
 * Used by the renderer so the shared lock-key sound follows the same keys as
 * the toast; a null previous reading is a baseline and never reports changes.
 */
export function changedNotifiedLockKeys(
  previous: LockKeyState | null,
  next: LockKeyState,
  notified: readonly LockKeyId[],
): LockKeyId[] {
  if (!previous) return [];
  return LOCK_KEY_IDS.filter(key => previous[key] !== next[key] && notified.includes(key));
}

/**
 * True when a screen point falls inside the toast card, excluding the
 * transparent shadow padding around it.
 */
export function isPointInsideToastCard(
  point: { x: number; y: number },
  windowBounds: RectLike,
  pad = TOAST_SHADOW_PAD,
): boolean {
  const left = windowBounds.x + pad;
  const top = windowBounds.y + pad;
  const right = windowBounds.x + windowBounds.width - pad;
  const bottom = windowBounds.y + windowBounds.height - pad;
  return point.x >= left && point.x <= right && point.y >= top && point.y <= bottom;
}

/**
 * Top-left corner of the toast window for the given anchor inside a display's
 * work area. Coordinates are clamped so the window never leaves the display
 * even on very small work areas.
 */
export function computeToastBounds(
  workArea: RectLike,
  windowSize: { width: number; height: number },
  anchor: ToastAnchor,
  margin = TOAST_EDGE_MARGIN,
): RectLike {
  const width = Math.round(windowSize.width);
  const height = Math.round(windowSize.height);
  const maxX = workArea.x + Math.max(0, workArea.width - width);
  const maxY = workArea.y + Math.max(0, workArea.height - height);
  let x: number;
  if (anchor.endsWith('-left')) {
    x = workArea.x + margin;
  } else if (anchor.endsWith('-right')) {
    x = workArea.x + workArea.width - width - margin;
  } else {
    x = workArea.x + Math.round((workArea.width - width) / 2);
  }
  const y = anchor.startsWith('top')
    ? workArea.y + margin
    : anchor.startsWith('bottom')
      ? workArea.y + workArea.height - height - margin
      : workArea.y + Math.round((workArea.height - height) / 2);
  return {
    x: Math.round(Math.min(maxX, Math.max(workArea.x, x))),
    y: Math.round(Math.min(maxY, Math.max(workArea.y, y))),
    width,
    height,
  };
}
