// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import Tooltip from './Tooltip';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('Tooltip keyboard support', () => {
  let root: ReturnType<typeof createRoot>;
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.querySelectorAll('[role="tooltip"]').forEach(el => el.remove());
  });

  it('shows on focus (not only hover) and hides on blur, linked via aria-describedby', async () => {
    await act(async () => {
      root.render(
        <Tooltip label="Bold (Control+B)" delay={0}>
          <button type="button" aria-label="Bold">B</button>
        </Tooltip>,
      );
    });

    const button = container.querySelector<HTMLButtonElement>('button')!;
    expect(button).not.toBeNull();
    const describedBy = button.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(document.querySelector('[role="tooltip"]')).toBeNull();

    await act(async () => {
      button.focus();
      await new Promise(resolve => setTimeout(resolve, 10));
    });

    const tip = document.querySelector<HTMLElement>('[role="tooltip"]');
    expect(tip).not.toBeNull();
    expect(tip!.id).toBe(describedBy);
    expect(tip!.textContent).toContain('Bold');

    await act(async () => {
      button.blur();
    });
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });

  it('does not override an existing aria-describedby on the child', async () => {
    await act(async () => {
      root.render(
        <Tooltip label="Hint" delay={0}>
          <button type="button" aria-label="Thing" aria-describedby="existing-desc">?</button>
        </Tooltip>,
      );
    });

    const button = container.querySelector<HTMLButtonElement>('button')!;
    expect(button.getAttribute('aria-describedby')).toBe('existing-desc');
  });
});
