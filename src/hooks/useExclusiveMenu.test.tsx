// @vitest-environment jsdom
import { useState } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useExclusiveMenu } from './useExclusiveMenu';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Menu({ id, label, closeOnEscape = false }: { id: string; label: string; closeOnEscape?: boolean }) {
  const [open, setOpen] = useState(false);
  useExclusiveMenu(open, () => setOpen(false), { closeOnEscape });
  return (
    <button id={id} onClick={() => setOpen(true)}>
      {label}:{open ? 'open' : 'closed'}
    </button>
  );
}

describe('useExclusiveMenu', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('closes any other open menu when one opens, including across components', async () => {
    await act(async () => root.render(<><Menu id="first" label="first" /><Menu id="second" label="second" /></>));
    const first = () => container.querySelector<HTMLButtonElement>('#first')!;
    const second = () => container.querySelector<HTMLButtonElement>('#second')!;

    await act(async () => first().click());
    expect(first().textContent).toBe('first:open');
    expect(second().textContent).toBe('second:closed');

    await act(async () => second().click());
    expect(first().textContent).toBe('first:closed');
    expect(second().textContent).toBe('second:open');

    await act(async () => first().click());
    expect(first().textContent).toBe('first:open');
    expect(second().textContent).toBe('second:closed');
  });

  it('keeps its own menu open when it announces itself', async () => {
    await act(async () => root.render(<Menu id="only" label="only" />));
    const only = () => container.querySelector<HTMLButtonElement>('#only')!;
    await act(async () => only().click());
    expect(only().textContent).toBe('only:open');
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    expect(only().textContent).toBe('only:open');
  });

  it('closes the open menu on Escape without letting the key reach the page', async () => {
    await act(async () => root.render(<Menu id="alone" label="alone" closeOnEscape />));
    const alone = () => container.querySelector<HTMLButtonElement>('#alone')!;
    await act(async () => alone().click());
    expect(alone().textContent).toBe('alone:open');
    const pageKey = vi.fn();
    window.addEventListener('keydown', pageKey);
    try {
      await act(async () => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      });
      expect(alone().textContent).toBe('alone:closed');
      expect(pageKey).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', pageKey);
    }
  });
});
