// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { getLastPointerPosition, getLastPointerTarget, recordPointerEvent, resetPointerState } from './pointerState';

describe('pointer state', () => {
  beforeEach(() => resetPointerState());

  it('tracks the latest pointer position and target in the current window', () => {
    const button = document.createElement('button');
    document.body.appendChild(button);
    const listener = (event: MouseEvent) => recordPointerEvent(event);
    window.addEventListener('mousedown', listener);
    try {
      button.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 12, clientY: 34 }));
    } finally {
      window.removeEventListener('mousedown', listener);
      button.remove();
    }
    expect(getLastPointerPosition()).toEqual({ x: 12, y: 34 });
    expect(getLastPointerTarget()).toBe(button);
    expect(getLastPointerPosition({ x: 1, y: 2 })).toEqual({ x: 12, y: 34 });
    expect(getLastPointerTarget()?.className).toBe('');
  });

  it('falls back when the recorded target is not an element', () => {
    recordPointerEvent(new MouseEvent('mousedown', { clientX: 4, clientY: 5 }));
    expect(getLastPointerPosition({ x: 9, y: 9 })).toEqual({ x: 4, y: 5 });
    expect(getLastPointerTarget()).toBeNull();
  });
});
