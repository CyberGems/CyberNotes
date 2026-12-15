// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ChangeCaseSelect } from './NoteEditor';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('ChangeCaseSelect', () => {
  let root: ReturnType<typeof createRoot>;
  let container: HTMLDivElement;
  const editor = {} as Parameters<typeof ChangeCaseSelect>[0]['editor'];

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.querySelectorAll('[data-word-menu]').forEach(el => el.remove());
  });

  async function render(disabled: boolean) {
    await act(async () => root.render(
      <ChangeCaseSelect editor={editor} language="es" hideTooltip disabled={disabled} />,
    ));
  }

  it('is disabled and does not open its menu when there is no selected text', async () => {
    await render(true);
    const trigger = container.querySelector<HTMLButtonElement>('[data-word-combo="changecase"]')!;
    expect(trigger.disabled).toBe(true);
    await act(async () => trigger.click());
    expect(document.querySelector('[data-word-menu]')).toBeNull();
  });

  it('enables the trigger with a selection and closes the menu if the selection goes away', async () => {
    await render(false);
    const trigger = container.querySelector<HTMLButtonElement>('[data-word-combo="changecase"]')!;
    expect(trigger.disabled).toBe(false);
    await act(async () => trigger.click());
    expect(document.querySelector('[data-word-menu]')).not.toBeNull();
    await render(true);
    expect(document.querySelector('[data-word-menu]')).toBeNull();
  });
});
