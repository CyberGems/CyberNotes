// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TrayPinAnimation } from './TrayPinAnimation';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

class FakeImage {
  static instances: FakeImage[] = [];
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  src = '';
  private resolveDecode: (() => void) | null = null;
  private rejectDecode: ((error: Error) => void) | null = null;
  decode = () => new Promise<void>((resolve, reject) => {
    this.resolveDecode = resolve;
    this.rejectDecode = reject;
  });
  resolve() { this.resolveDecode?.(); }
  reject(error: Error) { this.rejectDecode?.(error); }
  constructor() { FakeImage.instances.push(this); }
}

describe('tray pin animation stage', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  const stage = () => container.querySelector('.tray-pin-anim-stage')!;

  beforeEach(() => {
    FakeImage.instances = [];
    vi.stubGlobal('Image', FakeImage as unknown as typeof Image);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root.render(<TrayPinAnimation />));
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it('keeps the stage hidden until the app icon is decoded', async () => {
    const image = FakeImage.instances[0];
    expect(image.src).toBe('icon.png');
    expect(stage().classList.contains('is-ready')).toBe(false);

    await act(async () => {
      image.resolve();
      await Promise.resolve();
    });
    expect(stage().classList.contains('is-ready')).toBe(true);
  });

  it('reveals the stage if the icon fails to decode so it never stays hidden', async () => {
    const image = FakeImage.instances[0];
    await act(async () => {
      image.reject(new Error('decode failed'));
      image.onerror?.();
      await Promise.resolve();
    });
    expect(stage().classList.contains('is-ready')).toBe(true);
  });
});
