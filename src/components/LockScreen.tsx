import { useState, useRef, useEffect, type CSSProperties, type FormEvent } from 'react';
import { Lock, Eye, EyeOff, Minus, X, CaseSensitive } from 'lucide-react';
import { Language, TRANSLATIONS } from '../languages';
import { useInputContextMenu } from '../hooks/useInputContextMenu';
import { EnterGlyph } from './ModalActions';
import Tooltip, { TooltipShortcut } from './Tooltip';
import BrandIcon from './BrandIcon';
import WelcomeGreeting from './WelcomeGreeting';

interface Props {
  language: Language;
  onUnlock: () => void;
  bgImage?: string | null;
  glassBlur?: number;
  bgOpacity?: number;
}

export default function LockScreen({
  language,
  onUnlock,
  bgImage = null,
  glassBlur = 0,
  bgOpacity = 0.5,
}: Props) {
  const t = TRANSLATIONS[language];
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [hasPassword, setHasPassword] = useState(true);
  const [authMethod, setAuthMethod] = useState<'password' | 'pin'>('password');
  const [capsOn, setCapsOn] = useState(false);
  const [appVersion, setAppVersion] = useState('');
  const [isMaximized, setIsMaximized] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputMenu = useInputContextMenu(language);
  const [view, setView] = useState<'login' | 'recover'>('login');
  const [recHasCode, setRecHasCode] = useState(false);
  const [recHint, setRecHint] = useState('');
  const [recCode, setRecCode] = useState('');
  const [recNew, setRecNew] = useState('');
  const [recConfirm, setRecConfirm] = useState('');
  const [recShow, setRecShow] = useState(false);
  const [recCooldown, setRecCooldown] = useState(0);
  const [replaceCode, setReplaceCode] = useState<string | null>(null);

  useEffect(() => {
    window.cyberNotesAPI.hasPassword().then(setHasPassword);
    window.cyberNotesAPI.getSetting('auth_method').then(v => { if (v === 'pin') setAuthMethod('pin'); }).catch(() => {});
    window.cyberNotesAPI.hasRecoveryCode?.().then(setRecHasCode).catch(() => {});
    window.cyberNotesAPI.getSetting('password_hint').then(v => { if (v) setRecHint(v); }).catch(() => {});
    window.cyberNotesAPI.getVersions().then(v => setAppVersion(v?.app || '')).catch(() => {});
    window.cyberNotesAPI.isMaximized?.().then(setIsMaximized).catch(() => {});
    const unsub = window.cyberNotesAPI.onMaximizedState?.((max) => setIsMaximized(max));
    return () => { unsub?.(); };
  }, []);

  useEffect(() => {
    const syncCaps = async () => {
      try {
        if (window.cyberNotesAPI?.checkCapsLock) {
          setCapsOn(await window.cyberNotesAPI.checkCapsLock());
        }
      } catch { /* ignore */ }
    };
    void syncCaps();

    const fromEvent = (e: KeyboardEvent) => {
      if (e.getModifierState) setCapsOn(e.getModifierState('CapsLock'));
    };
    window.addEventListener('keydown', fromEvent, true);
    window.addEventListener('keyup', fromEvent, true);
    window.addEventListener('focus', syncCaps);
    return () => {
      window.removeEventListener('keydown', fromEvent, true);
      window.removeEventListener('keyup', fromEvent, true);
      window.removeEventListener('focus', syncCaps);
    };
  }, []);

  // Cuenta regresiva del bloqueo por intentos fallidos de recuperación.
  useEffect(() => {
    if (recCooldown <= 0) return;
    const timer = setTimeout(() => setRecCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [recCooldown]);

  const handleRecover = async (e: FormEvent) => {
    e.preventDefault();
    if (recCooldown > 0) return;
    if (!recCode.trim()) return;
    const isPin = authMethod === 'pin';
    if (isPin ? !/^\d{4,8}$/.test(recNew.trim()) : recNew.length < 4) {
      setError(isPin
        ? (TRANSLATIONS[language].lockScreen.pINMustBe4To8Digits)
        : t.lockScreen.recoveryWeakPassword);
      return;
    }
    if (recNew !== recConfirm) {
      setError(t.lockScreen.recoveryMismatch);
      return;
    }
    setLoading(true);
    setError('');
    try {
      // Un solo canal atómico: verifica el código, guarda la contraseña nueva y
      // rota el código consumido. Devolver el nuevo es lo que lo hace de un uso.
      const res = await window.cyberNotesAPI.resetPasswordWithRecoveryCode?.(recCode, recNew, authMethod);
      if (!res?.ok) {
        if (res && (res.retryAfterMs ?? 0) > 0) {
          setRecCooldown(Math.ceil((res.retryAfterMs ?? 0) / 1000));
        } else {
          setError(t.lockScreen.recoveryInvalidCode);
        }
        setRecCode('');
        return;
      }
      if (res.recoveryCode) {
        // El código usado quedó consumido: se muestra el nuevo antes de
        // desbloquear, o el usuario perdería la única forma de volver a entrar.
        setReplaceCode(res.recoveryCode);
        return;
      }
      onUnlock();
    } catch {
      setError(t.lockScreen.verifyError);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (hasPassword && !password.trim()) return;

    setLoading(true);
    setError('');

    try {
      const ok = await window.cyberNotesAPI.verifyPassword(password);
      if (ok) {
        onUnlock();
      } else {
        setError(t.lockScreen.incorrectPassword);
        setShaking(true);
        setPassword('');
        setTimeout(() => {
          setShaking(false);
          inputRef.current?.focus();
        }, 400);
      }
    } catch {
      setError(t.lockScreen.verifyError);
    } finally {
      setLoading(false);
    }
  };

  const hasBg = !!bgImage;

  const titleBarStyle = {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    height: 'var(--titlebar-height, 40px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    padding: '0 10px',
    zIndex: 10,
    userSelect: 'none',
    WebkitAppRegion: 'drag',
  } as CSSProperties;

  const noDragStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    WebkitAppRegion: 'no-drag',
  } as CSSProperties;
  return (
    <div
      className={`lock-screen-root ${hasBg ? 'has-bg' : ''}`}
      style={{
        height: '100vh',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        // Nada seleccionable en el login (etiquetas, errores, versión).
        // El campo de contraseña re-activa selección explícitamente.
        userSelect: 'none',
        WebkitUserSelect: 'none',
        background: 'radial-gradient(circle at 50% 42%, color-mix(in srgb, var(--accent) 9%, transparent) 0%, transparent 42%), radial-gradient(circle at 15% 18%, color-mix(in srgb, var(--accent-light) 5%, transparent) 0%, transparent 28%), var(--bg-app)',
        position: 'relative',
        overflowX: 'hidden',
        overflowY: 'auto',
        ['--glass-blur' as string]: `${glassBlur}px`,
        ['--bg-overlay-opacity' as string]: String(bgOpacity),
      }}
    >
      <style>{`
        @keyframes lockConicSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes lockLogoPulse {
          0%, 100% { transform: scale(1); filter: drop-shadow(0 0 12px var(--accent-glow)); }
          50% { transform: scale(1.035); filter: drop-shadow(0 0 22px var(--accent-glow)); }
        }
        @keyframes lockCardIn {
          from { opacity: 0; transform: translateY(8px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .lock-screen-card {
          animation: lockCardIn 0.38s cubic-bezier(0.16, 1, 0.3, 1);
          flex-shrink: 0;
        }
        @media (max-height: 560px) {
          .lock-screen-root {
            justify-content: flex-start !important;
            padding: 48px 16px 16px;
          }
        }
        .lock-screen-halo {
          position: absolute;
          inset: 0;
          border-radius: 50%;
          pointer-events: none;
          background: conic-gradient(from 0deg,
            transparent 0deg,
            color-mix(in srgb, var(--accent-light) 60%, transparent) 55deg,
            transparent 125deg,
            transparent 195deg,
            color-mix(in srgb, var(--accent) 40%, transparent) 255deg,
            transparent 320deg);
          -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px));
          mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px));
          filter: drop-shadow(0 0 6px var(--accent-glow));
          animation: lockConicSpin 30s linear infinite;
          opacity: 0.85;
        }
        .lock-screen-icon {
          animation: lockLogoPulse 3.6s ease-in-out infinite;
        }
        .lock-screen-submit {
          background: linear-gradient(135deg, var(--accent), var(--accent-light));
          box-shadow: 0 0 0 1px color-mix(in srgb, var(--accent-light) 35%, transparent), 0 0 18px var(--accent-glow);
        }
        .lock-screen-submit:hover {
          background: linear-gradient(135deg, var(--accent-light), var(--accent));
          box-shadow: 0 0 0 1px var(--accent-light), 0 0 26px var(--accent-glow);
          transform: translateY(-1px);
        }
        .lock-screen-submit:active {
          transform: translateY(0);
        }
        .lock-screen-submit:disabled {
          opacity: 0.68;
          box-shadow: none;
          transform: none;
        }
        .lock-screen-submit .modal-key {
          color: #fff;
          opacity: 1;
          background: rgba(4, 18, 28, 0.3);
          border-color: rgba(255, 255, 255, 0.55);
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.16);
        }
        /* Credential fields carry the suite field highlight: the border fades,
           the surface lifts a step and the accent is drawn by the 2px
           underline that opens from the centre. */
        .lock-field {
          position: relative;
          display: flex;
          align-items: center;
          width: 100%;
          border: 1px solid var(--border);
          border-radius: var(--radius-sm);
          background: var(--bg-input);
          transition: border-color 0.3s ease-out, background-color 0.3s ease-out, box-shadow 0.3s ease-out;
        }
        .lock-field:hover {
          border-color: color-mix(in srgb, var(--accent) 35%, var(--border));
          background: color-mix(in srgb, var(--accent) 4%, var(--bg-input));
        }
        .lock-field:focus-within {
          border-color: color-mix(in srgb, var(--accent) 45%, var(--border));
          background: color-mix(in srgb, var(--accent) 6%, var(--bg-input));
          box-shadow: inset 0 1px 0 color-mix(in srgb, var(--text-primary) 6%, transparent);
        }
        .lock-screen-card .lock-field .input,
        .lock-screen-card .lock-field .input:focus {
          border: 0;
          background: transparent;
          box-shadow: none;
          caret-color: var(--accent);
        }
        .lock-field .input::placeholder { color: var(--text-muted); }
        .lock-underline {
          pointer-events: none;
          position: absolute;
          left: 8px;
          right: 8px;
          bottom: -1px;
          height: 2px;
          border-radius: 999px;
          background: linear-gradient(90deg, transparent, var(--accent) 14%, var(--accent) 86%, transparent);
          box-shadow: 0 2px 12px -2px var(--accent-glow);
          opacity: 0;
          transform: scaleX(0);
          transition: opacity 0.3s ease-out, transform 0.3s ease-out;
        }
        .lock-field:focus-within .lock-underline { opacity: 1; transform: scaleX(1); }
        @media (prefers-reduced-motion: reduce) {
          .lock-screen-card,
          .lock-screen-halo,
          .lock-screen-icon {
            animation: none;
          }
          .lock-field,
          .lock-underline {
            transition: none;
          }
        }
      `}</style>
      {hasBg && (
        <img
          src={bgImage!}
          alt=""
          style={{
            position: 'absolute', inset: 0, width: '100%', height: '100%',
            objectFit: 'cover', display: 'block', pointerEvents: 'none', zIndex: 0,
          }}
        />
      )}
      {hasBg && <div className="app-overlay-layer" style={{ zIndex: 0 }} />}

      {/* Ambient glow (subtle when wallpaper is present) */}
      <div style={{
        position: 'fixed',
        width: 600,
        height: 600,
        borderRadius: '50%',
        background: 'radial-gradient(circle, var(--accent-glow) 0%, transparent 70%)',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        pointerEvents: 'none',
        opacity: hasBg ? 0.1 : 0.22,
        zIndex: 0,
      }} />

      {/* Title bar: drag region + window controls */}
      <div
        style={titleBarStyle}
        onDoubleClick={(e) => {
          if (!(e.target as HTMLElement).closest('button, [data-no-drag]')) {
            window.cyberNotesAPI.windowMaximizeToggle();
          }
        }}
      >
        <div data-no-drag style={noDragStyle}>
          <Tooltip placement="bottom" label={
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>
              <span>{t.lockScreen.minimize}</span>
              <TooltipShortcut>Win+↓</TooltipShortcut>
            </span>
          }>
            <button
              type="button"
              className="btn-icon"
              onClick={() => window.cyberNotesAPI.windowMinimize()}
              aria-label={t.lockScreen.minimize}
              style={{ width: 28, height: 28 }}
            >
              <Minus size={12} />
            </button>
          </Tooltip>
          <Tooltip placement="bottom" label={
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>
              <span>{isMaximized ? (TRANSLATIONS[language].lockScreen.restore) : t.lockScreen.maximize}</span>
              <TooltipShortcut>{isMaximized ? 'Win+↓' : 'Win+↑'}</TooltipShortcut>
            </span>
          }>
            <button
              type="button"
              className="btn-icon"
              onClick={() => window.cyberNotesAPI.windowMaximizeToggle()}
              style={{ width: 28, height: 28 }}
              aria-label={isMaximized ? t.lockScreen.restore : t.lockScreen.maximize}
            >
              {isMaximized ? (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="4 14 10 14 10 20"/>
                  <polyline points="20 10 14 10 14 4"/>
                  <line x1="14" y1="10" x2="21" y2="3"/>
                  <line x1="10" y1="14" x2="3" y2="21"/>
                </svg>
              ) : (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="15 3 21 3 21 9"/>
                  <polyline points="9 21 3 21 3 15"/>
                  <line x1="21" y1="3" x2="14" y2="10"/>
                  <line x1="3" y1="21" x2="10" y2="14"/>
                </svg>
              )}
            </button>
          </Tooltip>
          <Tooltip
            placement="bottom"
            label={TRANSLATIONS[language].lockScreen.closeAltF4}
          >
            <button
              type="button"
              className="btn-icon"
              onClick={() => window.cyberNotesAPI.windowForceClose()}
              aria-label={t.lockScreen.close}
              style={{ width: 28, height: 28, color: 'var(--text-muted)' }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = 'var(--danger)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = 'var(--text-muted)'; }}
            >
              <X size={13} />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Card */}
      <div
        className={`${shaking ? 'animate-shake' : 'lock-screen-card'} glass-effect`}
        style={{
          background: hasBg ? 'var(--bg-modal)' : 'var(--bg-surface)',
          border: '1px solid color-mix(in srgb, var(--accent) 20%, var(--border))',
          borderRadius: 'var(--radius-lg)',
          padding: '48px 40px 28px',
          width: 380,
          maxWidth: 'calc(100vw - 32px)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 24,
          boxShadow: '0 24px 68px rgba(0,0,0,0.42), 0 0 18px color-mix(in srgb, var(--accent-glow) 36%, transparent)',
          position: 'relative',
          zIndex: 1,
        }}
      >
        {/* Logo */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
          <div style={{ position: 'relative', width: 84, height: 84, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div className="lock-screen-halo" aria-hidden="true" />
            <BrandIcon size={56} className="lock-screen-icon" />
          </div>
          <div style={{ textAlign: 'center' }}>
            <h1 style={{
              fontSize: 24,
              fontWeight: 700,
              letterSpacing: -0.5,
              margin: 0,
              color: 'var(--text-primary)',
            }}>
              <span className="branding-prefix" style={{ fontWeight: 600, opacity: 0.84 }}>Cyber</span><span className="branding-suffix" style={{ color: 'var(--brand-wordmark-suffix)' }}>Notes</span>
            </h1>
          </div>
        </div>

        <WelcomeGreeting
          language={language}
          showName={false}
          dateFormat="short"
          style={{
            fontSize: 13,
            fontWeight: 500,
            color: 'var(--accent-light)',
            animationDelay: '120ms',
          }}
        />

        {/* Form */}
        {view === 'recover' && replaceCode ? (
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', margin: 0, textAlign: 'center' }}>
              {t.lockScreen.newRecoveryCodeTitle}
            </h2>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0, textAlign: 'center' }}>
              {t.lockScreen.newRecoveryCodeHelp}
            </p>
            <div
              className="settings-recovery-code"
              style={{ fontFamily: 'var(--font-mono)', letterSpacing: '0.06em', textAlign: 'center', userSelect: 'text', WebkitUserSelect: 'text' }}
            >
              {replaceCode}
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onUnlock}
              style={{ width: '100%', padding: '10px', fontSize: 14, fontWeight: 600 }}
            >
              {t.lockScreen.unlock}
            </button>
          </div>
        ) : view === 'recover' ? (
          <form onSubmit={handleRecover} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0, textAlign: 'center' }}>
              {TRANSLATIONS[language].lockScreen.enterYourRecoveryCodeToSetANew}
            </p>
            {recHint && (
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, textAlign: 'center' }}>
                {t.lockScreen.recoveryHintLabel}: {recHint}
              </p>
            )}
            <div className="lock-field">
              <input
                value={recCode}
                onChange={e => setRecCode(e.target.value)}
                placeholder={t.lockScreen.recoveryCodePlaceholder}
                aria-label={t.lockScreen.recoveryCodePlaceholder}
                autoFocus
                autoComplete="off"
                spellCheck={false}
                className="input"
                style={{ fontFamily: 'var(--font-mono)', letterSpacing: '0.06em', textAlign: 'center', userSelect: 'text', WebkitUserSelect: 'text' }}
                onContextMenu={inputMenu.onContextMenu}
              />
              <span className="lock-underline" aria-hidden="true" />
            </div>
            <div className="lock-field">
              <input
                type={recShow ? 'text' : 'password'}
                value={recNew}
                onChange={e => setRecNew(authMethod === 'pin' ? e.target.value.replace(/\D/g, '').slice(0, 8) : e.target.value)}
                inputMode={authMethod === 'pin' ? 'numeric' : undefined}
                placeholder={authMethod === 'pin'
                  ? (TRANSLATIONS[language].lockScreen.newPIN4To8Digits)
                  : t.lockScreen.recoveryNewPassword}
                aria-label={t.lockScreen.recoveryNewPassword}
                className="input"
                style={authMethod === 'pin' ? { textAlign: 'center' } : undefined}
                onContextMenu={inputMenu.onContextMenu}
              />
              <span className="lock-underline" aria-hidden="true" />
            </div>
            <div className="lock-field">
              <input
                type={recShow ? 'text' : 'password'}
                value={recConfirm}
                onChange={e => setRecConfirm(authMethod === 'pin' ? e.target.value.replace(/\D/g, '').slice(0, 8) : e.target.value)}
                inputMode={authMethod === 'pin' ? 'numeric' : undefined}
                placeholder={authMethod === 'pin'
                  ? (TRANSLATIONS[language].lockScreen.confirmPIN)
                  : t.lockScreen.recoveryConfirmPassword}
                aria-label={t.lockScreen.recoveryConfirmPassword}
                className="input"
                onContextMenu={inputMenu.onContextMenu}
              />
              <span className="lock-underline" aria-hidden="true" />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-secondary)', cursor: 'pointer', alignSelf: 'flex-start' }}>
              <input
                type="checkbox"
                checked={recShow}
                onChange={e => setRecShow(e.target.checked)}
                style={{ accentColor: 'var(--accent)' }}
              />
              {t.lockScreen.showPassword}
            </label>

            {recCooldown > 0 && (
              <div style={{
                color: 'var(--danger)', fontSize: 12, textAlign: 'center',
                background: 'var(--danger-dim)', padding: '8px 12px',
                borderRadius: 'var(--radius-sm)',
              }}>
                {t.lockScreen.recoveryCooldown.replace('{sec}', String(recCooldown))}
              </div>
            )}

            {error && recCooldown <= 0 && (
              <div style={{
                color: 'var(--danger)', fontSize: 12, textAlign: 'center',
                background: 'var(--danger-dim)', padding: '8px 12px',
                borderRadius: 'var(--radius-sm)',
              }}>
                {error}
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading || recCooldown > 0}
              style={{ width: '100%', padding: '10px', fontSize: 14, fontWeight: 600 }}
            >
              {loading ? (
                <span style={{ opacity: 0.7 }}>{t.lockScreen.verifying}</span>
              ) : (
                <>
                  <Lock size={15} />
                  {t.lockScreen.recoveryReset}
                </>
              )}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => { setView('login'); setError(''); }}
              style={{ gap: 6, fontSize: 13 }}
            >
              {t.lockScreen.backToLogin}
            </button>
          </form>
        ) : (
        <form onSubmit={handleSubmit} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {!hasPassword && (
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0, textAlign: 'center' }}>
              {t.lockScreen.noPassword}
            </p>
          )}
          {hasPassword && (
            <>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0, textAlign: 'center' }}>
                {t.lockScreen.enterPassword}
              </p>
              <div className="lock-field">
                <input
                  ref={inputRef}
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(authMethod === 'pin' ? e.target.value.replace(/\D/g, '').slice(0, 8) : e.target.value)}
                  inputMode={authMethod === 'pin' ? 'numeric' : undefined}
                  onContextMenu={inputMenu.onContextMenu}
                  placeholder={authMethod === 'pin'
                    ? (TRANSLATIONS[language].lockScreen.pIN)
                    : t.lockScreen.placeholderPassword}
                  autoFocus
                  className="input"
                  style={{ paddingRight: 40, fontSize: 15, userSelect: 'text', WebkitUserSelect: 'text', textAlign: authMethod === 'pin' ? 'center' : undefined }}
                  disabled={loading}
                  onKeyDown={e => {
                    if (e.getModifierState) setCapsOn(e.getModifierState('CapsLock'));
                  }}
                  onKeyUp={e => {
                    if (e.getModifierState) setCapsOn(e.getModifierState('CapsLock'));
                  }}
                />
                <Tooltip
                  placement="top"
                  label={showPassword ? t.lockScreen.hidePassword : t.lockScreen.showPassword}
                >
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="btn-icon"
                    style={{
                      position: 'absolute',
                      right: 8,
                      top: '50%',
                      transform: 'translateY(-50%)',
                    }}
                    tabIndex={-1}
                    aria-label={showPassword ? t.lockScreen.hidePassword : t.lockScreen.showPassword}
                  >
                    {showPassword
                      ? <EyeOff size={16} color="var(--text-muted)" />
                      : <Eye size={16} color="var(--text-muted)" />}
                  </button>
                </Tooltip>
                <span className="lock-underline" aria-hidden="true" />
              </div>
            </>
          )}

          {hasPassword && capsOn && (
            <div
              role="status"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                fontSize: 12,
                color: 'var(--warning, #f59e0b)',
                background: 'color-mix(in srgb, var(--warning, #f59e0b) 12%, transparent)',
                border: '1px solid color-mix(in srgb, var(--warning, #f59e0b) 35%, transparent)',
                padding: '8px 12px',
                borderRadius: 'var(--radius-sm)',
              }}
            >
              <CaseSensitive size={14} />
              <span>{t.lockScreen.capsLockOn}</span>
            </div>
          )}

          {error && (
            <div style={{
              color: 'var(--danger)',
              fontSize: 12,
              textAlign: 'center',
              background: 'var(--danger-dim)',
              padding: '8px 12px',
              borderRadius: 'var(--radius-sm)',
            }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary lock-screen-submit"
            disabled={loading}
            style={{ width: '100%', padding: '10px', fontSize: 14, fontWeight: 600 }}
          >
            {loading ? (
              <span style={{ opacity: 0.7 }}>{t.lockScreen.verifying}</span>
            ) : (
              <>
                <Lock size={15} />
                {hasPassword ? t.lockScreen.unlock : t.lockScreen.enter}
                <span style={{ display: 'inline-flex', marginLeft: 2 }} aria-hidden="true">
                  <EnterGlyph />
                </span>
              </>
            )}
          </button>
          {hasPassword && recHasCode && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => { setView('recover'); setError(''); }}
              style={{ gap: 6, fontSize: 13, alignSelf: 'center' }}
            >
              {authMethod === 'pin' ? t.lockScreen.forgotPin : t.lockScreen.forgotPassword}
            </button>
          )}
        </form>
        )}

        {appVersion && (
          <div style={{
            fontSize: 10,
            fontWeight: 600,
            letterSpacing: '0.08em',
            color: 'var(--text-muted)',
            opacity: 0.65,
            userSelect: 'none',
          }}>
            {t.lockScreen.version.replace('{version}', appVersion)}
          </div>
        )}
      </div>

      {inputMenu.menu}
    </div>
  );
}
