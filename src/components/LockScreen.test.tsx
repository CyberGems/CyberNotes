// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LockScreen from './LockScreen';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('lock screen branding and polish', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    vi.stubGlobal('cyberNotesAPI', {
      hasPassword: vi.fn().mockResolvedValue(true),
      getSetting: vi.fn().mockResolvedValue('password'),
      hasRecoveryCode: vi.fn().mockResolvedValue(false),
      getVersions: vi.fn().mockResolvedValue({ app: '1.20.0' }),
      isMaximized: vi.fn().mockResolvedValue(false),
      onMaximizedState: () => () => {},
      checkCapsLock: vi.fn().mockResolvedValue(false),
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

  it('uses the two-tone app name, lowercase version prefix and a higher contrast Enter badge', async () => {
    await act(async () => root.render(<LockScreen language="es" onUnlock={vi.fn()} />));
    expect(container.querySelector('img.lock-screen-icon')).toBeNull();
    const icon = container.querySelector('svg.lock-screen-icon');
    expect(icon).not.toBeNull();
    expect(icon!.outerHTML).toContain('var(--brand-base');
    expect(icon!.outerHTML).toContain('var(--brand-mid');
    expect(icon!.outerHTML).toContain('var(--brand-line');

    const title = container.querySelector('h1')!;
    expect(title.textContent).toBe('CyberNotes');
    const prefix = title.querySelector<HTMLElement>('.branding-prefix')!;
    expect(prefix.textContent).toBe('Cyber');
    const suffix = title.querySelector<HTMLElement>('.branding-suffix')!;
    expect(suffix.textContent).toBe('Notes');
    expect(suffix.style.color).toContain('--brand-wordmark-suffix');
    expect(title.style.background).not.toContain('gradient');
    expect(title.style.webkitTextFillColor).not.toBe('transparent');

    const version = [...container.querySelectorAll('div')].find(el => el.textContent === 'v1.20.0');
    expect(version).toBeDefined();
    expect(version!.style.textTransform).not.toBe('uppercase');

    const submit = container.querySelector<HTMLButtonElement>('button.lock-screen-submit')!;
    const enter = submit.querySelector('.modal-key')!;
    expect(enter).not.toBeNull();
    expect((enter.parentElement as HTMLElement).style.opacity).toBe('');
    const styles = container.querySelector('style')!.textContent!;
    expect(styles).toContain('.lock-screen-submit .modal-key');
    expect(styles).toContain('lockConicSpin 30s linear infinite');
    expect(styles).toContain('lockLogoPulse 3.6s ease-in-out infinite');
  });
});
