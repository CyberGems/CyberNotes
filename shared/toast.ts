// Pure logic for the Lock keys toast overlay (no fs, Electron or Node):
// settings parsing, lock-state transitions and screen anchoring, testable in
// Vitest and shared by the main process and the renderer.

export type LockKeyId = 'caps' | 'num' | 'scroll';

export type ToastAnchor =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type ToastMonitor = 'cursor' | 'primary';

export interface LockKeyState {
  caps: boolean;
  num: boolean;
  scroll: boolean;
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

export const LOCK_KEY_IDS: readonly LockKeyId[] = ['caps', 'num', 'scroll'];
export const TOAST_ANCHORS: readonly ToastAnchor[] = [
  'top-left',
  'top-center',
  'top-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
];

export const DEFAULT_TOAST_KEYS: readonly LockKeyId[] = ['caps', 'num', 'scroll'];
export const DEFAULT_TOAST_ANCHOR: ToastAnchor = 'top-right';
export const DEFAULT_TOAST_MONITOR: ToastMonitor = 'cursor';
export const DEFAULT_TOAST_DURATION_MS = 2500;
export const TOAST_DURATION_MIN_MS = 1000;
export const TOAST_DURATION_MAX_MS = 10000;
export const DEFAULT_TOAST_OPACITY = 80;
export const TOAST_OPACITY_MIN = 30;
export const TOAST_OPACITY_MAX = 100;

// Window geometry shared by the main process (placement) and toast.css.
// The transparent padding around the card leaves room for the drop shadow.
export const TOAST_EDGE_MARGIN = 8;
export const TOAST_CARD_WIDTH = 344;
export const TOAST_CARD_HEIGHT = 88;
export const TOAST_SHADOW_PAD = 20;
export const TOAST_WINDOW_WIDTH = TOAST_CARD_WIDTH + TOAST_SHADOW_PAD * 2;
export const TOAST_WINDOW_HEIGHT = TOAST_CARD_HEIGHT + TOAST_SHADOW_PAD * 2;

function isLockKeyId(value: unknown): value is LockKeyId {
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

export function parseToastMonitor(value: unknown): ToastMonitor {
  return value === 'primary' || value === 'cursor' ? value : DEFAULT_TOAST_MONITOR;
}

export function parseToastDurationMs(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULT_TOAST_DURATION_MS;
  return Math.round(Math.min(TOAST_DURATION_MAX_MS, Math.max(TOAST_DURATION_MIN_MS, n)));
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

/** Parses the watcher output line "LOCK <caps> <num> <scroll>". */
export function parseLockKeyStateLine(line: string): LockKeyState | null {
  const match = /^LOCK\s+([01])\s+([01])\s+([01])\s*$/i.exec(String(line).trim());
  if (!match) return null;
  return { caps: match[1] === '1', num: match[2] === '1', scroll: match[3] === '1' };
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
  if (anchor === 'top-left' || anchor === 'bottom-left') {
    x = workArea.x + margin;
  } else if (anchor === 'top-right' || anchor === 'bottom-right') {
    x = workArea.x + workArea.width - width - margin;
  } else {
    x = workArea.x + Math.round((workArea.width - width) / 2);
  }
  const y = anchor.startsWith('top')
    ? workArea.y + margin
    : workArea.y + workArea.height - height - margin;
  return {
    x: Math.round(Math.min(maxX, Math.max(workArea.x, x))),
    y: Math.round(Math.min(maxY, Math.max(workArea.y, y))),
    width,
    height,
  };
}
