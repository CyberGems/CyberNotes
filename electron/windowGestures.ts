export interface SnapWindow {
  isDestroyed(): boolean;
  isFullScreen(): boolean;
  isMaximizable(): boolean;
  isMinimizable(): boolean;
  isMaximized(): boolean;
  maximize(): void;
  unmaximize(): void;
  minimize(): void;
}

export interface SnapInput {
  type?: string;
  meta?: boolean;
  alt?: boolean;
  control?: boolean;
  shift?: boolean;
  key?: string;
  code?: string;
}

/**
 * Win+Up / Win+Down are Windows gestures: the shell performs them and the key
 * never reaches the app. A frameless window can be left out of them, so the
 * same action runs here when the key does arrive, instead of doing nothing.
 * Electron reports DOM key names ("ArrowUp"/"ArrowDown"); the short names are
 * accepted too for older inputs.
 */
export function applyWindowsSnapFallback(win: SnapWindow, input: SnapInput): boolean {
  if (input.type !== 'keyDown' || !input.meta) return false;
  if (input.alt || input.control || input.shift) return false;
  const direction = input.key === 'ArrowUp' || input.key === 'Up' || input.code === 'ArrowUp'
    ? 'up'
    : input.key === 'ArrowDown' || input.key === 'Down' || input.code === 'ArrowDown'
      ? 'down'
      : null;
  if (!direction) return false;
  if (win.isDestroyed() || win.isFullScreen()) return false;
  if (!win.isMaximizable() && !win.isMinimizable()) return false;

  if (direction === 'up') {
    if (win.isMaximizable() && !win.isMaximized()) win.maximize();
  } else if (win.isMaximized()) {
    win.unmaximize();
  } else if (win.isMinimizable()) {
    win.minimize();
  }
  return true;
}
