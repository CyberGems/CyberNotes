export interface PointerPosition {
  x: number;
  y: number;
}

let lastMousePosition: PointerPosition | null = null;
let lastMouseDownTarget: EventTarget | null = null;

/** Tracks the latest pointer position and mousedown target for this window. */
export function recordPointerEvent(event: MouseEvent): void {
  lastMousePosition = { x: event.clientX, y: event.clientY };
  lastMouseDownTarget = event.target;
}

/** Clears module state (used by tests). */
export function resetPointerState(): void {
  lastMousePosition = null;
  lastMouseDownTarget = null;
}

/** Returns the last tracked pointer position, falling back when no event was seen. */
export function getLastPointerPosition(fallback?: PointerPosition): PointerPosition {
  return lastMousePosition ?? fallback ?? { x: 0, y: 0 };
}

/** Returns the last mousedown target when it is a DOM element (not text/window). */
export function getLastPointerTarget(): HTMLElement | null {
  return lastMouseDownTarget instanceof HTMLElement ? lastMouseDownTarget : null;
}
