import { describe, expect, it, vi } from 'vitest';
import { applyWindowsSnapFallback, type SnapWindow } from './windowGestures';

function fakeWindow(state: { maximized?: boolean; destroyed?: boolean; fullScreen?: boolean; minimizable?: boolean; maximizable?: boolean } = {}) {
  const win = {
    isDestroyed: () => !!state.destroyed,
    isFullScreen: () => !!state.fullScreen,
    isMaximizable: () => state.maximizable !== false,
    isMinimizable: () => state.minimizable !== false,
    isMaximized: () => !!state.maximized,
    maximize: vi.fn(() => { state.maximized = true; }),
    unmaximize: vi.fn(() => { state.maximized = false; }),
    minimize: vi.fn(),
  } satisfies SnapWindow;
  return win;
}

describe('Windows snap fallback', () => {
  it('minimizes a normal window on Win+ArrowDown and restores a maximized one', () => {
    const normal = fakeWindow();
    expect(applyWindowsSnapFallback(normal, { type: 'keyDown', meta: true, key: 'ArrowDown', code: 'ArrowDown' })).toBe(true);
    expect(normal.minimize).toHaveBeenCalledOnce();

    const maximized = fakeWindow({ maximized: true });
    expect(applyWindowsSnapFallback(maximized, { type: 'keyDown', meta: true, key: 'ArrowDown', code: 'ArrowDown' })).toBe(true);
    expect(maximized.unmaximize).toHaveBeenCalledOnce();
    expect(maximized.minimize).not.toHaveBeenCalled();
  });

  it('maximizes on Win+ArrowUp and accepts legacy short key names', () => {
    const normal = fakeWindow();
    expect(applyWindowsSnapFallback(normal, { type: 'keyDown', meta: true, key: 'ArrowUp' })).toBe(true);
    expect(normal.maximize).toHaveBeenCalledOnce();

    const legacy = fakeWindow();
    expect(applyWindowsSnapFallback(legacy, { type: 'keyDown', meta: true, key: 'Down' })).toBe(true);
    expect(legacy.minimize).toHaveBeenCalledOnce();
  });

  it('ignores unrelated keys, modifiers, key repeats and unavailable windows', () => {
    const normal = fakeWindow();
    expect(applyWindowsSnapFallback(normal, { type: 'keyDown', meta: true, key: 'ArrowLeft' })).toBe(false);
    expect(applyWindowsSnapFallback(normal, { type: 'keyDown', meta: false, key: 'ArrowDown' })).toBe(false);
    expect(applyWindowsSnapFallback(normal, { type: 'keyDown', meta: true, control: true, key: 'ArrowDown' })).toBe(false);
    expect(applyWindowsSnapFallback(normal, { type: 'keyUp', meta: true, key: 'ArrowDown' })).toBe(false);
    expect(applyWindowsSnapFallback(fakeWindow({ destroyed: true }), { type: 'keyDown', meta: true, key: 'ArrowDown' })).toBe(false);
    expect(applyWindowsSnapFallback(fakeWindow({ fullScreen: true }), { type: 'keyDown', meta: true, key: 'ArrowDown' })).toBe(false);
    expect(applyWindowsSnapFallback(fakeWindow({ minimizable: false, maximizable: false }), { type: 'keyDown', meta: true, key: 'ArrowDown' })).toBe(false);
    expect(normal.minimize).not.toHaveBeenCalled();
  });
});
