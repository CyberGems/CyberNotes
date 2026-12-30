import { useRef, useState, type CSSProperties } from 'react';
import { Sparkles, Minus, Maximize2, X } from 'lucide-react';
import { Language, TRANSLATIONS, LANGUAGE_OPTIONS } from '../languages';
import type { ThemeId } from '../types';
import { getThemeVars, THEMES, DEFAULT_COLOR_INTENSITY, type AccentId } from '../themes';
import { EnterGlyph, KeyHint, useModalKeys, useDialogFocusTrap } from './ModalActions';
import Tooltip, { TooltipShortcut } from './Tooltip';
import ThemePreview from './ThemePreview';
import { useInputContextMenu } from '../hooks/useInputContextMenu';
import BrandIcon from './BrandIcon';

export default function OnboardingModal({ initialLanguage, initialTheme, colorIntensity = DEFAULT_COLOR_INTENSITY, accent = 'cyan', onClosePreview }: { initialLanguage: Language; initialTheme: ThemeId; colorIntensity?: number; accent?: AccentId; onClosePreview?: () => void }) {
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const [theme, setTheme] = useState<ThemeId>(initialTheme);
  const [name, setName] = useState('');
  const nameInputMenu = useInputContextMenu(language);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState(false);
  const finish = async (skip = false) => {
    if (onClosePreview) { onClosePreview(); return; }
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true); setError(false);
    try {
      const result = await window.cyberNotesAPI.finishOnboarding({ language, theme, name: skip ? '' : name.trim() });
      if (!result.ok) throw new Error('Could not complete onboarding');
      window.location.reload();
    } catch { savingRef.current = false; setError(true); setSaving(false); }
  };
  useModalKeys({ enabled: !saving, onEsc: () => void finish(true), onEnter: () => void finish() });
  useDialogFocusTrap({ initialFocus: true });
  const themeStyle = { ...getThemeVars(theme, colorIntensity, accent), colorScheme: THEMES.find(item => item.id === theme)?.colorScheme } as CSSProperties;
  return <div className="onboarding-overlay" data-theme={theme} style={themeStyle}>
    <div className="onboarding-titlebar">
      <span className="onboarding-brand">
        <BrandIcon size={20} />
        <span className="onboarding-brand-wordmark">
          <span className="branding-prefix" style={{ fontWeight: 550, opacity: 0.8 }}>Cyber</span>
          <span className="branding-suffix" style={{ fontWeight: 600, color: 'var(--brand-wordmark-suffix)' }}>Notes</span>
        </span>
      </span>
      <div className="onboarding-window-actions">
        <Tooltip label={
          <span style={{ display: 'inline-flex', alignItems: 'center' }}>
            <span>{TRANSLATIONS[language].lockScreen.minimize}</span>
            <TooltipShortcut>Win+↓</TooltipShortcut>
          </span>
        } placement="bottom"><button className="btn-icon titlebar-btn" aria-label={TRANSLATIONS[language].lockScreen.minimize} onClick={() => void window.cyberNotesAPI.windowMinimize()}><Minus size={14} /></button></Tooltip>
        <Tooltip label={
          <span style={{ display: 'inline-flex', alignItems: 'center' }}>
            <span>{TRANSLATIONS[language].onboarding.maximizeOrRestore}</span>
            <TooltipShortcut>Win+↑</TooltipShortcut>
          </span>
        } placement="bottom"><button className="btn-icon titlebar-btn" aria-label={TRANSLATIONS[language].onboarding.maximizeOrRestore} onClick={() => void window.cyberNotesAPI.windowMaximizeToggle()}><Maximize2 size={14} /></button></Tooltip>
        <Tooltip label={
          <span style={{ display: 'inline-flex', alignItems: 'center' }}>
            <span>{TRANSLATIONS[language].lockScreen.close}</span>
            <TooltipShortcut>Alt+F4</TooltipShortcut>
          </span>
        } placement="bottom"><button className="btn-icon titlebar-btn close-btn" aria-label={TRANSLATIONS[language].lockScreen.close} onClick={() => onClosePreview ? onClosePreview() : void window.cyberNotesAPI.windowForceClose()}><X size={14} /></button></Tooltip>
      </div>
    </div>
    <div className="onboarding-card" role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
      <div className="onboarding-heading"><span className="settings-icon settings-icon-heading"><Sparkles size={17} /></span>
        <div><h1 id="onboarding-title">{TRANSLATIONS[language].onboarding.welcomeToCyberNotes}</h1>
          <p>{TRANSLATIONS[language].onboarding.setUpYourSpaceYouCanChangeThese}</p></div>
      </div>
      <div className="onboarding-body">
        {onClosePreview && <p className="onboarding-preview-notice">{TRANSLATIONS[language].onboarding.previewYourChoicesWillNotBeSaved}</p>}
        <fieldset><legend>{TRANSLATIONS[language].onboarding.languageLegend}</legend><div className="onboarding-languages">
          {LANGUAGE_OPTIONS.map(option => (
            <button
              key={option.value}
              type="button"
              aria-pressed={language === option.value}
              data-initial-focus={language === option.value ? '' : undefined}
              onClick={() => setLanguage(option.value as Language)}
            >{option.label}</button>
          ))}
        </div><p>{TRANSLATIONS[language].onboarding.theWelcomeNotesWillBeCreatedInThis}</p></fieldset>
        <fieldset><legend>{TRANSLATIONS[language].onboarding.theme}</legend><div className="onboarding-themes">
          {THEMES.map(item => {
            const palette = getThemeVars(item.id, colorIntensity, accent);
            return <button type="button" key={item.id} aria-pressed={theme === item.id} onClick={() => setTheme(item.id)}>
              <ThemePreview palette={palette} />
              <span>{(TRANSLATIONS[language].settings.themeNames as Record<string, string>)[item.id] || item.name}</span>
            </button>;
          })}
        </div></fieldset>
        <label className="onboarding-name"><span>{TRANSLATIONS[language].onboarding.yourNameOptional}</span>
          <input className="input" value={name} placeholder={TRANSLATIONS[language].onboarding.user} aria-describedby="onboarding-name-help" maxLength={80} onChange={event => setName(event.target.value)} onContextMenu={nameInputMenu.onContextMenu} autoComplete="name" />
          <span className="onboarding-name-help" id="onboarding-name-help">{TRANSLATIONS[language].onboarding.usedForPersonalizedGreetings}</span>
        </label>
        {nameInputMenu.menu}
        {error && <p role="alert" className="onboarding-error">{TRANSLATIONS[language].onboarding.couldNotSaveYourSettingsPleaseTryAgain}</p>}
      </div>
      <div className="modal-actions">
        <button type="button" className="modal-action-btn is-cancel" disabled={saving} onClick={() => void finish(true)}>{TRANSLATIONS[language].onboarding.skip}<KeyHint>Esc</KeyHint></button>
        <button type="button" className="modal-action-btn is-save" disabled={saving} onClick={() => void finish()}>{TRANSLATIONS[language].onboarding.getStarted}<EnterGlyph /></button>
      </div>
    </div>
  </div>;
}
