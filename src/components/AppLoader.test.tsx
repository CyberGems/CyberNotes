// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import indexHtml from '../../index.html?raw';
import AppLoader from './AppLoader';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('AppLoader and startup pre-loader branding', () => {
  let container: HTMLDivElement | null = null;
  let root: ReturnType<typeof createRoot> | null = null;

  afterEach(() => {
    if (root) act(() => root!.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it('renders the adaptive SVG mark and tinted wordmark suffix in AppLoader', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root!.render(<AppLoader language="en" />));

    expect(container.querySelector('img[src="icon.png"]')).toBeNull();
    const svg = container.querySelector('svg.app-loader-icon');
    expect(svg).not.toBeNull();
    expect(svg!.outerHTML).toContain('var(--brand-mid');
    const suffix = container.querySelector<HTMLElement>('.branding-suffix')!;
    expect(suffix.textContent).toBe('Notes');
    expect(suffix.style.color).toContain('--brand-wordmark-suffix');
    expect(container.querySelector('.branding-prefix')?.textContent).toBe('Cyber');
  });

  it('renders the adaptive inline SVG and wordmark suffix in index.html pre-loader while keeping the OS favicon', () => {
    const html = indexHtml;
    expect(html).toContain('<link rel="icon" type="image/png" href="icon.png" />');

    const doc = new DOMParser().parseFromString(html, 'text/html');
    const preLoader = doc.querySelector('.pre-loader-container');
    expect(preLoader).not.toBeNull();
    expect(preLoader!.querySelector('img[src="icon.png"]')).toBeNull();
    const svg = preLoader!.querySelector('svg.pre-loader-icon');
    expect(svg).not.toBeNull();
    expect(svg!.outerHTML).toContain('var(--brand-mid');
    expect(preLoader!.querySelector('.pre-loader-title-prefix')?.textContent).toBe('Cyber');
    expect(preLoader!.querySelector('.pre-loader-title-suffix')?.textContent).toBe('Notes');
    expect(html).toMatch(/\.pre-loader-title-suffix\s*\{[^}]*--brand-wordmark-suffix/);
  });
});
