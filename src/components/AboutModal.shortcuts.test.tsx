// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AboutModal from './AboutModal';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('About modal shortcuts entry', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    vi.stubGlobal('cyberNotesAPI', {
      getVersions: vi.fn().mockResolvedValue({
        app: '1.20.0', electron: '42', chrome: '142', node: '22', platform: 'win32', arch: 'x64', osRelease: '11', osType: 'Windows_NT',
      }),
      getSetting: vi.fn().mockResolvedValue('false'),
      starRepository: vi.fn().mockResolvedValue('opened'),
      checkForUpdates: vi.fn().mockResolvedValue({ ok: true, available: false }),
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('opens the shortcuts sheet from the About dialog', async () => {
    const onOpenShortcuts = vi.fn();
    await act(async () => root.render(
      <AboutModal language="es" onClose={vi.fn()} onOpenShortcuts={onOpenShortcuts} />,
    ));
    const button = [...container.querySelectorAll<HTMLButtonElement>('button')]
      .find(el => el.textContent?.includes('Atajos de teclado'));
    expect(button).toBeDefined();
    await act(async () => { button!.click(); });
    expect(onOpenShortcuts).toHaveBeenCalledTimes(1);
  });
});
