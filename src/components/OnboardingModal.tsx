import { useRef, useState, type CSSProperties } from 'react';
import { Sparkles, LockOpen, LockKeyhole, ShieldCheck, CheckCircle2, Copy, Minus, Maximize2, X } from 'lucide-react';
import { Language, TRANSLATIONS, LANGUAGE_OPTIONS } from '../languages';
import type { ThemeId, WelcomePreferences, WelcomeProtection } from '../types';
import { getThemeVars, THEMES, DEFAULT_COLOR_INTENSITY, type AccentId } from '../themes';
import { EnterGlyph, KeyHint, useModalKeys, useDialogFocusTrap } from './ModalActions';
import Tooltip, { TooltipShortcut } from './Tooltip';
import AccentPicker from './AccentPicker';
import ThemePreview from './ThemePreview';
import { useInputContextMenu } from '../hooks/useInputContextMenu';
import BrandIcon from './BrandIcon';

interface WelcomeProps {
  initialLanguage: Language;
  initialTheme: ThemeId;
  colorIntensity?: number;
  accent?: AccentId;
  alreadyProtected?: boolean;
  replay?: {
    name: string;
    encrypted: boolean;
    cancel: () => void;
    complete: (changes: Partial<WelcomePreferences>, protection: WelcomeProtection['mode'] | undefined, manage: boolean) => void;
  };
}

