// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import overlayScript from '../../public/toast.js?raw';
import overlayHtml from '../../public/toast.html?raw';

const basePayload = {
  key: 'caps',
  active: true,
  labels: {
    caps: 'Caps Lock',
    num: 'Num Lock',
    scroll: 'Scroll Lock',
    insert: 'Insert',
    on: 'On',
    off: 'Off',
    settings: 'Settings',
    close: 'Close',
  },
  themeVars: {},
  colorScheme: 'dark',
  anchor: 'top-right',
  durationMs: 1000,
  persistent: false,
  opacity: 80,
  showSettingsButton: true,
  animations: false,
};

function mountOverlay() {
  const parsed = new DOMParser().parseFromString(overlayHtml, 'text/html');
  document.body.innerHTML = parsed.body.innerHTML;
  const api = {
    onShow: vi.fn(),
    onHover: vi.fn(),
    hidden: vi.fn(),
    cancelPreview: vi.fn(),
    openSettings: vi.fn(),
  };
  (window as unknown as { lockToast: typeof api }).lockToast = api;
  new Function(overlayScript)();
  const show = api.onShow.mock.calls[0]?.[0] as (payload: typeof basePayload) => void;
  const hoverListener = api.onHover.mock.calls[0]?.[0] as ((hovered: boolean) => void) | undefined;
  return {
    api,
    show,
    hoverListener,
    card: document.getElementById('card') as HTMLDivElement,
    title: document.getElementById('title') as HTMLDivElement,
    settingsBtn: document.getElementById('settingsBtn') as HTMLButtonElement,
  };
}

describe('lock key toast overlay', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
    delete (window as unknown as { lockToast?: unknown }).lockToast;
  });

  it('resumes the remaining time after hovering pauses a timed toast', () => {
    const { api, show, card } = mountOverlay();
    show({ ...basePayload, durationMs: 1000 });

    vi.advanceTimersByTime(600);
    card.dispatchEvent(new MouseEvent('mouseenter'));
    expect(card.classList.contains('is-hovered')).toBe(true);

    vi.advanceTimersByTime(5000);
    expect(card.classList.contains('is-visible')).toBe(true);
    expect(api.hidden).not.toHaveBeenCalled();

    card.dispatchEvent(new MouseEvent('mouseleave'));
    expect(card.classList.contains('is-hovered')).toBe(false);

    vi.advanceTimersByTime(399);
    expect(card.classList.contains('is-leaving')).toBe(false);
    vi.advanceTimersByTime(1);
    expect(card.classList.contains('is-leaving')).toBe(true);
    vi.advanceTimersByTime(1);
    expect(api.hidden).toHaveBeenCalledTimes(1);
  });

  it('keeps a toast paused while the pointer is already over it when it shows', () => {
    const { api, show, card } = mountOverlay();
    card.dispatchEvent(new MouseEvent('mouseenter'));
    show({ ...basePayload, durationMs: 1000 });

    vi.advanceTimersByTime(5000);
    expect(card.classList.contains('is-visible')).toBe(true);
    expect(api.hidden).not.toHaveBeenCalled();

    card.dispatchEvent(new MouseEvent('mouseleave'));
    vi.advanceTimersByTime(1000);
    expect(card.classList.contains('is-leaving')).toBe(true);
  });

  it('pauses and resumes from the main-process hover signal and marks the card hovered', () => {
    const { api, show, hoverListener, card } = mountOverlay();
    show({ ...basePayload, durationMs: 1000 });

    vi.advanceTimersByTime(700);
    hoverListener?.(true);
    expect(card.classList.contains('is-hovered')).toBe(true);

    vi.advanceTimersByTime(5000);
    expect(card.classList.contains('is-visible')).toBe(true);
    expect(api.hidden).not.toHaveBeenCalled();

    hoverListener?.(false);
    expect(card.classList.contains('is-hovered')).toBe(false);
    vi.advanceTimersByTime(299);
    expect(card.classList.contains('is-leaving')).toBe(false);
    vi.advanceTimersByTime(1);
    expect(card.classList.contains('is-leaving')).toBe(true);
  });

  it('dismisses the toast when clicking its body', () => {
    const { api, show, card, title } = mountOverlay();
    show({ ...basePayload, durationMs: 0, persistent: true });

    title.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(api.cancelPreview).toHaveBeenCalledTimes(1);
    expect(card.classList.contains('is-leaving')).toBe(true);
    vi.advanceTimersByTime(1);
    expect(api.hidden).toHaveBeenCalledTimes(1);
  });

  it('dismisses again on a later appearance after the first click', () => {
    const { api, show, card, title } = mountOverlay();
    show({ ...basePayload, durationMs: 0, persistent: true });
    title.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    vi.advanceTimersByTime(1);
    expect(api.hidden).toHaveBeenCalledTimes(1);

    show({ ...basePayload, key: 'num', durationMs: 0, persistent: true });
    expect(card.classList.contains('is-visible')).toBe(true);
    expect(card.classList.contains('is-leaving')).toBe(false);
    title.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(card.classList.contains('is-leaving')).toBe(true);
    vi.advanceTimersByTime(1);
    expect(api.hidden).toHaveBeenCalledTimes(2);
  });

  it('renders the INS glyph and label for the insert key', () => {
    const { show, title } = mountOverlay();
    show({
      ...basePayload,
      key: 'insert',
      active: true,
      durationMs: 0,
      persistent: true,
    });
    expect(document.getElementById('iconGlyph')?.textContent).toBe('INS');
    expect(title.textContent).toBe('Insert');
  });

  it('keeps the settings button opening settings instead of dismissing', () => {
    const { api, show, card, settingsBtn } = mountOverlay();
    show({ ...basePayload, durationMs: 0, persistent: true });

    settingsBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(api.openSettings).toHaveBeenCalledTimes(1);
    expect(api.cancelPreview).not.toHaveBeenCalled();
    expect(card.classList.contains('is-leaving')).toBe(false);
    vi.advanceTimersByTime(1);
    expect(api.hidden).not.toHaveBeenCalled();
  });
});
