// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OnboardingModal from './OnboardingModal';
import { LANGUAGES, TRANSLATIONS } from '../languages';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('first-run setup', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  const finishOnboarding = vi.fn();
  const windowForceClose = vi.fn();
  const button = (label: string) => Array.from(container.querySelectorAll('button')).find(item => item.textContent?.includes(label))!;

  beforeEach(() => {
    finishOnboarding.mockReset();
    windowForceClose.mockReset();
    vi.stubGlobal('cyberNotesAPI', { finishOnboarding, windowForceClose });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root.render(<OnboardingModal initialLanguage="en" initialTheme="cyber-dark" />));
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it('submits the chosen language, theme and optional name and lets the user retry a failure', async () => {
    finishOnboarding.mockResolvedValue({ ok: false });
    await act(async () => button('Español').click());
    expect(container.textContent).toContain('Las notas de bienvenida se crearán en este idioma.');
    await act(async () => button('Gris').click());
    const input = container.querySelector('input')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => { setter.call(input, '  Carlos  '); input.dispatchEvent(new Event('input', { bubbles: true })); });
    await act(async () => button('Continuar').click());
    expect(finishOnboarding).not.toHaveBeenCalled();
    await act(async () => button(TRANSLATIONS.es.onboarding.getStarted).click());
    expect(finishOnboarding).toHaveBeenCalledWith({ language: 'es', theme: 'graphite', accent: 'cyan', name: 'Carlos' });
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Inténtalo de nuevo');
    expect(button(TRANSLATIONS.es.onboarding.getStarted).disabled).toBe(false);
  });

  it('skips the name on Escape while retaining the selected language and theme', async () => {
    finishOnboarding.mockResolvedValue({ ok: false });
    await act(async () => button('Español').click());
    await act(async () => button('Claro').click());
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(finishOnboarding).toHaveBeenCalledWith({ language: 'es', theme: 'light', accent: 'cyan', name: '' });
  });

  it('previews themes locally and keeps the example name as a placeholder', async () => {
    const rootTheme = document.documentElement.dataset.theme;
    await act(async () => button('Español').click());
    const input = container.querySelector('input')!;
    expect(input.placeholder).toBe('Usuario');
    expect(input.value).toBe('');
    expect(container.textContent).toContain('Tu nombre (opcional)');
    expect(container.querySelector('#onboarding-name-help')?.textContent).toContain('saludos personalizados');
    const previews = container.querySelectorAll('.onboarding-themes .settings-theme-preview');
    expect(previews).toHaveLength(3);
    for (const preview of previews) {
      expect(preview.querySelectorAll('.theme-preview-rail .theme-preview-pip')).toHaveLength(3);
      expect(preview.querySelectorAll('.theme-preview-body .theme-preview-line')).toHaveLength(3);
      expect(preview.querySelectorAll('.theme-preview-body .theme-preview-chip')).toHaveLength(1);
    }
    await act(async () => button('Claro').click());
    expect(container.querySelector<HTMLElement>('.onboarding-overlay')?.dataset.theme).toBe('light');
    expect(container.querySelector<HTMLElement>('.onboarding-overlay')?.style.getPropertyValue('--bg-modal')).toBe('#ffffff');
    expect(document.documentElement.dataset.theme).toBe(rootTheme);
    finishOnboarding.mockResolvedValue({ ok: false });
    await act(async () => button('Continuar').click());
    expect(finishOnboarding).not.toHaveBeenCalled();
    await act(async () => button(TRANSLATIONS.es.onboarding.getStarted).click());
    expect(finishOnboarding).toHaveBeenCalledWith({ language: 'es', theme: 'light', accent: 'cyan', name: '' });
  });

  it('never commits an invalid master password or an unacknowledged recovery code', async () => {
    const generateRecoveryCode = vi.fn().mockResolvedValue('sample-code');
    vi.stubGlobal('cyberNotesAPI', { finishOnboarding, generateRecoveryCode });
    await act(async () => button('Continue').click());
    await act(async () => button('Full encryption').click());
    await act(async () => button('Continue').click());
    const fill = async (value: string) => act(async () => {
      for (const input of container.querySelectorAll('input')) {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    await fill('short');
    await act(async () => button('Continue').click());
    expect(generateRecoveryCode).not.toHaveBeenCalled();
    await fill('CyberGems sample password');
    await act(async () => button('Continue').click());
    expect(generateRecoveryCode).toHaveBeenCalledOnce();
    expect(button('Enable encryption').disabled).toBe(true);
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })));
    expect(finishOnboarding).not.toHaveBeenCalled();
    await act(async () => button('Back').click());
    expect(container.textContent).not.toContain('sample-code');
    expect(container.querySelectorAll('input[type=password]')).toHaveLength(2);
  });

  it('closes the application directly while first-run setup is active', async () => {
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Close"]')!.click());
    expect(windowForceClose).toHaveBeenCalledOnce();
    expect(finishOnboarding).not.toHaveBeenCalled();
  });

  // The primary button is the one place a screenshot caught an English label in
  // a non-English run, so assert it per locale rather than trusting one image.
  it.each(LANGUAGES.map((language) => [language.code, language.nativeName] as const))(
    'labels its actions in %s',
    async (code, nativeName) => {
      await act(async () => button(nativeName).click());
      const text = container.textContent ?? '';
      expect(text).toContain(TRANSLATIONS[code].dialog.continue);
      expect(text).toContain(TRANSLATIONS[code].onboarding.skip);
      await act(async () => button(TRANSLATIONS[code].dialog.continue).click());
      expect(container.textContent).toContain(TRANSLATIONS[code].onboarding.getStarted);
      // A locale that kept the English label would pass the checks above only
      // for `en` itself; for the rest, the English wording must be gone.
      if (code !== 'en') {
        expect(container.textContent).not.toContain(TRANSLATIONS.en.onboarding.getStarted);
        expect(text).not.toContain(TRANSLATIONS.en.onboarding.skip);
      }
    }
  );

  it.each(['cancel', 'escape', 'close'])('cancels replay with %s without saving', async action => {
    const cancel = vi.fn();
    await act(async () => root.render(<OnboardingModal key="replay" initialLanguage="en" initialTheme="cyber-dark"
      replay={{ name: 'Carlos', encrypted: false, cancel, complete: vi.fn() }} />));
    expect(container.querySelector('input')?.value).toBe('Carlos');
    await act(async () => button('Español').click());
    await act(async () => button('Claro').click());
    await act(async () => {
      if (action === 'escape') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      else if (action === 'close') container.querySelector<HTMLButtonElement>('[aria-label="Cerrar"]')!.click();
      else button('Cancelar').click();
    });
    expect(cancel).toHaveBeenCalledOnce();
    expect(finishOnboarding).not.toHaveBeenCalled();
    expect(windowForceClose).not.toHaveBeenCalled();
  });

  it('saves only changed choices and routes an encrypted profile to Security', async () => {
    const complete = vi.fn();
    finishOnboarding.mockResolvedValue({ ok: true });
    await act(async () => root.render(<OnboardingModal key="protected" initialLanguage="en" initialTheme="cyber-dark"
      alreadyProtected replay={{ name: 'Carlos', encrypted: true, cancel: vi.fn(), complete }} />));
    await act(async () => button('Light').click());
    await act(async () => button('Continue').click());
    expect(container.textContent).not.toContain(TRANSLATIONS.en.onboarding.noProtection);
    await act(async () => button('Review security').click());
    await act(async () => button('Save and review').click());
    expect(finishOnboarding).toHaveBeenCalledWith({ language: 'en', theme: 'light', accent: 'cyan', name: 'Carlos', replay: ['theme'] });
    expect(complete).toHaveBeenCalledWith({ theme: 'light' }, undefined, true);
  });

  it('uses the adaptive SVG icon and tinted wordmark suffix in its titlebar', () => {
    const brand = container.querySelector('.onboarding-brand')!;
    expect(brand.querySelector('img[src="icon.png"]')).toBeNull();
    const svg = brand.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg!.outerHTML).toContain('var(--brand-mid');
    expect(brand.textContent).toBe('CyberNotes');
    const suffix = brand.querySelector<HTMLElement>('.branding-suffix')!;
    expect(suffix.style.color).toContain('--brand-wordmark-suffix');
  });
});
