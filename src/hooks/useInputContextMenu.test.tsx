// @vitest-environment jsdom
import { act, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useInputContextMenu } from './useInputContextMenu';
import { TRANSLATIONS } from '../languages';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Harness({ type = 'text', value = 'alpha beta' }: { type?: string, value?: string }) {
  const menu = useInputContextMenu('en');
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div>
      <input ref={ref} type={type} defaultValue={value} onContextMenu={menu.onContextMenu} />
      {menu.menu}
    </div>
  );
}

function openMenu(host: HTMLElement) {
  const input = host.querySelector('input')!;
  act(() => {
    input.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
  });
  return input;
}

describe('shared text field context menu', () => {
  let host: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: { readText: vi.fn().mockResolvedValue('clipboard text') },
    });
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('opens on right click with the seven documented actions and a labelled menu role', async () => {
    await act(async () => root.render(<Harness />));
    openMenu(host);
    const menu = document.querySelector('[role="menu"]')!;
    expect(menu).not.toBeNull();
    expect(menu.getAttribute('aria-label')).toBe(TRANSLATIONS.en.editor.textFieldActions);
    const labels = [...menu.querySelectorAll('[role="menuitem"]')].map(item => item.textContent);
    expect(labels).toEqual([
      TRANSLATIONS.en.editor.undo,
      TRANSLATIONS.en.editor.redo,
      TRANSLATIONS.en.editor.stickyCut,
      TRANSLATIONS.en.editor.stickyCopy,
      TRANSLATIONS.en.editor.paste,
      TRANSLATIONS.en.editor.stickySelectAll,
      TRANSLATIONS.en.general.delete,
    ]);
  });

  it('closes on Escape without letting the key escape to the surrounding dialog', async () => {
    const dialogKeyDown = vi.fn();
    await act(async () => root.render(<Harness />));
    window.addEventListener('keydown', dialogKeyDown);
    openMenu(host);
    expect(document.querySelector('[role="menu"]')).not.toBeNull();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(dialogKeyDown).not.toHaveBeenCalled();
    window.removeEventListener('keydown', dialogKeyDown);
  });

  it('keeps cut and copy disabled on a password field while undo and redo stay usable', async () => {
    await act(async () => root.render(<Harness type="password" />));
    const input = openMenu(host);
    const password = input as HTMLInputElement;
    password.setSelectionRange(0, 3);
    act(() => {
      input.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
    });
    const items = [...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    const byLabel = (label: string) => items.find(item => item.textContent === label)!;
    expect(byLabel(TRANSLATIONS.en.editor.stickyCut).disabled).toBe(true);
    expect(byLabel(TRANSLATIONS.en.editor.stickyCopy).disabled).toBe(true);
    expect(byLabel(TRANSLATIONS.en.editor.undo).disabled).toBe(false);
    expect(byLabel(TRANSLATIONS.en.editor.redo).disabled).toBe(false);
  });

  it('disables Paste when the clipboard is empty and enables Select all only with content', async () => {
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: { readText: vi.fn().mockResolvedValue('') },
    });
    await act(async () => root.render(<Harness value="" />));
    openMenu(host);
    await act(async () => { await Promise.resolve(); });
    const items = [...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    const byLabel = (label: string) => items.find(item => item.textContent === label)!;
    expect(byLabel(TRANSLATIONS.en.editor.paste).disabled).toBe(true);
    expect(byLabel(TRANSLATIONS.en.editor.stickySelectAll).disabled).toBe(true);
    expect(byLabel(TRANSLATIONS.en.general.delete).disabled).toBe(true);
  });

  it('selects the whole field from Select all and closes the menu', async () => {
    await act(async () => root.render(<Harness />));
    const input = openMenu(host);
    const items = [...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    const selectAll = items.find(item => item.textContent === TRANSLATIONS.en.editor.stickySelectAll)!;
    act(() => { selectAll.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); });
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe('alpha beta'.length);
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });
});
