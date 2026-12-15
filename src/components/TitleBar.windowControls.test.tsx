// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TitleBar from './TitleBar';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('./WelcomeGreeting', () => ({ default: () => null }));

describe('window control tooltips', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(window, 'cyberNotesAPI', {
      configurable: true,
      value: {
        isMaximized: vi.fn().mockResolvedValue(true),
        onMaximizedState: () => () => {},
      },
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.querySelectorAll('[role="tooltip"]').forEach(el => el.remove());
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('keeps the Win+Down shortcut on the Minimize tooltip even when maximized', async () => {
    await act(async () => root.render(<TitleBar language="es" />));
    const minimize = container.querySelector<HTMLButtonElement>('button[aria-label="Minimizar"]');
    expect(minimize).not.toBeNull();
    await act(async () => {
      minimize!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      vi.advanceTimersByTime(300);
    });
    const tip = document.querySelector<HTMLElement>('[role="tooltip"]');
    expect(tip?.textContent).toContain('Minimizar');
    expect(tip?.textContent).toContain('Win+↓');
  });
});
