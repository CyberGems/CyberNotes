// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import Tooltip from './Tooltip';
import { restoreFocusWithoutTooltip } from '../utils/focusModality';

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

  it('shows on keyboard focus (not only hover) and hides on blur, linked via aria-describedby', async () => {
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
      // Keyboard navigation sets the input modality before focus moves.
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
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

  it('does not show on focus restored after pointer interaction (closing a dialog)', async () => {
    await act(async () => {
      root.render(
        <Tooltip label="General settings (Ctrl+,)" delay={0}>
          <button type="button" aria-label="Settings">S</button>
        </Tooltip>,
      );
    });

    const button = container.querySelector<HTMLButtonElement>('button')!;
    await act(async () => {
      window.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      window.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      // A dialog closing returns focus programmatically to its trigger.
      button.focus();
      await new Promise(resolve => setTimeout(resolve, 10));
    });
    expect(document.querySelector('[role="tooltip"]')).toBeNull();

    // Keyboard focus still works after the pointer interaction.
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      button.blur();
      button.focus();
      await new Promise(resolve => setTimeout(resolve, 10));
    });
    expect(document.querySelector('[role="tooltip"]')).not.toBeNull();
  });

  it('still shows the tooltip when a text field is focused with the pointer', async () => {
    await act(async () => {
      root.render(
        <Tooltip label="Press Esc to clear" delay={0}>
          <input type="search" aria-label="Search" />
        </Tooltip>,
      );
    });

    const input = container.querySelector<HTMLInputElement>('input')!;
    await act(async () => {
      window.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      input.focus();
      await new Promise(resolve => setTimeout(resolve, 10));
    });
    expect(document.querySelector('[role="tooltip"]')?.textContent).toContain('Esc');
  });

  it('hides a keyboard-focused tooltip as soon as the pointer moves elsewhere', async () => {
    await act(async () => {
      root.render(
        <Tooltip label="More options" delay={0}>
          <button type="button" aria-label="More">...</button>
        </Tooltip>,
      );
    });

    const button = container.querySelector<HTMLButtonElement>('button')!;
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      button.focus();
      await new Promise(resolve => setTimeout(resolve, 10));
    });
    expect(document.querySelector('[role="tooltip"]')).not.toBeNull();

    await act(async () => {
      // Moving the pointer over another control (not the anchor) hides it so
      // the neighboring button can show its own tooltip.
      document.body.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
    });
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });

  it('never shows a tooltip for focus restored programmatically by a closing dialog, even on text fields', async () => {
    await act(async () => {
      root.render(
        <Tooltip label="Press Esc to clear" delay={0}>
          <input type="search" aria-label="Search" />
        </Tooltip>,
      );
    });
    const input = container.querySelector<HTMLInputElement>('input')!;
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      restoreFocusWithoutTooltip(input);
      await new Promise(resolve => setTimeout(resolve, 10));
    });
    expect(document.activeElement).toBe(input);
    expect(document.querySelector('[role="tooltip"]')).toBeNull();

    // A real pointer focus on the same field still shows the hint.
    await act(async () => {
      window.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      input.blur();
      input.focus();
      await new Promise(resolve => setTimeout(resolve, 10));
    });
    expect(document.querySelector('[role="tooltip"]')?.textContent).toContain('Esc');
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
