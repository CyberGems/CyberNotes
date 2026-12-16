// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { useDialogFocusTrap } from './ModalActions';
import Tooltip from './Tooltip';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function TestDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  useDialogFocusTrap({ enabled: open, initialFocus: true });
  if (!open) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label="Test dialog">
      <button type="button" className="titlebar-btn" aria-label="Window chrome">×</button>
      <input aria-label="Name" />
      <button type="button" onClick={onClose}>Cerrar</button>
    </div>
  );
}

function Host() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" id="outside" onClick={() => setOpen(true)}>Abrir</button>
      <TestDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

describe('useDialogFocusTrap', () => {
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
  });

  async function openDialog() {
    await act(async () => {
      root.render(<Host />);
    });
    const outside = container.querySelector<HTMLButtonElement>('#outside')!;
    await act(async () => {
      outside.focus();
      outside.click();
    });
    // Let the trap's zero-delay initial-focus timer fire and flush after it.
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    return outside;
  }

  function pressTab(shift = false) {
    const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: shift, bubbles: true, cancelable: true });
    act(() => {
      document.activeElement?.dispatchEvent(event);
    });
    return event;
  }

  it('moves focus to the first field on open, skipping window chrome', async () => {
    await openDialog();
    const input = container.querySelector<HTMLInputElement>('input')!;
    expect(document.activeElement).toBe(input);
  });

  it('wraps Tab from the last control to the first and Shift+Tab back', async () => {
    await openDialog();
    const dialog = container.querySelector<HTMLElement>('[role="dialog"]')!;
    const buttons = dialog.querySelectorAll('button');
    const chrome = buttons[0];
    const close = buttons[1];

    await act(async () => { close.focus(); });
    const tabEvent = pressTab();
    expect(tabEvent.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(chrome);

    pressTab(true);
    expect(document.activeElement).toBe(close);
  });

  it('pulls focus back into the dialog when it is outside', async () => {
    const outside = await openDialog();
    await act(async () => { outside.focus(); });
    expect(document.activeElement).toBe(outside);

    pressTab();
    const dialog = container.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('restores focus to the opener when the dialog closes', async () => {
    const outside = await openDialog();
    const dialog = container.querySelector<HTMLElement>('[role="dialog"]')!;
    const close = dialog.querySelectorAll('button')[1];
    await act(async () => {
      close.click();
    });
    expect(document.activeElement).toBe(outside);
  });

  it('restores focus to a tooltip trigger without leaving its tooltip open', async () => {
    function TooltipHost() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Tooltip label="Abrir" delay={0}>
            <button type="button" id="outside" onClick={() => setOpen(true)}>Abrir</button>
          </Tooltip>
          <TestDialog open={open} onClose={() => setOpen(false)} />
        </>
      );
    }
    await act(async () => { root.render(<TooltipHost />); });
    const outside = container.querySelector<HTMLButtonElement>('#outside')!;
    await act(async () => {
      window.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      window.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      outside.focus();
      outside.click();
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    const close = container.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')[1];
    await act(async () => {
      window.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      close.click();
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    expect(document.activeElement).toBe(outside);
    expect(document.querySelector('[role="tooltip"]')).toBeNull();

    // Keyboard focus still shows the tooltip when the user asks for it.
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      outside.blur();
      outside.focus();
      await new Promise(resolve => setTimeout(resolve, 10));
    });
    expect(document.querySelector('[role="tooltip"]')?.textContent).toContain('Abrir');
  });
});