export default function OnboardingModal({
  initialLanguage, initialTheme, colorIntensity = DEFAULT_COLOR_INTENSITY, accent: initialAccent = 'cyan', alreadyProtected = false, replay,
}: WelcomeProps) {
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const [theme, setTheme] = useState<ThemeId>(initialTheme);
  const [accent, setAccent] = useState(initialAccent);
  const [name, setName] = useState(replay?.name ?? '');
  const [manage, setManage] = useState(false);
  const inputMenu = useInputContextMenu(language);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const t = TRANSLATIONS[language];
  const w = t.onboarding;
  const [step, setStep] = useState<'appearance' | 'choice' | 'secret' | 'recovery'>('appearance');
  const [mode, setMode] = useState<WelcomeProtection['mode'] | 'none'>('none');
  const [secret, setSecret] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [ack, setAck] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const pin = mode === 'pin';
  const first = step === 'appearance';
  const choices = [
    { id: 'none', icon: LockOpen, title: w.noProtection, detail: w.noProtectionHelp },
    { id: 'password', icon: LockKeyhole, title: w.appLock, detail: w.appLockHelp },
    { id: 'encrypt', icon: ShieldCheck, title: t.security.encryption, detail: w.encryptHelp },
  ] as const;
  const back = () => {
    if (savingRef.current) return;
    setError('');
    setAck(false);
    setCopied(false);
    setCode('');
    if (step === 'recovery') setStep('secret');
    else {
      setSecret(''); setConfirm('');
      setStep(step === 'secret' ? 'choice' : 'appearance');
    }
  };
  const advance = async (skip = false) => {
    if (savingRef.current) return;
    setError('');
    if (first && !skip && (replay || !alreadyProtected)) { setStep('choice'); return; }
    if (step === 'choice' && mode !== 'none') {
      setStep('secret');
      return;
    }
    if (step === 'recovery' && (!ack || !code)) return;
    savingRef.current = true;
    setSaving(true);
    try {
      if (step === 'secret') {
        if (pin && !/^\d{4,8}$/.test(secret)) return setError(t.lockScreen.pINMustBe4To8Digits);
        if (!pin && secret.trim().length < 4) return setError(t.lockScreen.recoveryWeakPassword);
        if ((mode === 'encrypt' && secret.trim().length < 12) || new TextEncoder().encode(secret).length > 72)
          return setError(mode === 'encrypt' ? t.security.masterLength : w.passwordLimit);
        if (secret !== confirm) return setError(t.lockScreen.recoveryMismatch);
        const generated = await window.cyberNotesAPI.generateRecoveryCode();
        if (!generated) throw Error('Missing recovery code');
        setCode(generated);
        setStep('recovery');
        return;
      }
      const changes: Partial<WelcomePreferences> = {};
      if (language !== initialLanguage) changes.language = language;
      if (accent !== initialAccent) changes.accent = accent;
      if (theme !== initialTheme) changes.theme = theme;
      if (name.trim() !== replay?.name.trim()) changes.name = name.trim();
      const result = await window.cyberNotesAPI.finishOnboarding({
        ...(replay ? { replay: Object.keys(changes) as (keyof WelcomePreferences)[] } : {}),
        language, theme, accent, name: skip ? '' : name.trim(),
        ...(step === 'recovery' && mode !== 'none' ? { protection: { mode, secret, code } } : {}),
      });
      if (!result.ok) {
        // Conversion may have committed before seeding failed. Resume with
        // the protected profile instead of asking for a second credential.
        if (!replay && mode === 'encrypt' && await window.cyberNotesAPI.encryptionStatus()) {
          window.location.reload();
          return;
        }
        throw Error('Setup failed');
      }
      if (replay) replay.complete(changes, mode === 'none' ? undefined : mode, manage);
      else window.location.reload();
    } catch {
      setError(step === 'secret' ? t.settings.couldNotGenerateTheCode :
        step === 'recovery' && mode === 'encrypt' ? t.security.conversionFailed : w.couldNotSaveYourSettingsPleaseTryAgain);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const cancel = () => {
    if (savingRef.current) return;
    if (!first) back();
    else if (replay) replay.cancel();
    else void advance(true);
  };
  useModalKeys({ enabled: !saving, onEsc: cancel, onEnter: () => void advance() });
  useDialogFocusTrap({ initialFocus: true });
  const title = first ? w.welcomeToCyberNotes : step === 'choice' ? w.protectNotes :
    step === 'recovery' ? t.settings.saveYourRecoveryCode : mode === 'encrypt' ? t.security.encryption : w.appLock;
  const description = first ? w.setUpYourSpaceYouCanChangeThese : step === 'choice' ? w.changeLater :
    step === 'recovery' ? w.recoveryHelp : mode === 'encrypt' ? t.security.masterLength : w.appLockHelp;
  const themeStyle = { ...getThemeVars(theme, colorIntensity, accent), colorScheme: THEMES.find(item => item.id === theme)?.colorScheme } as CSSProperties;
  return <div className="onboarding-overlay" data-theme={theme} style={themeStyle}
    role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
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
        } placement="bottom"><button className="btn-icon titlebar-btn close-btn" aria-label={TRANSLATIONS[language].lockScreen.close} disabled={saving} onClick={() => replay ? replay.cancel() : void window.cyberNotesAPI.windowForceClose()}><X size={14} /></button></Tooltip>
      </div>
    </div>
    <div className="onboarding-card">
      <div className="onboarding-heading">
        <span className="welcome-emblem">{first ? <Sparkles size={22} /> : <ShieldCheck size={22} />}</span>
        <div aria-live="polite"><h1 id="onboarding-title">{title}</h1><p>{description}</p></div>
        {(!alreadyProtected || replay) && <span className="welcome-step">{first ? 1 : 2} / 2</span>}
      </div>
      {(!alreadyProtected || replay) && <div className="welcome-progress" aria-hidden="true"><i /><i className={first ? '' : 'active'} /></div>}
      <div className="onboarding-body" key={step}>
        {first && <>
        <fieldset><legend>{TRANSLATIONS[language].onboarding.languageLegend}</legend><div className="onboarding-languages onboarding-language-grid">
          {LANGUAGE_OPTIONS.map(option => (
            <button
              key={option.value}
              type="button"
              aria-pressed={language === option.value}
              data-initial-focus={language === option.value ? '' : undefined}
              onClick={() => setLanguage(option.value as Language)}
            >{option.label}</button>
          ))}
        </div>{!replay && <p>{w.theWelcomeNotesWillBeCreatedInThis}</p>}</fieldset>
        <fieldset><legend>{TRANSLATIONS[language].onboarding.theme}</legend><div className="onboarding-themes">
          {THEMES.map(item => {
            const palette = getThemeVars(item.id, colorIntensity, accent);
            return <button type="button" key={item.id} aria-pressed={theme === item.id} onClick={() => setTheme(item.id)}>
              <ThemePreview palette={palette} />
              <span>{(TRANSLATIONS[language].settings.themeNames as Record<string, string>)[item.id] || item.name}</span>
            </button>;
          })}
        </div></fieldset>
        <div className="onboarding-accent">
          <span>{w.tint}</span>
          <AccentPicker language={language} theme={theme} intensity={colorIntensity} accent={accent} onAccentChange={setAccent} />
        </div>
        <label className="onboarding-name"><span>{TRANSLATIONS[language].onboarding.yourNameOptional}</span>
          <input className="input" value={name} placeholder={TRANSLATIONS[language].onboarding.user} aria-describedby="onboarding-name-help" maxLength={80} onChange={event => setName(event.target.value)} onContextMenu={inputMenu.onContextMenu} autoComplete="name" />
          <span className="onboarding-name-help" id="onboarding-name-help">{TRANSLATIONS[language].onboarding.usedForPersonalizedGreetings}</span>
        </label>
        </>}
        {step === 'choice' && alreadyProtected && replay && <div className="welcome-options">
          <button type="button" aria-pressed={!manage} autoFocus={!manage} onClick={() => setManage(false)}>
            <ShieldCheck size={20} /><span><strong>{w.keepProtection}</strong>
              <small>{replay.encrypted ? t.security.enabled : w.appLockHelp}</small>
            </span>{!manage && <CheckCircle2 size={17} />}
          </button>
          <button type="button" aria-pressed={manage} autoFocus={manage} onClick={() => setManage(true)}>
            <LockKeyhole size={20} /><span><strong>{w.reviewSecurity}</strong><small>{w.manageHelp}</small></span>
            {manage && <CheckCircle2 size={17} />}
          </button>
        </div>}
        {step === 'choice' && !alreadyProtected && <div className="welcome-options">
          {choices.map(({ id, icon: Icon, title: label, detail }) => {
            const selected = mode === id || (id === 'password' && pin);
            return <button type="button" key={id} aria-pressed={selected} autoFocus={selected}
              onClick={() => setMode(id)}>
              <Icon size={20} /><span><strong>{label}</strong><small>{detail}</small></span>
              {selected && <CheckCircle2 size={17} />}
            </button>;
          })}
        </div>}
        {step === 'secret' && <>
          {mode !== 'encrypt' && <div className="onboarding-languages">
            {(['password', 'pin'] as const).map(method => <button key={method} type="button" aria-pressed={mode === method}
              disabled={saving} onClick={() => { setMode(method); setSecret(''); setConfirm(''); setError(''); }}>
              {method === 'pin' ? t.lockScreen.pIN : t.lockScreen.placeholderPassword}
            </button>)}
          </div>}
          {[false, true].map(repeat => <label key={String(repeat)} className="onboarding-name">
            <span>{repeat ? pin ? t.lockScreen.confirmPIN : t.lockScreen.recoveryConfirmPassword :
              pin ? t.lockScreen.newPIN4To8Digits : t.lockScreen.recoveryNewPassword}</span>
            <input className="input" autoFocus={!repeat} type="password" autoComplete="new-password"
              inputMode={pin ? 'numeric' : 'text'} value={repeat ? confirm : secret} disabled={saving}
              onChange={event => (repeat ? setConfirm : setSecret)(event.target.value)}
              onContextMenu={inputMenu.onContextMenu} />
          </label>)}
        </>}
        {step === 'recovery' && <>
          <div className="settings-recovery-code welcome-code">{code}</div>
          <button type="button" className="btn btn-ghost settings-recovery-copy" onClick={async () => {
            try { await navigator.clipboard.writeText(code); setCopied(true); setError(''); }
            catch { setError(t.general.error); }
          }}><Copy size={14} />{copied ? t.settings.codeCopied : t.editor.stickyCopy}</button>
          <label className="settings-recovery-ack">
            <input type="checkbox" autoFocus checked={ack} disabled={saving} onChange={event => setAck(event.target.checked)} />
            <span>{t.settings.iStoredItSomewhereSafeAwayFromThis}</span>
          </label>
        </>}
        {inputMenu.menu}
        {error && <p role="alert" className="onboarding-error">{error}</p>}
      </div>
      <div className="modal-actions">
        <button type="button" className="modal-action-btn is-cancel" disabled={saving} onClick={cancel}>
          {first ? replay ? t.general.cancel : w.skip : t.lockScreen.backToLogin}<KeyHint>Esc</KeyHint>
        </button>
        <button type="button" className="modal-action-btn is-save" disabled={saving || (step === 'recovery' && !ack)} onClick={() => void advance()}>
          {saving ? t.general.loading : first ? alreadyProtected && !replay ? w.getStarted : t.dialog.continue : step === 'choice' && mode === 'none' ? replay ? manage ? w.saveAndReview : t.general.save : w.getStarted :
            step === 'recovery' ? mode === 'encrypt' ? t.security.enableEncryption : replay ? t.general.save : w.getStarted : t.dialog.continue}<EnterGlyph />
        </button>
      </div>
    </div>
  </div>;
}
